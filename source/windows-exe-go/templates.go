package main

// תבניות העימוד בתיקייה שמשותפת לתוכנות של רושם במחשב: קובץ .ktlayout לכל תבנית.
// המזהה שבתוך הקובץ קובע, ולא שם הקובץ. העורך בודק את התוכן (doc/mylayout.js); כאן נבדקים רק המזהה, הסוג והגודל.

import (
	"encoding/json"
	"errors"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
)

const (
	templateExt      = ".ktlayout"
	templateMaxBytes = 1 << 20
	templateMaxFiles = 300
)

var (
	templateIDRe   = regexp.MustCompile(`^[\w-]{1,40}$`)
	templateNameRe = regexp.MustCompile(`[\\/:*?"<>|.\x00-\x1f]+`)
	templatesMu    sync.Mutex
)

type templateOnDisk struct{ path, id, text string }

func (s *server) templatesDir() string { return s.sharedDir("templates") }

// sharedDir: תיקייה בתוכן שמשותף לתוכנות. בפרופיל נפרד (בדיקות, התקנת ניסיון) – תיקייה משלו, כדי לא לגעת בתוכן של המשתמש
func (s *server) sharedDir(name string) string {
	base := os.Getenv("LOCALAPPDATA")
	if base != "" && normPath(s.home) == normPath(filepath.Join(base, "Ktavya")) {
		return filepath.Join(base, "Roshem", name)
	}
	return filepath.Join(s.home, name)
}

// unread – קבצים שלא נקראו: העורך לא מוחק תבניות כשיש כאלה
func readTemplates(dir string) (list []templateOnDisk, unread int, exists bool, err error) {
	entries, err := os.ReadDir(dir)
	if errors.Is(err, fs.ErrNotExist) {
		return nil, 0, false, nil
	}
	if err != nil {
		return nil, 0, false, err
	}
	seen := map[string]bool{}
	for _, e := range entries {
		if e.IsDir() || !strings.EqualFold(filepath.Ext(e.Name()), templateExt) {
			continue
		}
		p := filepath.Join(dir, e.Name())
		info, err := e.Info()
		if err != nil || info.Size() > templateMaxBytes || len(list) >= templateMaxFiles {
			unread++
			continue
		}
		b, err := os.ReadFile(p)
		if err != nil {
			unread++
			continue
		}
		text := strings.TrimPrefix(string(b), "\ufeff")
		var head struct{ ID string }
		if json.Unmarshal([]byte(text), &head) != nil || !templateIDRe.MatchString(head.ID) {
			unread++
			continue
		}
		if !seen[head.ID] {
			seen[head.ID] = true
			list = append(list, templateOnDisk{p, head.ID, text})
		}
	}
	return list, unread, true, nil
}

func saveTemplate(dir, id, name, text string) error {
	var head struct{ ID, Kind string }
	if !templateIDRe.MatchString(id) || len(text) > templateMaxBytes || json.Unmarshal([]byte(text), &head) != nil || head.ID != id || head.Kind != "ktav-layout" {
		return errors.New("bad template")
	}
	old, _, _, err := readTemplates(dir)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(dir, 0755); err != nil {
		return err
	}
	clean := []rune(strings.TrimSpace(templateNameRe.ReplaceAllString(name, " ")))
	if len(clean) > 60 {
		clean = clean[:60]
	}
	path := filepath.Join(dir, strings.TrimSpace(string(clean))+"-"+id+templateExt)
	if err := atomicWrite(path, []byte(text)); err != nil {
		return err
	}
	// שם חדש לאותה תבנית: הקובץ בשם הקודם יורד, אחרי שהחדש נכתב
	for _, f := range old {
		if f.id == id && normPath(f.path) != normPath(path) {
			os.Remove(f.path)
		}
	}
	return nil
}

func deleteTemplate(dir, id string) error {
	list, _, _, err := readTemplates(dir)
	if err != nil {
		return err
	}
	for _, f := range list {
		if f.id == id {
			return os.Remove(f.path)
		}
	}
	return nil
}

func (s *server) templateRoutes(m *http.ServeMux) {
	handle := func(path string, run func(q struct{ ID, Name, Text string }) (any, error)) {
		m.HandleFunc(path, s.guard(func(w http.ResponseWriter, r *http.Request) {
			var q struct{ ID, Name, Text string }
			if readJSON(r, &q) != nil {
				fail(w, 400, "bad")
				return
			}
			templatesMu.Lock()
			defer templatesMu.Unlock()
			out, err := run(q)
			if err != nil {
				fail(w, 500, err.Error())
				return
			}
			writeJSON(w, out)
		}))
	}
	ok := map[string]bool{"ok": true}
	handle("/api/templates/list", func(struct{ ID, Name, Text string }) (any, error) {
		list, unread, exists, err := readTemplates(s.templatesDir())
		texts := []string{}
		for _, f := range list {
			texts = append(texts, f.text)
		}
		return map[string]any{"templates": texts, "unread": unread, "exists": exists}, err
	})
	handle("/api/templates/save", func(q struct{ ID, Name, Text string }) (any, error) {
		return ok, saveTemplate(s.templatesDir(), q.ID, q.Name, q.Text)
	})
	handle("/api/templates/delete", func(q struct{ ID, Name, Text string }) (any, error) {
		return ok, deleteTemplate(s.templatesDir(), q.ID)
	})
}
