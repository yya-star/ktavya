package main

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"testing"
)

type notebookBench struct {
	t *testing.T
	s *server
	h func(path string, body any) (int, map[string]any)
}

func newNotebookBench(t *testing.T) *notebookBench {
	t.Helper()
	b := &notebookBench{t: t, s: newServer(t.TempDir(), "")}
	routes := b.s.routes([]byte("x"))
	b.h = func(path string, body any) (int, map[string]any) {
		t.Helper()
		text, _ := json.Marshal(body)
		r := httptest.NewRequest("POST", "http://127.0.0.1/api/notebooks/"+path, bytes.NewReader(text))
		r.Host = "127.0.0.1:" + strconv.Itoa(b.s.port)
		r.Header.Set("X-Ktavya-Token", b.s.token)
		w := httptest.NewRecorder()
		routes.ServeHTTP(w, r)
		out := map[string]any{}
		json.Unmarshal(w.Body.Bytes(), &out)
		return w.Code, out
	}
	return b
}

func (b *notebookBench) pick(p string) {
	old := pickPath
	pickPath = func(bool, string) (string, error) { return p, nil }
	b.t.Cleanup(func() { pickPath = old })
}

func (b *notebookBench) want(code int, path string, body any) map[string]any {
	b.t.Helper()
	got, out := b.h(path, body)
	if got != code {
		b.t.Fatalf("%s %v: %d, want %d (%v)", path, body, got, code, out)
	}
	return out
}

func put(t *testing.T, p, text string) string {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(p), 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(p, []byte(text), 0600); err != nil {
		t.Fatal(err)
	}
	return p
}

func content(p string) string {
	b, err := os.ReadFile(p)
	if err != nil {
		return "אין"
	}
	return string(b)
}

type q map[string]string

func TestNotebookAccess(t *testing.T) {
	b := newNotebookBench(t)
	dir := t.TempDir()
	root := filepath.Join(dir, "שיעורים")
	page := put(t, filepath.Join(root, "א", "דף.docx"), "1")
	out := put(t, filepath.Join(dir, "בחוץ", "סוד.docx"), "2")
	linkFolder(t, filepath.Join(root, "קישור"), filepath.Dir(out))
	put(t, filepath.Join(root, "א", recoveryPrefix+"1", "דף.docx"), "3") // שמירה שבאמצע, ולא מקטע

	// שום דבר לא נפתח לפני שהמשתמש בחר את התיקייה
	b.want(403, "read", q{"root": root})
	b.want(403, "open", q{"path": page})
	b.pick("")
	if got := b.want(200, "pick", q{}); got["cancelled"] != true {
		t.Fatal(got)
	}
	b.pick(root)
	b.want(200, "pick", q{})
	view := b.want(200, "read", q{"root": root})
	if s := view["sections"].([]any); len(s) != 1 || s[0].(map[string]any)["name"] != "א" {
		t.Fatal(s)
	}
	if f := view["files"].([]any); len(f) != 2 { // הדף והקישור
		t.Fatal(f)
	}
	if got := b.want(200, "open", q{"path": page}); got["name"] != "דף.docx" {
		t.Fatal(got)
	}
	if _, ok := b.s.isAllowed(page); !ok {
		t.Fatal("open page is not allowed")
	}
	// מחוץ למחברת, דרך קישור תיקייה, ודרך ".."
	for _, p := range []string{out, filepath.Join(root, "קישור", "סוד.docx"), root + "/א/../../בחוץ/סוד.docx"} {
		b.want(403, "open", q{"path": p})
		b.want(403, "peek", q{"path": p})
	}
	for _, section := range []string{"..", "קישור", "../בחוץ", "אין"} {
		b.want(403, "page", q{"root": root, "section": section, "name": "x.docx", "b64": "eA=="})
	}
	for _, name := range []string{"", ".x.docx", "a/b.docx", "con.docx", "COM1.docx", "x.exe", "x.docx.", "~$x.docx"} {
		b.want(400, "page", q{"root": root, "section": "א", "name": name, "b64": "eA=="})
	}
	// קובץ ממקום אחר: רק אחרי שנבחר בחלון
	b.pick(out)
	b.want(200, "pick-file", q{})
	b.want(200, "open", q{"path": out})
	links, _ := json.Marshal([]string{out, page, filepath.Join(root, "א", "אין.docx"), filepath.Join(dir, "זר.docx")})
	state := b.want(200, "links", q{"text": string(links)})["state"].([]any)
	if state[0] != "" || state[1] != "" || state[2] != "denied" || state[3] != "denied" {
		t.Fatal(state)
	}
	// הרשימה נשמרת להפעלה הבאה, והסרה ממנה לא נוגעת בתיקייה
	again := newServer(b.s.home, "")
	if l, err := again.notebookLists(); err != nil || len(l.Roots) != 1 || len(l.Links) != 1 {
		t.Fatal(l, err)
	}
	b.want(200, "forget", q{"root": root})
	b.want(403, "read", q{"root": root})
	if content(page) != "1" {
		t.Fatal("forget changed a file")
	}
}

func TestNotebookFilesAreNeverOverwritten(t *testing.T) {
	b := newNotebookBench(t)
	root := filepath.Join(t.TempDir(), "מחברת")
	one := put(t, filepath.Join(root, "א", "דף.docx"), "ראשון")
	put(t, filepath.Join(root, "ב", "דף.docx"), "שני")
	b.pick(root)
	b.want(200, "pick", q{})

	got := b.want(200, "page", q{"root": root, "section": "א", "name": "דף.docx", "b64": base64.StdEncoding.EncodeToString([]byte("חדש"))})
	if got["name"] != "דף 2.docx" || content(one) != "ראשון" || content(got["path"].(string)) != "חדש" {
		t.Fatal(got)
	}
	b.want(409, "section", q{"root": root, "name": "ב"})
}

func TestNotebookMeta(t *testing.T) {
	b := newNotebookBench(t)
	root := t.TempDir()
	b.pick(root)
	b.want(200, "pick", q{})
	first := b.want(200, "meta", q{"root": root, "text": `{"a":1}`})["stamp"].(string)
	// חלון אחר כתב בינתיים
	b.want(409, "meta", q{"root": root, "text": `{"a":2}`})
	b.want(200, "meta", q{"root": root, "text": `{"a":3}`, "stamp": first})
	b.want(409, "meta", q{"root": root, "text": `{"a":4}`, "stamp": first})
	b.want(400, "meta", q{"root": root, "text": `לא`, "stamp": first})
	if v := b.want(200, "read", q{"root": root}); v["meta"] != `{"a":3}` || len(v["files"].([]any)) != 0 {
		t.Fatal(v)
	}
}

func TestBrokenNotebookListIsKept(t *testing.T) {
	s := newServer(t.TempDir(), "")
	put(t, s.notebooksFile(), "{קטוע")
	if err := s.changeNotebooks(func(l *notebookList) { l.Roots = with(l.Roots, "x") }); err == nil {
		t.Fatal("a list that cannot be read was replaced")
	}
	if content(s.notebooksFile()) != "{קטוע" {
		t.Fatal("list changed")
	}
}
