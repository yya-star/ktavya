package main

import (
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestBigWrite(t *testing.T) {
	home, dir := t.TempDir(), t.TempDir()
	start := func() (*server, func(map[string]any) (int, string)) {
		s := newServer(home, t.TempDir())
		s.port = 1
		var m *http.ServeMux = s.routes(nil)
		return s, func(q map[string]any) (int, string) {
			raw, _ := json.Marshal(q)
			r := httptest.NewRequest("POST", "/api/file/big", strings.NewReader(string(raw)))
			r.Host = "127.0.0.1:1"
			r.Header.Set("X-Ktavya-Token", s.token)
			w := httptest.NewRecorder()
			m.ServeHTTP(w, r)
			var out struct{ ID string }
			json.Unmarshal(w.Body.Bytes(), &out)
			return w.Code, out.ID
		}
	}
	s, post := start()
	path := filepath.Join(dir, "גיבוי.kybackup")
	if code, _ := post(map[string]any{"do": "begin", "path": path}); code != 403 {
		t.Fatal("a path that was not chosen", code)
	}
	s.allow(path)
	if err := os.WriteFile(path, []byte("קודם"), 0600); err != nil {
		t.Fatal(err)
	}
	holds := func(want string, files int) {
		t.Helper()
		if b, _ := os.ReadFile(path); string(b) != want {
			t.Fatalf("target: %q", b)
		}
		if all, _ := os.ReadDir(dir); len(all) != files {
			t.Fatal("files:", len(all))
		}
	}
	part := func(id string, at int, text string) int {
		code, _ := post(map[string]any{"do": "part", "id": id, "at": at, "b64": base64.StdEncoding.EncodeToString([]byte(text))})
		return code
	}
	end := func(id string, at int) int {
		code, _ := post(map[string]any{"do": "end", "id": id, "at": at})
		return code
	}
	begin := func() string {
		t.Helper()
		code, id := post(map[string]any{"do": "begin", "path": path})
		if code != 200 || id == "" {
			t.Fatal("begin", code)
		}
		return id
	}

	// הקובץ הקודם נשאר עד הסוף. חלק כפול נדחה
	id := begin()
	if part(id, 0, "abc") != 200 || part(id, 0, "abc") != 409 || part(id, 3, "de") != 200 {
		t.Fatal("parts")
	}
	holds("קודם", 2)
	if end(id, 5) != 200 || end(id, 5) != 409 {
		t.Fatal("end")
	}
	holds("abcde", 1)

	// חלק חסר בסוף, וביטול
	id = begin()
	part(id, 0, "xyz")
	if end(id, 4) != 409 {
		t.Fatal("a missing part")
	}
	id = begin()
	part(id, 0, "xyz")
	post(map[string]any{"do": "cancel", "id": id})
	if part(id, 3, "x") != 409 {
		t.Fatal("after cancel")
	}
	holds("abcde", 1)

	// התוכנה נפלה באמצע: ההפעלה הבאה מוחקת את השארית, ורק אותה
	id = begin()
	part(id, 0, "xyz")
	s.big.open[id].tmp.Close()
	other := filepath.Join(dir, "אחר.txt")
	os.WriteFile(other, nil, 0600)
	os.WriteFile(filepath.Join(s.bigNotes(), "forged"), []byte(other), 0600)
	holds("abcde", 3)
	start()
	holds("abcde", 2)
	if notes, _ := os.ReadDir(s.bigNotes()); len(notes) != 0 {
		t.Fatal("notes:", len(notes))
	}
}
