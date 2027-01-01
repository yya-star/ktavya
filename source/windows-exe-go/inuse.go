// קובץ שפתוח לעריכה במקום אחר: ב־Word או בתוכנה אחרת שנועלת אותו, או ברושם במחשב אחר.
//
//	הנעילה של Word נבדקת בקובץ עצמו. קובץ הבעלים (~$) רק אומר מי פתח, כי אחרי קריסה הוא נשאר.
//	רושם לא נועל את הקובץ. הוא מחזיק לידו סימן נסתר, ש־Windows מוחק כשהתוכנה נסגרת, גם בקריסה.
package main

import (
	"encoding/binary"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"os/user"
	"path/filepath"
	"strings"
	"sync"
	"unicode/utf16"
)

type fileUse struct {
	Busy    bool   `json:"busy"`
	Missing bool   `json:"missing,omitempty"`
	App     string `json:"app,omitempty"` // word, roshem או ריק
	By      string `json:"by,omitempty"`
	Host    string `json:"host,omitempty"`
	Here    bool   `json:"here,omitempty"` // רושם אחר באותו מחשב
}

type openMark struct {
	By   string `json:"by"`
	Host string `json:"host"`
}

type openMarks struct {
	mu   sync.Mutex
	held map[string]io.Closer // נתיב מנורמל → הסימן שמוחזק
}

func markPath(p string) string {
	return filepath.Join(filepath.Dir(p), "~$"+filepath.Base(p)+".roshem")
}

// Word משמיט את שתי האותיות הראשונות של שם ארוך, אחת בשם של שבע אותיות, ואף אחת בשם קצר
func wordOwner(p string) (name string, found bool) {
	dir, base := filepath.Dir(p), []rune(filepath.Base(p))
	for skip := 2; skip >= 0; skip-- {
		if len(base) <= skip {
			continue
		}
		b, err := readShared(filepath.Join(dir, "~$"+string(base[skip:])))
		if err == nil {
			return ownerName(b), true
		}
	}
	return "", false
}

// בקובץ הבעלים: השם בקידוד של Windows ב־54 הבתים הראשונים, ואחריו האורך והשם ב־UTF-16
func ownerName(b []byte) string {
	const at = 54
	if len(b) < at+2 {
		return ""
	}
	n := int(binary.LittleEndian.Uint16(b[at:]))
	if n == 0 || n > 53 || len(b) < at+2+2*n {
		return ""
	}
	u := make([]uint16, n)
	for i := range u {
		u[i] = binary.LittleEndian.Uint16(b[at+2+2*i:])
	}
	return cleanName(string(utf16.Decode(u)))
}

// השם מגיע מקובץ של מישהו אחר ומוצג בהודעה
func cleanName(s string) string {
	s = strings.TrimSpace(strings.Map(func(r rune) rune {
		if r < ' ' || r == 0x7f || r == 0xfffd {
			return -1
		}
		return r
	}, s))
	if r := []rune(s); len(r) > 60 {
		s = string(r[:60])
	}
	return s
}

func thisHolder() openMark {
	m := openMark{}
	m.Host, _ = os.Hostname()
	if u, err := user.Current(); err == nil {
		m.By = u.Name
		if m.By == "" {
			m.By = filepath.Base(strings.ReplaceAll(u.Username, `\`, "/"))
		}
	}
	return m
}

func (s *server) useOf(p string) fileUse {
	if _, err := os.Stat(p); err != nil {
		return fileUse{Missing: true}
	}
	if lockedElsewhere(p) {
		use := fileUse{Busy: true}
		if name, found := wordOwner(p); found {
			use.App, use.By = "word", name
		}
		return use
	}
	s.marks.mu.Lock()
	_, mine := s.marks.held[normPath(p)]
	s.marks.mu.Unlock()
	if mine || !markHeld(markPath(p)) {
		return fileUse{}
	}
	use := fileUse{Busy: true, App: "roshem"}
	var m openMark
	if b, err := readShared(markPath(p)); err == nil && json.Unmarshal(b, &m) == nil {
		use.By, use.Host = cleanName(m.By), cleanName(m.Host)
		host, _ := os.Hostname()
		use.Here = host != "" && strings.EqualFold(host, m.Host)
	}
	return use
}

// hold: הסימנים של הקבצים שפתוחים עכשיו, במקום הרשימה הקודמת. תיקייה שאי אפשר לכתוב בה נשארת בלי סימן
func (s *server) hold(paths []string) {
	s.marks.mu.Lock()
	defer s.marks.mu.Unlock()
	want := map[string]string{}
	for _, p := range paths {
		if v, ok := s.isAllowed(p); ok {
			want[normPath(v)] = v
		}
	}
	for k, c := range s.marks.held {
		if _, ok := want[k]; !ok {
			c.Close()
			delete(s.marks.held, k)
		}
	}
	text, _ := json.Marshal(thisHolder())
	for k, p := range want {
		if _, ok := s.marks.held[k]; ok {
			continue
		}
		if c, err := holdMark(markPath(p), text); err == nil && c != nil {
			if s.marks.held == nil {
				s.marks.held = map[string]io.Closer{}
			}
			s.marks.held[k] = c
		}
	}
}

func (s *server) useRoutes(m *http.ServeMux) {
	m.HandleFunc("/api/file/use", s.guard(func(w http.ResponseWriter, r *http.Request) {
		var q struct{ Path string }
		if readJSON(r, &q) != nil {
			fail(w, 400, "bad")
			return
		}
		p, ok := s.isAllowed(q.Path)
		if !ok {
			fail(w, 403, "path not allowed")
			return
		}
		writeJSON(w, s.useOf(p))
	}))
	m.HandleFunc("/api/file/hold", s.guard(func(w http.ResponseWriter, r *http.Request) {
		var q struct{ Paths []string }
		if readJSON(r, &q) != nil {
			fail(w, 400, "bad")
			return
		}
		s.hold(q.Paths)
		writeJSON(w, map[string]bool{"ok": true})
	}))
}
