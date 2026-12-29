package main

// הועבר מ־server.go (בלי שינוי) – כדי שכל קובץ יישאר קטן.

import (
	"encoding/json"
	"net/http"
	"path/filepath"
	"strconv"
	"strings"
	"sync/atomic"
	"time"
)

// ---------- העברת הנתונים מהגרסה הישנה (file://) ----------
// דף migrate.html (נפתח מקובץ מקומי, Origin: null) קורא את localStorage ואת IndexedDB של הגרסה הישנה
// ושולח אותם לכאן, עם הסיסמה החד־פעמית. לא דורס מפתח שכבר קיים בדיסק.
func (s *server) migrate(w http.ResponseWriter, r *http.Request) {
	o := r.Header.Get("Origin")
	if !s.hostOK(r) || (o != "null" && o != "file://") {
		fail(w, 403, "forbidden")
		return
	}
	h := w.Header()
	h.Set("Access-Control-Allow-Origin", o)
	h.Set("Access-Control-Allow-Headers", "X-Ktavya-Migrate, Content-Type")
	h.Set("Access-Control-Allow-Methods", "POST")
	if r.Method == http.MethodOptions {
		w.WriteHeader(204)
		return
	}
	s.mu.Lock()
	tok := s.migrateTok
	s.mu.Unlock()
	if r.Method != http.MethodPost || !eq(r.Header.Get("X-Ktavya-Migrate"), tok) {
		fail(w, 403, "forbidden")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxBody)
	var q struct {
		LS       map[string]string `json:"ls"`
		Drafts   []json.RawMessage `json:"drafts"`
		Versions []json.RawMessage `json:"versions"`
		Done     bool              `json:"done"`
	}
	if readJSON(r, &q) != nil {
		fail(w, 400, "bad")
		return
	}
	n := 0
	putNew := func(k, v string) {
		if _, ok, err := s.kvRead(k); err != nil || ok {
			return
		}
		if s.kvPut(k, v) == nil {
			n++
		}
	}
	for k, v := range q.LS {
		if strings.HasPrefix(k, "ktav") {
			putNew("ls/"+k, v)
		}
	}
	for _, d := range q.Drafts {
		var rec struct {
			DocID string `json:"docId"`
		}
		if json.Unmarshal(d, &rec) == nil && rec.DocID != "" {
			putNew("d/"+rec.DocID, string(d))
		}
	}
	for _, v := range q.Versions {
		var rec map[string]any
		if json.Unmarshal(v, &rec) != nil {
			continue
		}
		doc, _ := rec["docId"].(string)
		if doc == "" {
			continue
		}
		vidN := time.Now().UnixMilli()*1000 + atomic.AddInt64(&vidSeq, 1)%1000 // כמו בדף: אלפיות×1000 + מונה
		vid := strconv.FormatInt(vidN, 10)
		rec["vid"] = vidN
		b, _ := json.Marshal(rec)
		putNew("v/"+vid, string(b))
		putNew("vi/"+doc+"/"+vid, "1")
	}
	if q.Done {
		s.mu.Lock()
		s.migrateTok = ""
		s.mu.Unlock()
		atomicWrite(filepath.Join(s.data, "migrated.txt"), []byte(time.Now().Format(time.RFC3339)))
	}
	writeJSON(w, map[string]int{"written": n})
}
