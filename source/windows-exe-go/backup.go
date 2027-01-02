package main

// עותק נוסף של החיבורים בתיקייה שהמשתמש בחר (docs/auto-backup.md). הדף שולח מזהה של חיבור ותוכן, ואף פעם לא נתיב:
// התיקייה נקבעת רק בחלון הבחירה של Windows. נמחק רק קובץ שנכתב מכאן ולא השתנה מאז, וקובץ קיים לא נדרס.

import (
	"bytes"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"syscall"
	"time"
)

const (
	backupName   = "רושם – גיבוי"
	backupMarker = ".roshem-backup.json"
	backupStamp  = "2006-01-02 15-04-05"
)

var (
	backupMu      sync.Mutex
	errBackupOff  = errors.New("off")
	errBackupGone = errors.New("missing")
	errBackupElse = errors.New("other")
)

// backupCopy: קובץ שנכתב מכאן, כפי שהיה אחרי הכתיבה
type backupCopy struct {
	Doc    string `json:"doc"`
	Hash   string `json:"hash"`
	Size   int64  `json:"size"`
	Mtime  int64  `json:"mtime"`
	Locked *bool  `json:"locked,omitempty"` // ‏nil – נכתב לפני שזה נרשם
}

// backupState נשמר במחשב ולא בתיקייה, כדי ששני מחשבים לא ידרסו זה את הרשימה של זה
type backupState struct {
	Dir    string                           `json:"dir"` // מה שנבחר. העותקים בתיקייה שבתוכו
	ID     string                           `json:"id"`  // הסימון של התיקייה: באות של הכונן יכול לעמוד כונן אחר
	Last   int64                            `json:"last"`
	Copies map[string]map[string]backupCopy `json:"copies"` // לפי הסימון, ובו לפי הנתיב בתוך התיקייה
}

func (b *backupState) root() string { return filepath.Join(b.Dir, backupName) }

func (s *server) backupFile() string { return filepath.Join(s.home, "backup.json") }

func (s *server) loadBackup() (*backupState, error) {
	b := &backupState{}
	raw, err := os.ReadFile(s.backupFile())
	if err != nil && !os.IsNotExist(err) {
		return nil, err
	}
	// קובץ פגום: כאילו לא נבחרה תיקייה. העותקים שבתיקייה נשארים
	if err == nil && json.Unmarshal(raw, b) != nil {
		b = &backupState{}
	}
	if b.Copies == nil {
		b.Copies = map[string]map[string]backupCopy{}
	}
	return b, nil
}

func (s *server) saveBackup(b *backupState) error {
	raw, err := json.Marshal(b)
	if err != nil {
		return err
	}
	return atomicWrite(s.backupFile(), raw)
}

func backupID(root string) string {
	raw, err := os.ReadFile(filepath.Join(root, backupMarker))
	var mark struct{ ID string }
	if err != nil || json.Unmarshal(raw, &mark) != nil {
		return ""
	}
	return mark.ID
}

// ready: האם זאת התיקייה שנבחרה, והיא מחוברת
func (b *backupState) ready() error {
	if b.Dir == "" {
		return errBackupOff
	}
	if !isDir(b.Dir) {
		return errBackupGone
	}
	if b.ID == "" || backupID(b.root()) != b.ID {
		return errBackupElse
	}
	return nil
}

// outerFolder: כשנבחרה התיקייה של העותקים עצמה, זאת שמסביבה
func outerFolder(dir string) string {
	if filepath.Base(dir) == backupName && backupID(dir) != "" {
		return filepath.Dir(dir)
	}
	return dir
}

// viewBackup: תיקייה מחלון הבחירה, לשחזור בלבד. לא נכתב בה דבר, וההגדרה לא משתנה
func (s *server) viewBackup(dir string) error {
	backupMu.Lock()
	defer backupMu.Unlock()
	dir = outerFolder(dir)
	if !filepath.IsAbs(dir) || backupID(filepath.Join(dir, backupName)) == "" {
		return errBackupElse
	}
	s.backupView = dir
	return nil
}

// chooseBackup נקראת רק עם תיקייה מחלון הבחירה. תיקייה שכבר יש בה עותקים ממשיכה עם הסימון שלה
func (s *server) chooseBackup(dir string) error {
	backupMu.Lock()
	defer backupMu.Unlock()
	if !filepath.IsAbs(dir) || !isDir(dir) {
		return errBackupGone
	}
	dir = outerFolder(dir)
	b, err := s.loadBackup()
	if err != nil {
		return err
	}
	b.Dir = dir
	if err := os.MkdirAll(b.root(), 0755); err != nil {
		return err
	}
	if b.ID = backupID(b.root()); b.ID == "" {
		id := make([]byte, 8)
		if _, err := rand.Read(id); err != nil {
			return err
		}
		b.ID = hex.EncodeToString(id)
		mark, _ := json.Marshal(map[string]string{"id": b.ID})
		if err := atomicWrite(filepath.Join(b.root(), backupMarker), mark); err != nil {
			return err
		}
	}
	return s.saveBackup(b)
}

// backupFolder: התיקייה של העותקים, כשהיא מחוברת
func (s *server) backupFolder() string {
	backupMu.Lock()
	defer backupMu.Unlock()
	if b, err := s.loadBackup(); err == nil && b.ready() == nil {
		return b.root()
	}
	return ""
}

func docSuffix(doc string) string {
	sum := sha256.Sum256([]byte(doc))
	return " – " + hex.EncodeToString(sum[:4])
}

// docFolder: התיקייה של החיבור. המזהה שבסוף שמה קובע, ולכן שינוי שם של החיבור לא פותח תיקייה חדשה
func docFolder(root, doc, title string) (string, error) {
	suffix := docSuffix(doc)
	entries, err := os.ReadDir(root)
	if err != nil {
		return "", err
	}
	for _, e := range entries {
		if e.IsDir() && strings.HasSuffix(e.Name(), suffix) {
			return e.Name(), nil
		}
	}
	name := []rune(strings.Join(strings.Fields(templateNameRe.ReplaceAllString(title, " ")), " "))
	if len(name) > 60 {
		name = name[:60]
	}
	clean := strings.TrimSpace(string(name))
	if clean == "" {
		clean = "חיבור"
	}
	return clean + suffix, nil
}

// backupType: הסוגים שנכתבים לתיקייה
func backupType(name string) bool {
	ext := strings.ToLower(filepath.Ext(name))
	return ext == ".ktav" || ext == ".alon" || ext == ".docx"
}

// copyPath: קובץ רגיל בתיקייה של חיבור, בלי לעבור בדרך בקישור. file – הנתיב כמו ברשימה
func (b *backupState) copyPath(file string) (string, bool) {
	folder, name, ok := strings.Cut(file, "/")
	if !ok || strings.HasPrefix(name, ".") || strings.ContainsAny(folder+name, `/\:`) || !backupType(name) || !filepath.IsLocal(folder) {
		return "", false
	}
	dir := filepath.Join(b.root(), folder)
	path := filepath.Join(dir, name)
	if st, err := os.Lstat(dir); err != nil || !st.IsDir() {
		return "", false
	}
	st, err := os.Lstat(path)
	return path, err == nil && plainFile(st.Mode(), func() bool { return isDir(path) })
}

func fileHash(path string) (string, error) {
	f, err := os.Open(path)
	if err != nil {
		return "", err
	}
	defer f.Close()
	h := sha256.New()
	if _, err := io.Copy(h, f); err != nil {
		return "", err
	}
	return hex.EncodeToString(h.Sum(nil)), nil
}

func (s *server) writeBackup(doc, title, ext string, data []byte, now time.Time) (string, error) {
	backupMu.Lock()
	defer backupMu.Unlock()
	b, err := s.loadBackup()
	if err != nil {
		return "", err
	}
	if err := b.ready(); err != nil {
		return "", err
	}
	folder, err := docFolder(b.root(), doc, title)
	if err != nil {
		return "", err
	}
	dir := filepath.Join(b.root(), folder)
	if err := os.Mkdir(dir, 0755); err != nil && !os.IsExist(err) {
		return "", err
	}
	if st, err := os.Lstat(dir); err != nil || !st.IsDir() {
		return "", errBackupElse
	}
	stamp := now.Format(backupStamp)
	name := stamp + ext
	for i := 2; ; i++ {
		if _, err := os.Lstat(filepath.Join(dir, name)); os.IsNotExist(err) {
			break
		} else if err != nil {
			return "", err
		}
		name = fmt.Sprintf("%s (%d)%s", stamp, i, ext)
	}
	sum := sha256.Sum256(data)
	hash := hex.EncodeToString(sum[:])
	path := filepath.Join(dir, name)
	// רק עותק שנקרא חזרה ונמצא שלם מקבל את שמו
	err = writeWithCheck(path, data, nil, func(tmp, dest string) error {
		if got, err := fileHash(tmp); err != nil {
			return err
		} else if got != hash {
			return errors.New("הקובץ לא נכתב כולו")
		}
		return os.Rename(tmp, dest)
	})
	if err != nil {
		return "", err
	}
	mtime, size := statInfo(path)
	if b.Copies[b.ID] == nil {
		b.Copies[b.ID] = map[string]backupCopy{}
	}
	rel := folder + "/" + name
	locked := lockedText(data)
	b.Copies[b.ID][rel] = backupCopy{Doc: doc, Hash: hash, Size: size, Mtime: mtime, Locked: &locked}
	b.Last = now.UnixMilli()
	return rel, s.saveBackup(b)
}

// untouched: הקובץ הוא העותק כפי שנכתב. שירות סנכרון עלול לשנות רק את הזמן, ואז קוראים את התוכן; קובץ שעוד לא ירד מהענן לא נקרא
func (c backupCopy) untouched(path string) bool {
	st, err := os.Lstat(path)
	if err != nil || !plainFile(st.Mode(), func() bool { return isDir(path) }) || st.Size() != c.Size {
		return false
	}
	if st.ModTime().UnixMilli() == c.Mtime {
		return true
	}
	if cloudOnly(st) {
		return false
	}
	hash, err := fileHash(path)
	return err == nil && hash == c.Hash
}

// dropBackups מוחקת עותקים של חיבור אחד. מוחזר מה שנמחק; עותק ששונה ביד נשאר, ויוצא מהרשימה
func (s *server) dropBackups(doc string, files []string) ([]string, error) {
	backupMu.Lock()
	defer backupMu.Unlock()
	b, err := s.loadBackup()
	if err != nil {
		return nil, err
	}
	if err := b.ready(); err != nil {
		return nil, err
	}
	mine, gone := b.Copies[b.ID], []string{}
	for _, rel := range files {
		c, ok := mine[rel]
		path, there := b.copyPath(rel)
		if !ok || c.Doc != doc {
			continue
		}
		if !there {
			delete(mine, rel) // נמחק ביד
			continue
		}
		if c.untouched(path) {
			if os.Remove(path) != nil {
				continue // נעול כרגע. יימחק בפעם הבאה
			}
			gone = append(gone, rel)
		}
		delete(mine, rel)
	}
	return gone, s.saveBackup(b)
}

type backupEntry struct {
	File  string `json:"file"` // הנתיב בתוך התיקייה, כמו שמבקשים אותו
	Mtime int64  `json:"mtime"`
	Size  int64  `json:"size"`
	Doc   string `json:"doc,omitempty"`   // של איזה חיבור, כשהעותק נכתב מהמחשב הזה
	Cloud bool   `json:"cloud,omitempty"` // התוכן עוד לא במחשב
	// האם העותק מוגן בסיסמה, ברשימה של חיבור אחד. קובץ שעוד לא ירד מהענן לא נקרא, ואם גם אינו רשום – Unknown
	Locked  bool `json:"locked,omitempty"`
	Unknown bool `json:"unknown,omitempty"`
}

// sealedHead: התחלה של קובץ ‎.docx מוצפן. בלי סיסמה ‎.docx הוא קובץ ZIP (io/sealed)
var sealedHead = []byte{0xd0, 0xcf, 0x11, 0xe0}

// lockedText: קובץ מוגן בסיסמה, לפי הסימן שבתחילתו (io/filelock.js)
func lockedText(data []byte) bool {
	return bytes.HasPrefix(data, sealedHead) || bytes.Contains(data[:min(len(data), 200)], []byte("ktav-yad-locked"))
}

// copyLock: known – ידוע אם העותק מוגן
func copyLock(path string, cloud bool, c backupCopy) (locked, known bool) {
	if cloud {
		return c.Locked != nil && *c.Locked, c.Locked != nil
	}
	f, err := os.Open(path)
	if err != nil {
		return false, false
	}
	defer f.Close()
	head := make([]byte, 200)
	n, err := io.ReadFull(f, head)
	if err != nil && err != io.ErrUnexpectedEOF && err != io.EOF {
		return false, false
	}
	return lockedText(head[:n]), true
}

// list: העותקים של חיבור אחד, ובלי מזהה – של כולם, גם אלה שנכתבו ממחשב אחר. קישורים וקבצים מסוג אחר לא נכנסים
func (b *backupState) list(doc string, stop <-chan struct{}) ([]backupEntry, error) {
	out := []backupEntry{}
	folders, err := os.ReadDir(b.root())
	if err != nil {
		return nil, err
	}
	for _, folder := range folders {
		select {
		case <-stop:
			return out, nil
		default:
		}
		if !folder.IsDir() || doc != "" && !strings.HasSuffix(folder.Name(), docSuffix(doc)) {
			continue
		}
		files, err := os.ReadDir(filepath.Join(b.root(), folder.Name()))
		if err != nil {
			return nil, err
		}
		for _, f := range files {
			rel := folder.Name() + "/" + f.Name()
			path, ok := b.copyPath(rel)
			if !ok {
				continue
			}
			st, err := f.Info()
			if err != nil {
				continue
			}
			c := b.Copies[b.ID][rel]
			entry := backupEntry{File: rel, Mtime: st.ModTime().UnixMilli(), Size: st.Size(), Doc: c.Doc, Cloud: cloudOnly(st)}
			if doc != "" {
				locked, known := copyLock(path, entry.Cloud, c)
				entry.Locked, entry.Unknown = locked, !known
			}
			out = append(out, entry)
		}
	}
	return out, nil
}

// diskFull: ‏ERROR_HANDLE_DISK_FULL ו־ERROR_DISK_FULL של Windows
func diskFull(err error) bool {
	var code syscall.Errno
	return errors.Is(err, syscall.ENOSPC) || runtime.GOOS == "windows" && errors.As(err, &code) && (code == 39 || code == 112)
}

func failBackup(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, errBackupOff), errors.Is(err, errBackupGone), errors.Is(err, errBackupElse):
		fail(w, 409, err.Error())
	case diskFull(err):
		fail(w, 507, "full")
	case errors.Is(err, ErrLocked), isLockErr(err):
		fail(w, 423, "denied")
	default:
		fail(w, 500, err.Error())
	}
}

func (s *server) backupRoutes(m *http.ServeMux) {
	type query struct {
		Doc, Title, Ext, B64, File string
		Files                      []string
		View                       bool // מהתיקייה שנבחרה לשחזור
	}
	handle := func(path string, run func(r *http.Request, q query) (any, error)) {
		m.HandleFunc(path, s.guard(func(w http.ResponseWriter, r *http.Request) {
			var q query
			if readJSON(r, &q) != nil {
				fail(w, 400, "bad")
				return
			}
			out, err := run(r, q)
			if err != nil {
				failBackup(w, err)
				return
			}
			writeJSON(w, out)
		}))
	}
	current := func(view bool) (*backupState, error) {
		backupMu.Lock()
		defer backupMu.Unlock()
		if view {
			b := &backupState{Dir: s.backupView, ID: backupID(filepath.Join(s.backupView, backupName))}
			return b, b.ready()
		}
		b, err := s.loadBackup()
		if err != nil {
			return nil, err
		}
		return b, b.ready()
	}
	handle("/api/backup/state", func(*http.Request, query) (any, error) {
		b, err := current(false)
		if b == nil {
			return nil, err
		}
		state := "ok"
		if err != nil {
			state = err.Error()
		}
		same := b.Dir != "" && strings.EqualFold(filepath.VolumeName(b.Dir), filepath.VolumeName(s.home))
		return map[string]any{"state": state, "dir": b.Dir, "last": b.Last, "sameDrive": same}, nil
	})
	handle("/api/backup/off", func(*http.Request, query) (any, error) {
		backupMu.Lock()
		defer backupMu.Unlock()
		b, err := s.loadBackup()
		if err != nil {
			return nil, err
		}
		b.Dir, b.ID = "", ""
		return map[string]bool{"ok": true}, s.saveBackup(b)
	})
	m.HandleFunc("/api/backup/write", s.guard(func(w http.ResponseWriter, r *http.Request) {
		var q query
		if readJSON(r, &q) != nil || q.Doc == "" || !backupType("x"+q.Ext) || filepath.Ext(q.Ext) != q.Ext {
			fail(w, 400, "bad")
			return
		}
		data, err := base64.StdEncoding.DecodeString(q.B64)
		if err != nil || len(data) == 0 {
			fail(w, 400, "bad data")
			return
		}
		file, err := s.writeBackup(q.Doc, q.Title, q.Ext, data, time.Now())
		if err != nil {
			failBackup(w, err)
			return
		}
		writeJSON(w, map[string]string{"file": file})
	}))
	handle("/api/backup/drop", func(_ *http.Request, q query) (any, error) {
		gone, err := s.dropBackups(q.Doc, q.Files)
		return map[string]any{"dropped": gone}, err
	})
	handle("/api/backup/list", func(r *http.Request, q query) (any, error) {
		b, err := current(q.View)
		if err != nil {
			return nil, err
		}
		files, err := b.list(q.Doc, r.Context().Done())
		return map[string]any{"files": files}, err
	})
	m.HandleFunc("/api/backup/read", s.guard(func(w http.ResponseWriter, r *http.Request) {
		var q query
		if readJSON(r, &q) != nil {
			fail(w, 400, "bad")
			return
		}
		b, err := current(q.View)
		if err != nil {
			failBackup(w, err)
			return
		}
		path, ok := b.copyPath(q.File)
		if !ok {
			fail(w, 403, "not in folder")
			return
		}
		data, err := os.ReadFile(path)
		if err != nil {
			fail(w, 404, "cannot read")
			return
		}
		writeJSON(w, map[string]string{"name": filepath.Base(path), "b64": base64.StdEncoding.EncodeToString(data)})
	}))
}
