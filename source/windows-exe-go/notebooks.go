package main

// מחברות: תיקייה במחשב היא מחברת, תיקיות שבתוכה הן מקטעים, וקובצי Word ורושם הם הדפים.
// הדף מקבל גישה רק לתיקייה או לקובץ שהמשתמש בחר בחלון של Windows, או למחברת שנוצרה כאן.
// אף פעולה לא דורסת קובץ קיים.

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	notebookMeta    = ".roshem-notebook.json" // סדר הדפים והקישורים לקבצים ממקום אחר
	notebookMetaMax = 1 << 20
)

var (
	errExists   = errors.New("exists")
	errNotebook = errors.New("bad notebook request")
	errAccess   = errors.New("not in notebook")
)

// מוחלפת בבדיקות
var pickPath = pickInWindow

type notebookList struct {
	Roots []string `json:"roots"`
	Links []string `json:"links"` // קבצים ממקום אחר שהמשתמש בחר בעצמו
}

type notebooks struct {
	mu      sync.Mutex
	loaded  bool
	list    notebookList
	moves   []movedFile
	deleted []deletedFile
}

func (s *server) notebooksFile() string { return filepath.Join(s.data, "notebooks.json") }

// נקרא כשהנעילה מוחזקת. קובץ שלא נקרא לא נדרס ברשימה ריקה
func (s *server) loadNotebooks() error {
	if s.notes.loaded {
		return nil
	}
	b, err := os.ReadFile(s.notebooksFile())
	if err == nil {
		err = json.Unmarshal(b, &s.notes.list)
	}
	if err != nil && !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	s.notes.loaded = true
	return nil
}

func (s *server) changeNotebooks(change func(l *notebookList)) error {
	s.notes.mu.Lock()
	defer s.notes.mu.Unlock()
	if err := s.loadNotebooks(); err != nil {
		return err
	}
	next := notebookList{append([]string{}, s.notes.list.Roots...), append([]string{}, s.notes.list.Links...)}
	change(&next)
	b, _ := json.Marshal(next)
	if err := atomicWrite(s.notebooksFile(), b); err != nil {
		return err
	}
	s.notes.list = next
	return nil
}

func (s *server) notebookLists() (notebookList, error) {
	s.notes.mu.Lock()
	defer s.notes.mu.Unlock()
	err := s.loadNotebooks()
	return s.notes.list, err
}

func without(list []string, p string) []string {
	out := []string{}
	for _, x := range list {
		if normPath(x) != normPath(p) {
			out = append(out, x)
		}
	}
	return out
}
func with(list []string, p string) []string { return append(without(list, p), p) }
func holds(list []string, p string) bool    { return p != "" && len(without(list, p)) < len(list) }

func (s *server) notebookRoot(root string) (string, error) {
	l, err := s.notebookLists()
	if err != nil {
		return "", err
	}
	if !filepath.IsAbs(root) || !holds(l.Roots, root) {
		return "", errAccess
	}
	return filepath.Clean(root), nil
}

// sectionDir: תיקייה בתוך המחברת, בלי לעבור בדרך בשום קישור. ריק – המחברת עצמה
func sectionDir(root, section string) (string, error) {
	if section == "" {
		return root, nil
	}
	if !filepath.IsLocal(section) {
		return "", errAccess
	}
	at := root
	for _, name := range strings.Split(filepath.Clean(section), string(filepath.Separator)) {
		at = filepath.Join(at, name)
		if st, err := os.Lstat(at); err != nil || !st.IsDir() || strings.HasPrefix(name, ".") {
			return "", errAccess
		}
	}
	return at, nil
}

// notebookPage: דף שנמצא באמת באחת המחברות
func (s *server) notebookPage(p string) bool {
	l, err := s.notebookLists()
	if err != nil {
		return false
	}
	for _, root := range l.Roots {
		if inFolder(root, p) {
			return true
		}
	}
	return false
}

func (s *server) notebookFile(p string) bool {
	l, err := s.notebookLists()
	return err == nil && filepath.IsAbs(p) && searchable(filepath.Base(p)) && (holds(l.Links, p) || s.notebookPage(p))
}

// שמות ש־Windows שומר לעצמו, גם עם סיומת
var deviceNames = map[string]bool{"con": true, "prn": true, "aux": true, "nul": true}

func validName(name string) bool {
	stem, _, _ := strings.Cut(strings.ToLower(name), ".")
	if len(stem) == 4 && (strings.HasPrefix(stem, "com") || strings.HasPrefix(stem, "lpt")) && stem[3] >= '0' && stem[3] <= '9' {
		return false
	}
	if name == "" || len([]rune(name)) > 160 || strings.TrimSpace(name) != name || deviceNames[strings.TrimSpace(stem)] {
		return false
	}
	return !strings.ContainsAny(name, `\/:*?"<>|`) && !strings.ContainsFunc(name, func(r rune) bool { return r < ' ' }) &&
		!strings.HasPrefix(name, ".") && !strings.HasPrefix(name, "~$") && !strings.HasPrefix(name, "$") && !strings.HasSuffix(name, ".")
}

// freeName: השם עצמו, ואם הוא תפוס – עם מספר אחריו
func freeName(dir, name string) string {
	ext := filepath.Ext(name)
	for i, try := 2, name; ; i++ {
		if _, err := os.Lstat(filepath.Join(dir, try)); errors.Is(err, fs.ErrNotExist) || i > 9999 {
			return try
		}
		try = strings.TrimSuffix(name, ext) + " " + strconv.Itoa(i) + ext
	}
}

// writeNew כותבת קובץ חדש בלבד
func writeNew(path string, r io.Reader) error {
	f, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0644)
	if err != nil {
		if errors.Is(err, fs.ErrExist) {
			return errExists
		}
		return err
	}
	_, err = io.Copy(f, r)
	if err == nil {
		err = f.Sync()
	}
	if e := f.Close(); err == nil {
		err = e
	}
	if err != nil {
		os.Remove(path)
	}
	return err
}

type notebookSection struct {
	Name string `json:"name"` // ביחס למחברת; ריק – המחברת עצמה
}

type notebookView struct {
	Root     string            `json:"root"`
	Name     string            `json:"name"`
	Sections []notebookSection `json:"sections"`
	Files    []folderFile      `json:"files"`
	More     bool              `json:"more"`
	Meta     string            `json:"meta"`
	Stamp    string            `json:"stamp"`
}

// התיקייה הזמנית שליד קובץ בזמן שמירה (replace_windows.go). היא לא מקטע
const recoveryPrefix = "Roshem-Recovery-"

func hiddenFolder(name string) bool {
	return strings.HasPrefix(name, ".") || strings.HasPrefix(name, "$") || strings.HasPrefix(name, recoveryPrefix)
}

func readNotebook(root string, stop <-chan struct{}) (*notebookView, error) {
	files, more, err := listFolder(root, stop)
	if err != nil {
		return nil, err
	}
	files = slices.DeleteFunc(files, func(f folderFile) bool { return strings.HasPrefix(filepath.Base(f.Dir), recoveryPrefix) })
	v := &notebookView{Root: root, Name: filepath.Base(root), Sections: []notebookSection{}, Files: files, More: more}
	until := time.Now().Add(folderTime)
	filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
		if err != nil || p == root || !d.IsDir() {
			return nil
		}
		rel, _ := filepath.Rel(root, p)
		if hiddenFolder(d.Name()) || strings.Count(rel, string(filepath.Separator)) >= folderDepth {
			return filepath.SkipDir
		}
		if len(v.Sections) >= folderFiles || time.Now().After(until) {
			v.More = true
			return filepath.SkipAll
		}
		v.Sections = append(v.Sections, notebookSection{rel})
		return nil
	})
	b, err := os.ReadFile(filepath.Join(root, notebookMeta))
	if err == nil && len(b) <= notebookMetaMax {
		v.Meta, v.Stamp = string(b), stampOf(b)
	} else if err != nil && !errors.Is(err, fs.ErrNotExist) {
		return nil, err
	}
	return v, nil
}

func saveNotebookMeta(root, text, stamp string) (string, error) {
	p := filepath.Join(root, notebookMeta)
	if len(text) > notebookMetaMax || !json.Valid([]byte(text)) {
		return "", errNotebook
	}
	var err error
	if stamp == "" {
		if err = writeNew(p, strings.NewReader(text)); errors.Is(err, errExists) {
			err = errChanged
		}
	} else {
		err = saveDocument(p, []byte(text), stamp)
	}
	if err != nil {
		return "", err
	}
	hideFile(p)
	return stampOf([]byte(text)), nil
}

type notebookRequest struct {
	Root, Section, Name, Path, Text, Stamp, Token, B64 string
}

func placeOf(p string) map[string]any {
	mt, size := statInfo(p)
	return map[string]any{"path": p, "name": filepath.Base(p), "mtime": mt, "size": size}
}

// notebookHandle רושמת פעולה אחת של המחברות בשרת
type notebookHandle func(name string, run func(q notebookRequest, r *http.Request) (any, error))

func (s *server) notebookRoutes(m *http.ServeMux) {
	var handle notebookHandle = func(name string, run func(q notebookRequest, r *http.Request) (any, error)) {
		m.HandleFunc("/api/notebooks/"+name, s.guard(func(w http.ResponseWriter, r *http.Request) {
			var q notebookRequest
			if readJSON(r, &q) != nil {
				fail(w, 400, "bad")
				return
			}
			out, err := run(q, r)
			switch {
			case err == nil:
				writeJSON(w, out)
			case errors.Is(err, errNotebook):
				fail(w, 400, "bad")
			case errors.Is(err, errAccess):
				fail(w, 403, "not in notebook")
			case errors.Is(err, fs.ErrNotExist):
				fail(w, 404, "missing")
			case errors.Is(err, errExists), errors.Is(err, errChanged):
				fail(w, 409, err.Error())
			case errors.Is(err, errNoBin), errors.Is(err, errStays):
				fail(w, 422, err.Error())
			case errors.Is(err, ErrLocked), isLockErr(err):
				fail(w, 423, "locked: "+err.Error())
			default:
				fail(w, 500, err.Error())
			}
		}))
	}
	done := map[string]bool{"ok": true}
	addRoot := func(dir string) (any, error) {
		err := s.changeNotebooks(func(l *notebookList) { l.Roots = with(l.Roots, dir) })
		return map[string]any{"root": dir, "name": filepath.Base(dir)}, err
	}
	// מקום בתוך מחברת: התיקייה של המקטע
	place := func(q notebookRequest) (string, error) {
		root, err := s.notebookRoot(q.Root)
		if err != nil {
			return "", err
		}
		return sectionDir(root, q.Section)
	}

	s.notebookMoves(handle, place)
	s.notebookTrash(handle)
	handle("list", func(notebookRequest, *http.Request) (any, error) {
		l, err := s.notebookLists()
		out := []map[string]any{}
		for _, root := range l.Roots {
			out = append(out, map[string]any{"root": root, "name": filepath.Base(root), "missing": !isDir(root)})
		}
		return map[string]any{"notebooks": out}, err
	})
	// בחירה של תיקייה קיימת בחלון של Windows
	handle("pick", func(notebookRequest, *http.Request) (any, error) {
		dir, err := pickPath(true, "בחירת תיקייה שתוצג כמחברת")
		if err != nil || dir == "" {
			return map[string]bool{"cancelled": true}, err
		}
		dir = filepath.Clean(dir)
		// שורש של כונן: מחברת בגודל של כל הדיסק, ושינוי השם שלה חסר משמעות
		if !isDir(dir) || filepath.Dir(dir) == dir {
			return nil, errNotebook
		}
		return addRoot(dir)
	})
	handle("create", func(q notebookRequest, _ *http.Request) (any, error) {
		if !validName(q.Name) {
			return nil, errNotebook
		}
		docs, err := documentsDir()
		if err != nil {
			return nil, err
		}
		dir := filepath.Join(docs, "מחברות רושם", q.Name)
		if err := os.MkdirAll(filepath.Dir(dir), 0755); err != nil {
			return nil, err
		}
		if err := os.Mkdir(dir, 0755); errors.Is(err, fs.ErrExist) {
			return nil, errExists
		} else if err != nil {
			return nil, err
		}
		return addRoot(dir)
	})
	// יורדת מהרשימה בלבד. התיקייה והקבצים לא משתנים
	handle("forget", func(q notebookRequest, _ *http.Request) (any, error) {
		return done, s.changeNotebooks(func(l *notebookList) { l.Roots = without(l.Roots, q.Root) })
	})
	handle("read", func(q notebookRequest, r *http.Request) (any, error) {
		root, err := s.notebookRoot(q.Root)
		if err != nil {
			return nil, err
		}
		return readNotebook(root, r.Context().Done())
	})
	handle("meta", func(q notebookRequest, _ *http.Request) (any, error) {
		root, err := s.notebookRoot(q.Root)
		if err != nil {
			return nil, err
		}
		defer s.lockPath(filepath.Join(root, notebookMeta))()
		stamp, err := saveNotebookMeta(root, q.Text, q.Stamp)
		return map[string]string{"stamp": stamp}, err
	})
	handle("section", func(q notebookRequest, _ *http.Request) (any, error) {
		dir, err := place(q)
		if err != nil {
			return nil, err
		}
		if !validName(q.Name) {
			return nil, errNotebook
		}
		if err := os.Mkdir(filepath.Join(dir, q.Name), 0755); errors.Is(err, fs.ErrExist) {
			return nil, errExists
		} else if err != nil {
			return nil, err
		}
		return done, nil
	})
	handle("page", func(q notebookRequest, _ *http.Request) (any, error) {
		dir, err := place(q)
		if err != nil {
			return nil, err
		}
		b, err := base64.StdEncoding.DecodeString(q.B64)
		if err != nil || len(b) == 0 || !validName(q.Name) || !searchable(q.Name) {
			return nil, errNotebook
		}
		p := filepath.Join(dir, freeName(dir, q.Name))
		if err := writeNew(p, strings.NewReader(string(b))); err != nil {
			return nil, err
		}
		s.allow(p)
		return placeOf(p), nil
	})
	handle("open", func(q notebookRequest, _ *http.Request) (any, error) {
		p := filepath.Clean(q.Path)
		if !s.notebookFile(p) {
			return nil, errAccess
		}
		if _, err := os.Stat(p); err != nil {
			return nil, err
		}
		s.allow(p)
		return placeOf(p), nil
	})
	// קריאה בלבד, לחיפוש במחברת
	handle("peek", func(q notebookRequest, _ *http.Request) (any, error) {
		p := filepath.Clean(q.Path)
		if !s.notebookFile(p) {
			return nil, errAccess
		}
		if _, size := statInfo(p); size > folderRead {
			return nil, errNotebook
		}
		b, err := os.ReadFile(p)
		return map[string]string{"b64": base64.StdEncoding.EncodeToString(b)}, err
	})
	// האם הקבצים המקושרים עוד במקומם, ומותר לפתוח אותם מכאן
	handle("links", func(q notebookRequest, _ *http.Request) (any, error) {
		var paths []string
		if json.Unmarshal([]byte(q.Text), &paths) != nil || len(paths) > folderFiles {
			return nil, errNotebook
		}
		out := make([]string, len(paths))
		for i, p := range paths {
			if !s.notebookFile(p) {
				out[i] = "denied"
			} else if _, err := os.Stat(p); err != nil {
				out[i] = "missing"
			}
		}
		return map[string]any{"state": out}, nil
	})
	handle("pick-file", func(notebookRequest, *http.Request) (any, error) {
		p, err := pickPath(false, "בחירת קובץ למחברת")
		if err != nil || p == "" {
			return map[string]bool{"cancelled": true}, err
		}
		p = filepath.Clean(p)
		if st, err := os.Stat(p); err != nil || st.IsDir() || !searchable(filepath.Base(p)) {
			return nil, errNotebook
		}
		if err := s.changeNotebooks(func(l *notebookList) { l.Links = with(l.Links, p) }); err != nil {
			return nil, err
		}
		s.allow(p)
		return placeOf(p), nil
	})
}
