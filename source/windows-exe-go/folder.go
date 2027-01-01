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
}

// בלי קובץ נסתר, קובץ הנעילה ש־Word יוצר ליד מסמך פתוח (~$), וזרם נסתר של קובץ אחר (א.txt:ב.docx)
func searchable(name string) bool {
	ext := strings.ToLower(filepath.Ext(name))
	return (ext == ".docx" || ext == ".ktav") && !strings.HasPrefix(name, ".") && !strings.HasPrefix(name, "~$") && !strings.Contains(name, ":")
}

// listFolder מחזירה גם אם הרשימה נקטעה: יותר מדי קבצים, תיקיות עמוקות מדי או זמן ארוך מדי
func listFolder(dir string, stop <-chan struct{}) ([]folderFile, bool) {
	files, more, until := []folderFile{}, false, time.Now().Add(folderTime)
	filepath.WalkDir(dir, func(p string, d fs.DirEntry, err error) error {
		select {
		case <-stop:
			return filepath.SkipAll
		default:
		}
		if err != nil {
			// תיקייה שאין אליה גישה לא עוצרת את השאר
			if d != nil && d.IsDir() {
				return filepath.SkipDir
			}
			return nil
		}
		if p == dir {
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
		if !d.Type().IsRegular() || !searchable(d.Name()) {
			return nil
		}
		st, err := d.Info()
		if err != nil {
			return nil
		}
		sub := filepath.Dir(rel)
		if sub == "." {
			sub = ""
		}
		files = append(files, folderFile{Path: p, Name: d.Name(), Dir: sub, Mtime: st.ModTime().UnixMilli(), Size: st.Size()})
		return nil
	})
	return files, more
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
		if err != nil || (i < len(parts)-1 && !st.IsDir()) || (i == len(parts)-1 && !st.Mode().IsRegular()) {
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
		files, more := listFolder(dir, r.Context().Done())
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
