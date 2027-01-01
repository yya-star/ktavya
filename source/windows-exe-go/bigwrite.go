package main

// כתיבת קובץ גדול בחלקים: גיבוי נייד של ספרייה שלמה (io/archive.js) ארוך מבקשה אחת. החלקים נאספים בקובץ זמני ליד היעד,
// והוא מחליף את היעד רק כשכל החלקים הגיעו. כתיבה שנקטעה לא נוגעת בקובץ הקודם, והשארית שלה נמחקת בהפעלה הבאה.

import (
	"encoding/base64"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const bigIdle = 15 * time.Minute // כתיבה שהדף עזב באמצע

var errBigGone = errors.New("הכתיבה הופסקה")

type bigWrite struct {
	mu   sync.Mutex
	path string
	tmp  *os.File // ‏nil אחרי שהכתיבה נגמרה
	size int64
	last time.Time
	note string
}

type bigWrites struct {
	mu   sync.Mutex
	open map[string]*bigWrite
}

// לכל כתיבה פתוחה יש רישום עם הנתיב של הקובץ הזמני, כדי שאפשר יהיה למחוק אותו גם אחרי נפילה
func (s *server) bigNotes() string { return filepath.Join(s.data, "unfinished") }

func tempName(path string) string { return "." + filepath.Base(path) + ".ktavya-tmp-*" }

// dropUnfinished: בהפעלה, לפני שנפתחה כתיבה. מה שבכונן מנותק נשאר רשום לפעם הבאה
func (s *server) dropUnfinished() {
	notes, _ := os.ReadDir(s.bigNotes())
	for _, n := range notes {
		note := filepath.Join(s.bigNotes(), n.Name())
		b, err := os.ReadFile(note)
		if err != nil {
			continue
		}
		tmp := string(b)
		if !filepath.IsAbs(tmp) || !strings.Contains(filepath.Base(tmp), ".ktavya-tmp-") {
			os.Remove(note)
			continue
		}
		if _, err := os.Stat(filepath.Dir(tmp)); err != nil {
			continue
		}
		if err := os.Remove(tmp); err == nil || os.IsNotExist(err) {
			os.Remove(note)
		}
	}
}

// stop סוגרת ומוחקת את הקובץ הזמני, אם הוא עוד לא במקומו
func (w *bigWrite) stop() {
	if w.tmp == nil {
		return
	}
	name := w.tmp.Name()
	w.tmp.Close()
	w.tmp = nil
	if err := os.Remove(name); err == nil || os.IsNotExist(err) {
		os.Remove(w.note)
	}
}

func (s *server) beginBig(path string) (string, error) {
	s.big.mu.Lock()
	defer s.big.mu.Unlock()
	for id, w := range s.big.open {
		if w.mu.TryLock() {
			if time.Since(w.last) > bigIdle {
				w.stop()
				delete(s.big.open, id)
			}
			w.mu.Unlock()
		}
	}
	tmp, err := os.CreateTemp(filepath.Dir(path), tempName(path))
	if err != nil {
		return "", err
	}
	id := randHex(16)
	w := &bigWrite{path: path, tmp: tmp, last: time.Now(), note: filepath.Join(s.bigNotes(), id)}
	err = os.MkdirAll(s.bigNotes(), 0700)
	if err == nil {
		err = os.WriteFile(w.note, []byte(tmp.Name()), 0600)
	}
	if err != nil {
		w.stop()
		return "", err
	}
	if s.big.open == nil {
		s.big.open = map[string]*bigWrite{}
	}
	s.big.open[id] = w
	return id, nil
}

// takeBig מחזירה את הכתיבה נעולה
func (s *server) takeBig(id string) (*bigWrite, error) {
	s.big.mu.Lock()
	w := s.big.open[id]
	s.big.mu.Unlock()
	if w == nil {
		return nil, errBigGone
	}
	w.mu.Lock()
	if w.tmp == nil {
		w.mu.Unlock()
		return nil, errBigGone
	}
	return w, nil
}
func (s *server) forgetBig(id string) {
	s.big.mu.Lock()
	delete(s.big.open, id)
	s.big.mu.Unlock()
}

// partBig: at הוא המקום שבו הדף חושב שהוא נמצא. חלק שחסר או שנשלח פעמיים נדחה
func (s *server) partBig(id string, at int64, data []byte) error {
	w, err := s.takeBig(id)
	if err != nil {
		return err
	}
	defer w.mu.Unlock()
	if at != w.size {
		return errBigGone
	}
	n, err := w.tmp.Write(data)
	w.size += int64(n)
	w.last = time.Now()
	return err
}

func (s *server) endBig(id string, size int64) error {
	w, err := s.takeBig(id)
	if err != nil {
		return err
	}
	defer s.forgetBig(id)
	defer w.mu.Unlock()
	defer w.stop() // אם משהו נכשל. אחרי החלפה אין מה למחוק
	if size != w.size {
		return errBigGone
	}
	if err := w.tmp.Sync(); err != nil {
		return err
	}
	if st, err := w.tmp.Stat(); err != nil || st.Size() != size {
		return errBigGone
	}
	if err := w.tmp.Close(); err != nil {
		return err
	}
	unlock := s.lockPath(w.path)
	defer unlock()
	return putInPlace(w.tmp.Name(), w.path, nil, os.Rename)
}

func (s *server) cancelBig(id string) {
	if w, err := s.takeBig(id); err == nil {
		w.stop()
		w.mu.Unlock()
	}
	s.forgetBig(id)
}

func failBig(w http.ResponseWriter, err error) {
	switch {
	case diskFull(err):
		fail(w, 507, "full")
	case errors.Is(err, errBigGone):
		fail(w, 409, err.Error())
	case errors.Is(err, ErrLocked), isLockErr(err):
		fail(w, 423, "locked")
	default:
		fail(w, 500, err.Error())
	}
}

func (s *server) bigRoutes(m *http.ServeMux) {
	s.dropUnfinished()
	m.HandleFunc("/api/file/big", s.guard(func(w http.ResponseWriter, r *http.Request) {
		var q struct {
			Do, Path, ID, B64 string
			At                int64
		}
		if readJSON(r, &q) != nil {
			fail(w, 400, "bad")
			return
		}
		var err error
		switch q.Do {
		case "begin":
			p, ok := s.isAllowed(q.Path)
			if !ok {
				fail(w, 403, "path not allowed")
				return
			}
			q.ID, err = s.beginBig(p)
		case "part":
			data, bad := base64.StdEncoding.DecodeString(q.B64)
			if bad != nil {
				fail(w, 400, "bad data")
				return
			}
			err = s.partBig(q.ID, q.At, data)
		case "end":
			err = s.endBig(q.ID, q.At)
		case "cancel":
			s.cancelBig(q.ID)
		default:
			fail(w, 400, "bad")
			return
		}
		if err != nil {
			failBig(w, err)
			return
		}
		writeJSON(w, map[string]any{"ok": true, "id": q.ID})
	}))
}
