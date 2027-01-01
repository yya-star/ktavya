package main

// הפריטים של המשתמש בתיקייה שמשותפת לתוכנות של רושם: חיפושים שמורים, רשימות החלפה ועיטורים, קובץ JSON לכל פריט.
// המבנה: docs/shared-libs.md. העורך בודק את התוכן; כאן נבדק רק שלא דורסים קובץ שהשתנה מאז שנקרא.

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
)

const (
	itemExt      = ".json"
	itemMaxBytes = 1 << 20
	itemMaxFiles = 300
)

// סוג הפריט והתיקייה שלו
var itemFolders = map[string]string{"search": "searches", "replacements": "replacements", "ornament": "ornaments"}

var (
	itemsMu    sync.Mutex
	errItemBad = errors.New("bad item")
)

type itemOnDisk struct {
	File  string `json:"file"`
	Text  string `json:"text"`
	Stamp string `json:"stamp"`
}

func stampOf(b []byte) string {
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:])
}

// unread – קבצים שלא הוצגו, כדי שהמשתמש יידע
func readItems(dir string) (list []itemOnDisk, unread int, err error) {
	list = []itemOnDisk{}
	entries, err := os.ReadDir(dir)
	if errors.Is(err, fs.ErrNotExist) {
		return list, 0, nil
	}
	if err != nil {
		return list, 0, err
	}
	for _, e := range entries {
		if e.IsDir() || !strings.EqualFold(filepath.Ext(e.Name()), itemExt) {
			continue
		}
		info, err := e.Info()
		if err != nil || info.Size() > itemMaxBytes || len(list) >= itemMaxFiles {
			unread++
			continue
		}
		b, err := os.ReadFile(filepath.Join(dir, e.Name()))
		if err != nil {
			unread++
			continue
		}
		list = append(list, itemOnDisk{e.Name(), string(b), stampOf(b)})
	}
	return list, unread, nil
}

// itemPath: שם של קובץ בתיקייה עצמה, ולא נתיב
func itemPath(dir, file string) (string, error) {
	if file == "" || filepath.Base(file) != file || strings.ContainsAny(file, `/\:`) || !strings.EqualFold(filepath.Ext(file), itemExt) {
		return "", errItemBad
	}
	return filepath.Join(dir, file), nil
}

func unchanged(path, stamp string) error {
	if stamp == "" {
		return errChanged
	}
	return verifyExpected(path, stamp)
}

// saveItem: file ו־stamp ריקים – פריט חדש. מחזירה את שם הקובץ
func saveItem(dir, kind, file, stamp, text string) (string, error) {
	var head struct{ Format, Kind, ID, Name string }
	if len(text) > itemMaxBytes || json.Unmarshal([]byte(text), &head) != nil ||
		head.Format != "roshem-item" || head.Kind != kind || !templateIDRe.MatchString(head.ID) {
		return "", errItemBad
	}
	old := ""
	if file != "" {
		p, err := itemPath(dir, file)
		if err != nil {
			return "", err
		}
		if err := unchanged(p, stamp); err != nil {
			return "", err
		}
		old = p
	}
	if err := os.MkdirAll(dir, 0755); err != nil {
		return "", err
	}
	clean := []rune(strings.Join(strings.Fields(templateNameRe.ReplaceAllString(head.Name, " ")), " "))
	if len(clean) > 60 {
		clean = clean[:60]
	}
	path := filepath.Join(dir, strings.TrimSpace(string(clean))+"-"+head.ID+itemExt)
	if old != "" && normPath(old) == normPath(path) {
		return filepath.Base(path), saveDocument(path, []byte(text), stamp)
	}
	if _, err := os.Lstat(path); err == nil {
		return "", errChanged
	}
	if err := atomicWrite(path, []byte(text)); err != nil {
		return "", err
	}
	// שם חדש לאותו פריט: הקובץ בשם הקודם יורד אחרי שהחדש נכתב, אם לא השתנה בינתיים
	if old != "" && unchanged(old, stamp) == nil {
		os.Remove(old)
	}
	return filepath.Base(path), nil
}

func deleteItem(dir, file, stamp string) error {
	p, err := itemPath(dir, file)
	if err != nil {
		return err
	}
	if err := unchanged(p, stamp); err != nil {
		return err
	}
	return os.Remove(p)
}

type itemRequest struct{ Kind, File, Stamp, Text string }

func (s *server) itemRoutes(m *http.ServeMux) {
	handle := func(path string, run func(dir string, q itemRequest) (any, error)) {
		m.HandleFunc(path, s.guard(func(w http.ResponseWriter, r *http.Request) {
			var q itemRequest
			if readJSON(r, &q) != nil || itemFolders[q.Kind] == "" {
				fail(w, 400, "bad")
				return
			}
			itemsMu.Lock()
			defer itemsMu.Unlock()
			out, err := run(s.sharedDir(itemFolders[q.Kind]), q)
			switch {
			case errors.Is(err, errChanged):
				fail(w, 409, "changed")
			case errors.Is(err, errItemBad):
				fail(w, 400, "bad")
			case err != nil:
				fail(w, 500, err.Error())
			default:
				writeJSON(w, out)
			}
		}))
	}
	handle("/api/items/list", func(dir string, _ itemRequest) (any, error) {
		list, unread, err := readItems(dir)
		return map[string]any{"items": list, "unread": unread}, err
	})
	handle("/api/items/save", func(dir string, q itemRequest) (any, error) {
		file, err := saveItem(dir, q.Kind, q.File, q.Stamp, q.Text)
		return map[string]string{"file": file, "stamp": stampOf([]byte(q.Text))}, err
	})
	handle("/api/items/delete", func(dir string, q itemRequest) (any, error) {
		return map[string]bool{"ok": true}, deleteItem(dir, q.File, q.Stamp)
	})
}
