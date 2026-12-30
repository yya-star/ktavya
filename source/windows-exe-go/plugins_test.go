// בדיקות לתוספים מהתיקייה: רשימת הקבצים (בלי קובצי הפעלה), חלק מקומי שמחזיר תשובות, דחיית helper מחוץ לתיקייה
package main

import (
	"bufio"
	"bytes"
	"encoding/json"
	"io"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// קובץ הבדיקה עצמו משמש כחלק מקומי לדוגמה: כשהוא מופעל כ־helper הוא עונה על בקשות ויוצא
func init() {
	if os.Getenv("KY_TEST_HELPER") != "1" || os.Getenv("KTAVYA_PLUGIN") == "" {
		return
	}
	sc := bufio.NewScanner(os.Stdin)
	for sc.Scan() {
		var q struct {
			ID     int64           `json:"id"`
			Method string          `json:"method"`
			Params json.RawMessage `json:"params"`
		}
		json.Unmarshal(sc.Bytes(), &q)
		rep := map[string]any{"id": q.ID}
		switch q.Method {
		case "echo":
			rep["result"] = map[string]any{"params": q.Params, "plugin": os.Getenv("KTAVYA_PLUGIN"), "data": os.Getenv("KTAVYA_DATA") != ""}
		default:
			rep["error"] = "unknown method"
		}
		b, _ := json.Marshal(rep)
		os.Stdout.Write(append(b, '\n'))
	}
	os.Exit(0)
}

func copyFile(t *testing.T, from, to string) {
	in, err := os.Open(from)
	if err != nil {
		t.Fatal(err)
	}
	defer in.Close()
	out, err := os.Create(to)
	if err != nil {
		t.Fatal(err)
	}
	defer out.Close()
	if _, err := io.Copy(out, in); err != nil {
		t.Fatal(err)
	}
	if err := out.Chmod(0o700); err != nil {
		t.Fatal(err)
	}
}

func TestPluginFolderAndHelper(t *testing.T) {
	home := t.TempDir()
	s := newServer(home, t.TempDir())
	s.port = 47997
	dir := filepath.Join(home, "plugins", "echo")
	os.MkdirAll(filepath.Join(dir, "img"), 0o700)
	os.WriteFile(filepath.Join(dir, "plugin.json"), []byte(`{"id":"echo","name":"e","version":"1","api":2,"helper":"helper.exe"}`), 0o600)
	os.WriteFile(filepath.Join(dir, "index.html"), []byte("<p>x</p>"), 0o600)
	os.WriteFile(filepath.Join(dir, "img", "a.png"), []byte{0x89, 'P', 'N', 'G'}, 0o600)
	exe, _ := os.Executable()
	copyFile(t, exe, filepath.Join(dir, "helper.exe"))
	// תיקייה עם helper שמצביע החוצה – לא מופעל
	bad := filepath.Join(home, "plugins", "bad")
	os.MkdirAll(bad, 0o700)
	os.WriteFile(filepath.Join(bad, "plugin.json"), []byte(`{"id":"bad","helper":"../echo/helper.exe"}`), 0o600)
	t.Setenv("KY_TEST_HELPER", "1")
	m := s.routes([]byte("<html></html>"))
	defer s.stopIdleHelpers(true)
	post := func(path string, body any) map[string]any {
		b, _ := json.Marshal(body)
		r := httptest.NewRequest("POST", "http://127.0.0.1:47997"+path, bytes.NewReader(b))
		r.Host = "127.0.0.1:47997"
		r.Header.Set("X-Ktavya-Token", s.token)
		w := httptest.NewRecorder()
		m.ServeHTTP(w, r)
		var out map[string]any
		if json.Unmarshal(w.Body.Bytes(), &out) != nil {
			t.Fatal(path, w.Code, w.Body.String())
		}
		return out
	}
	list := post("/api/plugins/list", nil)["plugins"].([]any)
	if len(list) != 2 {
		t.Fatal("list", list)
	}
	var echo map[string]any
	for _, it := range list {
		if it.(map[string]any)["id"] == "echo" {
			echo = it.(map[string]any)
		}
	}
	files := echo["files"].(map[string]any)
	if _, ok := files["helper.exe"]; ok {
		t.Fatal("executable listed")
	}
	if !strings.HasPrefix(files["img/a.png"].(string), "data:image/png;base64,") || files["index.html"] != "<p>x</p>" || echo["helper"] != true {
		t.Fatal("files", echo)
	}
	r := post("/api/plugins/call", map[string]any{"plugin": "echo", "method": "echo", "params": map[string]any{"q": "שו״ע"}})
	res, _ := r["result"].(map[string]any)
	if res == nil || res["plugin"] != "echo" || res["data"] != true || res["params"].(map[string]any)["q"] != "שו״ע" {
		t.Fatal("call", r)
	}
	if r := post("/api/plugins/call", map[string]any{"plugin": "echo", "method": "nope"}); r["error"] != "unknown method" {
		t.Fatal("error", r)
	}
	if r := post("/api/plugins/call", map[string]any{"plugin": "bad", "method": "echo"}); r["error"] == nil {
		t.Fatal("helper outside folder ran", r)
	}
	if r := post("/api/plugins/call", map[string]any{"plugin": "../x", "method": "echo"}); r["error"] == nil {
		t.Fatal("bad id accepted", r)
	}
}
