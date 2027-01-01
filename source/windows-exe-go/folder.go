package main

// חיפוש בכל קובצי התיקייה: הרשימה והקריאה של קובצי Word ורושם שלצד קובץ שכבר מאושר, ובתיקיות שבתוכה.
// הדף לא שולח תיקייה אלא קובץ מאושר, וממנה אפשר רק לקרוא. קובץ נפתח לכתיבה רק אחרי /api/folder/open, בלחיצה על תוצאה.

import (
	"encoding/base64"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

const (
	folderDepth = 4
	folderFiles = 1000
	folderTime  = 10 * time.Second
	folderRead  = 32 << 20
)

type folderFile struct {
	Path  string `json:"path"`
	Name  string `json:"name"`
	Dir   string `json:"dir"` // ביחס לתיקייה; ריק – בתיקייה עצמה
	Mtime int64  `json:"mtime"`
	Size  int64  `json:"size"`
	Skip  string `json:"skip,omitempty"` // למה לא קוראים אותו: link, cloud או denied
}

// plainFile: קובץ ולא קישור. קובץ של OneDrive מסומן ב־Windows כ־ModeIrregular, וכך גם קישור תיקייה (junction)
func plainFile(t fs.FileMode, leadsToDir func() bool) bool {
	return t.IsRegular() || t.Type() == fs.ModeIrregular && !leadsToDir()
}

func isDir(p string) bool {
	st, err := os.Stat(p)
	return err == nil && st.IsDir()
}

// בלי קובץ נסתר, קובץ הנעילה ש־Word יוצר ליד מסמך פתוח (~$), וזרם נסתר של קובץ אחר (א.txt:ב.docx)
func searchable(name string) bool {
	ext := strings.ToLower(filepath.Ext(name))
	return (ext == ".docx" || ext == ".ktav") && !strings.HasPrefix(name, ".") && !strings.HasPrefix(name, "~$") && !strings.Contains(name, ":")
}

// listFolder מחזירה גם אם הרשימה נקטעה: יותר מדי קבצים, תיקיות עמוקות מדי או זמן ארוך מדי
func listFolder(dir string, stop <-chan struct{}) ([]folderFile, bool, error) {
	files, more, until := []folderFile{}, false, time.Now().Add(folderTime)
	// המפריד בסוף: כשהתיקייה עצמה היא קישור, נכנסים אליה
	root := strings.TrimRight(dir, string(filepath.Separator)) + string(filepath.Separator)
	add := func(p, skip string, st fs.FileInfo) {
		rel, _ := filepath.Rel(dir, p)
		sub := filepath.Dir(rel)
		if sub == "." {
			sub = ""
		}
		f := folderFile{Path: p, Name: filepath.Base(p), Dir: sub, Skip: skip}
		if st != nil {
			f.Mtime, f.Size = st.ModTime().UnixMilli(), st.Size()
		}
		files = append(files, f)
	}
	err := filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
		select {
		case <-stop:
			return filepath.SkipAll
		default:
		}
		if err != nil {
			if p == root {
				return err
			}
			// תיקייה שאין אליה גישה לא עוצרת את השאר
			add(p, "denied", nil)
			if d != nil && d.IsDir() {
				return filepath.SkipDir
			}
			return nil
		}
		if p == root {
			return nil
		}
		if len(files) >= folderFiles || time.Now().After(until) {
			more = true
			return filepath.SkipAll
		}
		rel, _ := filepath.Rel(dir, p)
		if d.IsDir() {
			if strings.HasPrefix(d.Name(), ".") || strings.HasPrefix(d.Name(), "$") {
				return filepath.SkipDir
			}
			if strings.Count(rel, string(filepath.Separator)) >= folderDepth {
				more = true
				return filepath.SkipDir
			}
			return nil
		}
		if !plainFile(d.Type(), func() bool { return isDir(p) }) {
			if searchable(d.Name()) || isDir(p) {
				add(p, "link", nil)
			}
			return nil
		}
		if !searchable(d.Name()) {
			return nil
		}
		st, err := d.Info()
		if err != nil {
			add(p, "denied", nil)
		} else if cloudOnly(st) {
			add(p, "cloud", st)
		} else {
			add(p, "", st)
		}
		return nil
	})
	return files, more, err
}

// inFolder: קובץ רגיל שנמצא בתיקייה עצמה או בתיקייה שבתוכה, בלי לעבור בדרך בשום קישור
func inFolder(dir, file string) bool {
	rel, err := filepath.Rel(dir, file)
	if err != nil || !filepath.IsAbs(file) || !filepath.IsLocal(rel) || !searchable(filepath.Base(file)) {
		return false
	}
	parts, at := strings.Split(rel, string(filepath.Separator)), dir
	for i, name := range parts {
		at = filepath.Join(at, name)
		st, err := os.Lstat(at)
		if err != nil {
			return false
		}
		if i < len(parts)-1 {
			if !st.IsDir() {
				return false
			}
		} else if !plainFile(st.Mode(), func() bool { return isDir(at) }) {
			return false
		}
	}
	return true
}

func (s *server) folderRoutes(m *http.ServeMux) {
	handle := func(path string, run func(w http.ResponseWriter, r *http.Request, dir, file string)) {
		m.HandleFunc(path, s.guard(func(w http.ResponseWriter, r *http.Request) {
			// Path – החיבור הפתוח; File – קובץ מהרשימה של התיקייה שלו
			var q struct{ Path, File string }
			if readJSON(r, &q) != nil {
				fail(w, 400, "bad")
				return
			}
			p, ok := s.isAllowed(q.Path)
			if !ok {
				fail(w, 403, "path not allowed")
				return
			}
			run(w, r, filepath.Dir(p), filepath.Clean(q.File))
		}))
	}
	handle("/api/folder/list", func(w http.ResponseWriter, r *http.Request, dir, _ string) {
		files, more, err := listFolder(dir, r.Context().Done())
		if err != nil {
			fail(w, 404, "cannot read folder")
			return
		}
		writeJSON(w, map[string]any{"dir": dir, "files": files, "more": more})
	})
	handle("/api/folder/read", func(w http.ResponseWriter, _ *http.Request, dir, file string) {
		if !inFolder(dir, file) {
			fail(w, 403, "not in folder")
			return
		}
		if _, size := statInfo(file); size > folderRead {
			fail(w, 413, "too large")
			return
		}
		b, err := os.ReadFile(file)
		if err != nil {
			fail(w, 404, "cannot read")
			return
		}
		writeJSON(w, map[string]any{"b64": base64.StdEncoding.EncodeToString(b)})
	})
	handle("/api/folder/open", func(w http.ResponseWriter, _ *http.Request, dir, file string) {
		if !inFolder(dir, file) {
			fail(w, 403, "not in folder")
			return
		}
		s.allow(file)
		writeJSON(w, map[string]string{"path": file, "name": filepath.Base(file)})
	})
}
