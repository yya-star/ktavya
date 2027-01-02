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
	"time"
)

type backupTest struct {
	*testing.T
	s    *server
	m    *http.ServeMux
	root string // התיקייה שהמשתמש בחר
}

func newBackupTest(t *testing.T) *backupTest {
	dir := t.TempDir()
	s := newServer(filepath.Join(dir, "home"), "")
	s.port = 1
	root := filepath.Join(dir, "כונן")
	for _, d := range []string{s.home, root} {
		if err := os.MkdirAll(d, 0700); err != nil {
			t.Fatal(err)
		}
	}
	return &backupTest{t, s, s.routes(nil), root}
}

func (b *backupTest) post(path string, body map[string]any) (int, map[string]any) {
	b.Helper()
	raw, _ := json.Marshal(body)
	r := httptest.NewRequest("POST", "/api/backup/"+path, strings.NewReader(string(raw)))
	r.Host = "127.0.0.1:1"
	r.Header.Set("X-Ktavya-Token", b.s.token)
	w := httptest.NewRecorder()
	b.m.ServeHTTP(w, r)
	out := map[string]any{}
	if json.Unmarshal(w.Body.Bytes(), &out) != nil {
		out["error"] = strings.TrimSpace(w.Body.String())
	}
	return w.Code, out
}

func (b *backupTest) write(doc, title, text string) string {
	b.Helper()
	code, out := b.post("write", map[string]any{"doc": doc, "title": title, "ext": ".ktav", "b64": base64.StdEncoding.EncodeToString([]byte(text))})
	if code != 200 {
		b.Fatalf("write: %d %v", code, out)
	}
	return out["file"].(string)
}

func (b *backupTest) state() string {
	b.Helper()
	_, out := b.post("state", nil)
	return out["state"].(string)
}

func (b *backupTest) path(file string) string {
	return filepath.Join(b.root, backupName, filepath.FromSlash(file))
}

func TestBackupCopies(t *testing.T) {
	b := newBackupTest(t)
	if code, out := b.post("write", map[string]any{"doc": "d1", "ext": ".ktav", "b64": "eA=="}); code != 409 || out["error"] != "off" || b.state() != "off" {
		t.Fatalf("no folder was chosen: %d %v", code, out)
	}
	if err := b.s.chooseBackup(b.root); err != nil {
		t.Fatal(err)
	}
	first := b.write("d1", `א/ב: "ג"`, "ראשון")
	if b.state() != "ok" || !strings.HasPrefix(first, "א ב ג – ") {
		t.Fatalf("first copy: %q", first)
	}
	// שינוי שם של החיבור, שני עותקים באותה שנייה, וחיבור אחר באותו שם
	second, other := b.write("d1", "שם חדש", "שני"), b.write("d2", `א/ב: "ג"`, "אחר")
	if filepath.Dir(second) != filepath.Dir(first) || second == first || filepath.Dir(other) == filepath.Dir(first) {
		t.Fatalf("folders: %q %q %q", first, second, other)
	}
	if text, _ := os.ReadFile(b.path(first)); string(text) != "ראשון" {
		t.Fatalf("an older copy was changed: %q", text)
	}
	foreign := filepath.Join(filepath.Dir(b.path(first)), "שלי.ktav")
	if err := os.WriteFile(foreign, []byte("x"), 0600); err != nil {
		t.Fatal(err)
	}
	_, out := b.post("list", nil)
	if files := out["files"].([]any); len(files) != 4 {
		t.Fatalf("list: %v", files)
	}
	if _, out := b.post("list", map[string]any{"doc": "d2"}); len(out["files"].([]any)) != 1 {
		t.Fatalf("list of one document: %v", out)
	}
	_, out = b.post("read", map[string]any{"file": second})
	if text, _ := base64.StdEncoding.DecodeString(out["b64"].(string)); string(text) != "שני" {
		t.Fatalf("read: %q", text)
	}
	for _, bad := range []string{"../../home/backup.json", backupMarker, "", b.path(first), filepath.Dir(first) + "/חסר.ktav", "../" + backupName + "/" + first, "./" + backupMarker} {
		if code, _ := b.post("read", map[string]any{"file": bad}); code != 403 {
			t.Fatalf("read %q: %d", bad, code)
		}
	}
	for _, q := range []map[string]any{{"doc": "", "ext": ".ktav", "b64": "eA=="}, {"doc": "d", "ext": ".exe", "b64": "eA=="}, {"doc": "d", "ext": "/../x.ktav", "b64": "eA=="}, {"doc": "d", "ext": ".ktav", "b64": ""}} {
		if code, _ := b.post("write", q); code != 400 {
			t.Fatalf("write %v: %d", q, code)
		}
	}
}

func TestBackupView(t *testing.T) {
	old, b := newBackupTest(t), newBackupTest(t) // מחשב חדש: התיקייה נבחרת לשחזור, בלי להדליק את הגיבוי
	if err := old.s.chooseBackup(old.root); err != nil {
		t.Fatal(err)
	}
	file := old.write("d1", "א", "1")
	if err := b.s.viewBackup(b.root); err == nil {
		t.Fatal("a folder without copies")
	}
	if code, _ := b.post("list", map[string]any{"view": true}); code != 409 {
		t.Fatalf("no folder was chosen: %d", code)
	}
	for _, dir := range []string{old.root, filepath.Join(old.root, backupName)} {
		if err := b.s.viewBackup(dir); err != nil {
			t.Fatal(err)
		}
		if _, out := b.post("list", map[string]any{"view": true}); len(out["files"].([]any)) != 1 {
			t.Fatalf("list: %v", out)
		}
	}
	if code, out := b.post("read", map[string]any{"view": true, "file": file}); code != 200 || out["b64"] != "MQ==" {
		t.Fatalf("read: %d %v", code, out)
	}
	if b.state() != "off" {
		t.Fatal("viewing does not switch the copies on")
	}
	if code, _ := b.post("read", map[string]any{"file": file}); code != 409 {
		t.Fatalf("without asking for the viewed folder: %d", code)
	}
}

func TestBackupDrop(t *testing.T) {
	b := newBackupTest(t)
	if err := b.s.chooseBackup(b.root); err != nil {
		t.Fatal(err)
	}
	plain, touched, edited, other := b.write("d1", "א", "1111"), b.write("d1", "א", "2222"), b.write("d1", "א", "3333"), b.write("d2", "ב", "4444")
	later := time.Now().Add(time.Hour)
	if err := os.Chtimes(b.path(touched), later, later); err != nil { // שירות סנכרון שינה רק את הזמן
		t.Fatal(err)
	}
	if err := os.WriteFile(b.path(edited), []byte("נערך"[:4]), 0600); err != nil { // אותו גודל, תוכן אחר
		t.Fatal(err)
	}
	if err := os.Chtimes(b.path(edited), later, later); err != nil {
		t.Fatal(err)
	}
	foreign := filepath.ToSlash(filepath.Dir(plain)) + "/שלי.ktav"
	if err := os.WriteFile(b.path(foreign), []byte("x"), 0600); err != nil {
		t.Fatal(err)
	}
	_, out := b.post("drop", map[string]any{"doc": "d1", "files": []string{plain, touched, edited, other, foreign, "../../home/backup.json"}})
	if got := out["dropped"].([]any); len(got) != 2 || got[0] != plain || got[1] != touched {
		t.Fatalf("dropped: %v", got)
	}
	for _, kept := range []string{edited, other, foreign} {
		if _, err := os.Stat(b.path(kept)); err != nil {
			t.Fatalf("%q was deleted", kept)
		}
	}
}

func TestBackupFolderState(t *testing.T) {
	b := newBackupTest(t)
	if err := b.s.chooseBackup(b.root); err != nil {
		t.Fatal(err)
	}
	file := b.write("d1", "א", "1")
	away := b.root + "-מנותק"
	if err := os.Rename(b.root, away); err != nil {
		t.Fatal(err)
	}
	refused := func(want string) {
		t.Helper()
		if got := b.state(); got != want {
			t.Fatalf("state %q, want %q", got, want)
		}
		code, out := b.post("write", map[string]any{"doc": "d1", "ext": ".ktav", "b64": "eA=="})
		dropped, _ := b.post("drop", map[string]any{"doc": "d1", "files": []string{file}})
		if code != 409 || out["error"] != want || dropped != 409 {
			t.Fatalf("%s: write %d %v, drop %d", want, code, out, dropped)
		}
	}
	refused("missing")
	// כונן אחר באותה אות: בלי הסימון, ואחר כך עם סימון אחר
	if err := os.Mkdir(b.root, 0700); err != nil {
		t.Fatal(err)
	}
	refused("other")
	if entries, _ := os.ReadDir(b.root); len(entries) != 0 {
		t.Fatal("something was written to another drive")
	}
	stranger := newBackupTest(t)
	if err := stranger.s.chooseBackup(b.root); err != nil {
		t.Fatal(err)
	}
	refused("other")
	if err := os.RemoveAll(b.root); err != nil {
		t.Fatal(err)
	}
	if err := os.Rename(away, b.root); err != nil {
		t.Fatal(err)
	}
	if b.state() != "ok" {
		t.Fatal("the drive is back")
	}
	// כיבוי לא מוחק דבר. בחירה חוזרת, גם של התיקייה הפנימית, ממשיכה עם אותם עותקים
	b.post("off", nil)
	if b.state() != "off" {
		t.Fatal("off")
	}
	if err := b.s.chooseBackup(filepath.Join(b.root, backupName)); err != nil {
		t.Fatal(err)
	}
	if _, out := b.post("state", nil); out["dir"] != b.root {
		t.Fatalf("the inner folder: %v", out)
	}
	if _, out := b.post("drop", map[string]any{"doc": "d1", "files": []string{file}}); len(out["dropped"].([]any)) != 1 {
		t.Fatalf("copies are still known: %v", out)
	}
}

func TestBackupLocked(t *testing.T) {
	b := newBackupTest(t)
	if err := b.s.chooseBackup(b.root); err != nil {
		t.Fatal(err)
	}
	open, locked := b.write("d1", "א", `{"format":"ktav-yad","text":"גלוי"}`), b.write("d1", "א", `{"format":"ktav-yad-locked","data":"x"}`)
	word := b.write("d1", "א", "\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1 docx")
	_, out := b.post("list", map[string]any{"doc": "d1"})
	got := map[string]bool{}
	for _, f := range out["files"].([]any) {
		f := f.(map[string]any)
		got[f["file"].(string)] = f["locked"] == true
	}
	if len(got) != 3 || got[open] || !got[locked] || !got[word] {
		t.Fatalf("locked: %v", got)
	}
	// קובץ שעוד לא ירד מהענן לא נקרא: לפי הרישום, ובלי רישום – לא ידוע
	yes, no := true, false
	for _, c := range []struct {
		record        *bool
		locked, known bool
	}{{&yes, true, true}, {&no, false, true}, {nil, false, false}} {
		if locked, known := copyLock(b.path(open), true, backupCopy{Locked: c.record}); locked != c.locked || known != c.known {
			t.Fatal("cloud", c, locked, known)
		}
	}
	state, err := b.s.loadBackup()
	if err != nil || *state.Copies[state.ID][open].Locked || !*state.Copies[state.ID][locked].Locked {
		t.Fatal("not recorded", err)
	}
}
