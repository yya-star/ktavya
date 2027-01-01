package main

// מחברות: שינוי שם של מקטע ושל מחברת, והעברה של דף או קובץ מקושר. קובץ או תיקייה קיימים לא נדרסים.

import (
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

const movesKept = 20

type movedFile struct{ token, from, to string }

func (s *server) rememberMove(from, to string) string {
	s.notes.mu.Lock()
	defer s.notes.mu.Unlock()
	m := movedFile{randHex(12), from, to}
	s.notes.moves = append(s.notes.moves, m)
	if over := len(s.notes.moves) - movesKept; over > 0 {
		s.notes.moves = append([]movedFile{}, s.notes.moves[over:]...)
	}
	return m.token
}

func (s *server) takeMove(token string) (movedFile, bool) {
	s.notes.mu.Lock()
	defer s.notes.mu.Unlock()
	for i, m := range s.notes.moves {
		if m.token == token {
			s.notes.moves = append(s.notes.moves[:i:i], s.notes.moves[i+1:]...)
			return m, true
		}
	}
	return movedFile{}, false
}

func (s *server) notebookMoves(handle notebookHandle, place func(notebookRequest) (string, error)) {
	// שינוי שם של תיקיית מקטע, או של המחברת עצמה כשאין מקטע
	handle("rename", func(q notebookRequest, _ *http.Request) (any, error) {
		dir, err := place(q)
		if err != nil {
			return nil, err
		}
		if !validName(q.Name) {
			return nil, errNotebook
		}
		to := filepath.Join(filepath.Dir(dir), q.Name)
		s.dropMarks(dir)
		if err := patiently(func() error { return renameDir(dir, to) }); err != nil {
			return nil, err
		}
		if q.Section == "" {
			err = s.changeNotebooks(func(l *notebookList) {
				for i, x := range l.Roots {
					if normPath(x) == normPath(dir) {
						l.Roots[i] = to
					}
				}
			})
		}
		// הקבצים שפתוחים משם מקבלים את הנתיב החדש בעורך, ולכן הוא צריך להיות מאושר
		for _, p := range s.allowedInside(dir) {
			s.allow(filepath.Join(to, p))
		}
		return map[string]string{"from": dir, "to": to}, err
	})
	// דף או קובץ מקושר עובר לתיקייה של מקטע. שם תפוס מקבל מספר
	handle("move", func(q notebookRequest, _ *http.Request) (any, error) {
		dir, err := place(q)
		if err != nil {
			return nil, err
		}
		from := filepath.Clean(q.Path)
		if !s.notebookFile(from) {
			return nil, errAccess
		}
		defer s.lockPath(from)()
		name := filepath.Base(from)
		if q.Name != "" {
			if name = q.Name; !validName(name) || !strings.EqualFold(filepath.Ext(name), filepath.Ext(from)) {
				return nil, errNotebook
			}
		}
		to := filepath.Join(dir, name)
		if normPath(to) != normPath(from) {
			to = filepath.Join(dir, freeName(dir, name))
		}
		if to != from {
			if err := patiently(func() error { return moveNew(from, to) }); err != nil {
				return nil, err
			}
		}
		s.allow(to)
		out := placeOf(to)
		out["token"] = s.rememberMove(from, to)
		return out, nil
	})
	// ביטול: רק העברה שנעשתה כאן, ורק למקום שממנו הקובץ בא. אם יש שם בינתיים קובץ אחר, שום דבר לא זז
	handle("move-back", func(q notebookRequest, _ *http.Request) (any, error) {
		mv, ok := s.takeMove(q.Token)
		if !ok {
			return nil, errNotebook
		}
		defer s.lockPath(mv.to)()
		if mv.from != mv.to {
			if err := patiently(func() error { return moveNew(mv.to, mv.from) }); err != nil {
				return nil, err
			}
		}
		s.allow(mv.from)
		return placeOf(mv.from), nil
	})
}

// patiently: ב־Windows גם קריאה קצרה של הקובץ (אנטי־וירוס, חיפוש, רושם עצמו) חוסמת העברה, ולכן מנסים שוב
// במשך כשנייה. קובץ שבאמת פתוח בתוכנה אחרת עדיין נשאר במקומו
func patiently(act func() error) error {
	for i := 1; ; i++ {
		err := act()
		if err == nil || i == 8 || !isLockErr(err) {
			return err
		}
		time.Sleep(time.Duration(25*i) * time.Millisecond)
	}
}

// dropMarks: תיקייה שמוחזק בה סימן של קובץ פתוח לא ניתנת לשינוי שם ב־Windows. העורך מחדש את הסימנים אחר כך
func (s *server) dropMarks(dir string) {
	s.marks.mu.Lock()
	defer s.marks.mu.Unlock()
	inside := normPath(dir) + string(filepath.Separator)
	for k, c := range s.marks.held {
		if strings.HasPrefix(k, inside) {
			c.Close()
			delete(s.marks.held, k)
		}
	}
}

// allowedInside: הקבצים המאושרים שבתיקייה, ביחס אליה
func (s *server) allowedInside(dir string) []string {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := []string{}
	for _, p := range s.allowed {
		if rel, err := filepath.Rel(dir, p); err == nil && filepath.IsLocal(rel) && rel != "." {
			out = append(out, rel)
		}
	}
	return out
}

// renameDir: שם קיים לא נדרס. שינוי של אותיות גדולות בלבד הוא אותה תיקייה
func renameDir(from, to string) error {
	if from == to {
		return nil
	}
	if normPath(from) != normPath(to) {
		if _, err := os.Lstat(to); err == nil {
			return errExists
		}
	}
	return os.Rename(from, to)
}
