package main

// "עמודי Word": המנוע של העמודים (source/word-pages) וקובצי הגופנים שהוא צריך. הוא מודד אותיות מתוך הקובץ עצמו,
// והדפדפן לא נותן את הקובץ. שניהם נטענים רק כשהמשתמש עובר לתצוגה הזו.

import (
	"embed"
	"encoding/binary"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

// הקובץ הזה עצמו מתאים לתבנית, ולכן הבנייה מצליחה גם בלי המנוע: אז אין תשובה, והכפתור לא מוצג
//
//go:embed word-pages*
var wordPages embed.FS

const maxFontFile = 64 << 20

var fontIndex struct {
	sync.Mutex
	files map[string][]string
	read  time.Time
}

// fontFiles – הקבצים של משפחת גופנים, לפי השם באנגלית או בעברית
func fontFiles(family string) []string {
	fontIndex.Lock()
	defer fontIndex.Unlock()
	// גופן שהותקן בזמן שהתוכנה פתוחה נמצא בפעם הבאה
	if fontIndex.files == nil || time.Since(fontIndex.read) > 5*time.Minute {
		fontIndex.files = map[string][]string{}
		for _, d := range fontDirs() {
			ents, _ := os.ReadDir(d)
			for _, e := range ents {
				ext := strings.ToLower(filepath.Ext(e.Name()))
				if e.IsDir() || ext != ".ttf" && ext != ".otf" && ext != ".ttc" {
					continue
				}
				path, seen := filepath.Join(d, e.Name()), map[string]bool{}
				for _, sf := range readFontFile(path) {
					for _, n := range []string{sf.F, sf.N} {
						k := strings.ToLower(n)
						if k != "" && !seen[k] {
							seen[k] = true
							fontIndex.files[k] = append(fontIndex.files[k], path)
						}
					}
				}
			}
		}
		fontIndex.read = time.Now()
	}
	return fontIndex.files[strings.ToLower(strings.TrimSpace(family))]
}

func (s *server) wordPagesRoutes(m *http.ServeMux) {
	m.HandleFunc("/api/word-pages/engine", s.guard(func(w http.ResponseWriter, r *http.Request) {
		b, err := fs.ReadFile(wordPages, "word-pages.wasm.gz")
		if err != nil {
			fail(w, 404, "no engine")
			return
		}
		w.Header().Set("Content-Type", "application/wasm")
		w.Header().Set("Content-Encoding", "gzip")
		w.Write(b)
	}))
	// הקוד של ה־Worker. Worker עם כתובת משלו פועל לפי הכללים שבתשובה הזו ולא לפי אלה של הדף: רק כאן מותר להריץ WebAssembly,
	// ומכאן אין גישה לרשת או לשרת. את המנוע ואת הגופנים הדף מעביר אליו.
	m.HandleFunc("/word-pages.js", func(w http.ResponseWriter, r *http.Request) {
		if sfs := r.Header.Get("Sec-Fetch-Site"); !s.hostOK(r) || (sfs != "" && sfs != "same-origin" && sfs != "none") {
			fail(w, 403, "forbidden")
			return
		}
		glue, err := fs.ReadFile(wordPages, "word-pages-glue.js")
		worker, err2 := fs.ReadFile(wordPages, "word-pages-worker.js")
		if err != nil || err2 != nil {
			fail(w, 404, "no engine")
			return
		}
		h := w.Header()
		h.Set("Content-Type", "text/javascript; charset=utf-8")
		h.Set("Cache-Control", "no-store")
		h.Set("Content-Security-Policy", "default-src 'none'; script-src 'wasm-unsafe-eval'")
		w.Write(glue)
		w.Write([]byte("\n"))
		w.Write(worker)
	})
	// התשובה: הקבצים של המשפחה זה אחרי זה, ולפני כל אחד האורך שלו בארבעה בתים
	m.HandleFunc("/api/word-pages/font", s.guard(func(w http.ResponseWriter, r *http.Request) {
		var q struct{ Family string }
		if readJSON(r, &q) != nil || q.Family == "" {
			fail(w, 400, "bad")
			return
		}
		w.Header().Set("Content-Type", "application/octet-stream")
		for _, path := range fontFiles(q.Family) {
			if info, err := os.Stat(path); err != nil || info.Size() > maxFontFile {
				continue
			}
			b, err := os.ReadFile(path)
			if err != nil {
				continue
			}
			var n [4]byte
			binary.LittleEndian.PutUint32(n[:], uint32(len(b)))
			w.Write(n[:])
			w.Write(b)
		}
	}))
}
