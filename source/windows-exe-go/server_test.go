// בדיקות לשרת: שמות קבצים בטוחים ל־NTFS, זיהוי קובץ נעול לפי קוד שגיאה, statInfo. הרצה: go test (צריך KtavYad.html בתיקייה)
package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
)

func TestUnreadableDraft(t *testing.T) {
	s := &server{kv: t.TempDir(), port: 47998, token: "test"}
	key := "d/AbC"
	p, err := s.kvPath(key)
	if err != nil {
		t.Fatal(err)
	}
	if _, ok, err := s.kvRead(key); ok || err != nil {
		t.Fatalf("missing: %v %v", ok, err)
	}
	if err := os.Mkdir(p, 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(s.kvOldPath(key), []byte("stale"), 0600); err != nil {
		t.Fatal(err)
	}
	if _, ok, err := s.kvRead(key); ok || err == nil {
		t.Fatal("read failure concealed by fallback")
	}
	req := httptest.NewRequest("POST", "http://127.0.0.1:47998/api/kv/get", strings.NewReader(`{"keys":["d/AbC"]}`))
	req.Header.Set("X-Ktavya-Token", s.token)
	w := httptest.NewRecorder()
	s.routes(nil).ServeHTTP(w, req)
	if w.Code != 500 {
		t.Fatalf("expected read failure, got %d", w.Code)
	}
}

func TestKV(t *testing.T) {
	s := &server{kv: t.TempDir()}
	// old-style file for an uppercase key
	old := filepath.Join(s.kv, base64.RawURLEncoding.EncodeToString([]byte("d/AbC"))+".json")
	os.WriteFile(old, []byte("old"), 0600)
	if v, ok := s.kvGet("d/AbC"); !ok || v != "old" {
		t.Fatal("old read", v, ok)
	}
	if k := s.kvKeys("d/"); len(k) != 1 || k[0] != "d/AbC" {
		t.Fatal("keys", k)
	}
	s.kvPut("d/AbC", "new")
	if _, err := os.Stat(old); err == nil {
		t.Fatal("old not removed")
	}
	s.kvPut("d/abc", "low")
	if v, _ := s.kvGet("d/AbC"); v != "new" {
		t.Fatal("new read", v)
	}
	if k := s.kvKeys("d/"); len(k) != 2 {
		t.Fatal("keys2", k)
	}
	s.kvDel("d/AbC")
	if k := s.kvKeys("d/"); len(k) != 1 {
		t.Fatal("keys3", k)
	}
	if !isLockErr(&os.LinkError{Op: "rename", Err: syscall.Errno(32)}) || !isLockErr(fmt.Errorf("x: %w", syscall.Errno(33))) || isLockErr(errors.New("other")) {
		t.Fatal("lock")
	}
	mt, sz := statInfo("/nonexistent")
	if mt != 0 || sz != 0 {
		t.Fatal("stat")
	}
}

// הקבצים המותרים נחתכים לפי זמן הפתיחה האחרון, לא לפי סדר א־ב; קובץ allowed.json ישן נקרא
func TestAllowedOrder(t *testing.T) {
	dir := t.TempDir()
	s := &server{data: dir, allowed: map[string]string{}, allowedAt: map[string]int64{}}
	oldPath := filepath.Join(dir, "old.ktav")
	oldJSON, _ := json.Marshal([]string{oldPath}) // הפורמט של בעבר: רשימת נתיבים
	os.WriteFile(s.allowedFile(), oldJSON, 0600)
	s.loadAllowed()
	if _, ok := s.isAllowed(oldPath); !ok {
		t.Fatal("old format not read")
	}
	base := filepath.Join(dir, "f")
	for i := 0; i < maxAllowed+20; i++ {
		s.allow(fmt.Sprintf("%s%04d.ktav", base, maxAllowed+20-i)) // בסדר א־ב יורד: האחרון שנפתח הוא הראשון באלפבית
	}
	if len(s.allowed) != maxAllowed {
		t.Fatal("size", len(s.allowed))
	}
	if _, ok := s.isAllowed(fmt.Sprintf("%s%04d.ktav", base, 1)); !ok {
		t.Fatal("most recent (alphabetically first) was dropped")
	}
	if _, ok := s.isAllowed(fmt.Sprintf("%s%04d.ktav", base, maxAllowed+20)); ok {
		t.Fatal("oldest kept")
	}
	s2 := &server{data: dir, allowed: map[string]string{}, allowedAt: map[string]int64{}}
	s2.loadAllowed()
	if len(s2.allowed) != maxAllowed || s2.allowedAt[normPath(fmt.Sprintf("%s%04d.ktav", base, 1))] == 0 {
		t.Fatal("reload", len(s2.allowed))
	}
}

// fonts.js רק לדף של רושם; לדף יש Content-Security-Policy
func TestFontsAndCSP(t *testing.T) {
	s := &server{port: 47999, fontsDir: t.TempDir()}
	os.WriteFile(filepath.Join(s.fontsDir, "fonts.js"), []byte("window.__kySysFonts=[];"), 0600)
	m := s.routes([]byte("<html></html>"))
	get := func(path, sfs string) *httptest.ResponseRecorder {
		r := httptest.NewRequest("GET", "http://127.0.0.1:47999"+path, nil)
		r.Host = "127.0.0.1:47999"
		if sfs != "" {
			r.Header.Set("Sec-Fetch-Site", sfs)
		}
		w := httptest.NewRecorder()
		m.ServeHTTP(w, r)
		return w
	}
	if c := get("/fonts.js", "same-origin").Code; c != 200 {
		t.Fatal("same-origin", c)
	}
	if c := get("/fonts.js", "").Code; c != 200 {
		t.Fatal("no header", c)
	}
	if c := get("/fonts.js", "cross-site").Code; c != 403 {
		t.Fatal("cross-site", c)
	}
	csp := get("/", "").Header().Get("Content-Security-Policy")
	if !strings.Contains(csp, "connect-src 'self'") || !strings.Contains(csp, "object-src 'none'") {
		t.Fatal("csp", csp)
	}
}

// איפוס העדפות מהמתקין – רק ls/, הטיוטות נשארות
func TestResetPrefs(t *testing.T) {
	data := t.TempDir()
	s := &server{kv: filepath.Join(data, "kv")}
	os.MkdirAll(s.kv, 0700)
	s.kvPut("ls/ktav-studio-prefs", "{}")
	s.kvPut("d/doc1", "draft")
	resetPrefsIfAsked(data) // בלי סימון – כלום
	if _, ok := s.kvGet("ls/ktav-studio-prefs"); !ok {
		t.Fatal("removed without mark")
	}
	os.WriteFile(filepath.Join(data, "reset-prefs.txt"), []byte("reset"), 0600)
	resetPrefsIfAsked(data)
	if _, ok := s.kvGet("ls/ktav-studio-prefs"); ok {
		t.Fatal("prefs not removed")
	}
	if _, ok := s.kvGet("d/doc1"); !ok {
		t.Fatal("draft removed")
	}
	if _, err := os.Stat(filepath.Join(data, "reset-prefs.txt")); err == nil {
		t.Fatal("mark not removed")
	}
}

// כתיבה עם Expected: אם הקובץ השתנה מאז שנקרא – 409 והקובץ לא נדרס; אם לא השתנה – נכתב
func TestWriteExpected(t *testing.T) {
	home := t.TempDir()
	s := newServer(home, t.TempDir())
	s.port = 47998
	f := filepath.Join(t.TempDir(), "a.docx")
	os.WriteFile(f, []byte("old"), 0600)
	s.allow(f)
	m := s.routes([]byte("<html></html>"))
	sum := sha256.Sum256([]byte("old"))
	post := func(expected string) int {
		body, _ := json.Marshal(map[string]string{"path": f, "b64": base64.StdEncoding.EncodeToString([]byte("new")), "expected": expected})
		r := httptest.NewRequest("POST", "http://127.0.0.1:47998/api/file/write", bytes.NewReader(body))
		r.Host = "127.0.0.1:47998"
		r.Header.Set("X-Ktavya-Token", s.token)
		w := httptest.NewRecorder()
		m.ServeHTTP(w, r)
		return w.Code
	}
	if c := post(strings.Repeat("0", 64)); c != 409 {
		t.Fatal("changed file was overwritten", c)
	}
	if b, _ := os.ReadFile(f); string(b) != "old" {
		t.Fatal("content changed", string(b))
	}
	if c := post(hex.EncodeToString(sum[:])); c != 200 {
		t.Fatal("unchanged file not written", c)
	}
	if b, _ := os.ReadFile(f); string(b) != "new" {
		t.Fatal("not written", string(b))
	}
	// הקובץ קיים אבל אי אפשר לקרוא אותו (כאן: תיקייה במקום קובץ) – לא כותבים
	os.Remove(f)
	if c := post(hex.EncodeToString(sum[:])); c != 409 {
		t.Fatal("deleted file recreated", c)
	}
	os.Mkdir(f, 0700)
	if c := post(hex.EncodeToString(sum[:])); c != 409 {
		t.Fatal("unreadable file was replaced", c)
	}
	// שמירה ראשונה: העורך מצפה לקובץ ריק, והקובץ עוד לא קיים
	os.Remove(f)
	if c := post(emptyHash); c != 200 {
		t.Fatal("new file not created", c)
	}
	if b, _ := os.ReadFile(f); string(b) != "new" {
		t.Fatal("new file content", string(b))
	}
	// קובץ שנוצר שם בינתיים לא נדרס
	os.WriteFile(f, []byte("other"), 0600)
	if c := post(emptyHash); c != 409 {
		t.Fatal("existing file was overwritten", c)
	}
	if err := createDocument(f, []byte("new")); err != errChanged {
		t.Fatal("create over a file", err)
	}
	if b, _ := os.ReadFile(f); string(b) != "other" {
		t.Fatal("existing content changed", string(b))
	}
	if l, _ := os.ReadDir(filepath.Dir(f)); len(l) != 1 {
		t.Fatal("leftovers", l)
	}
	// שתי שמירות במקביל עם אותה חתימה – רק אחת מצליחה, השנייה רואה שהקובץ השתנה
	os.Remove(f)
	os.WriteFile(f, []byte("old"), 0600)
	codes := make(chan int, 2)
	for i := 0; i < 2; i++ {
		go func() { codes <- post(hex.EncodeToString(sum[:])) }()
	}
	a, b := <-codes, <-codes
	if a+b != 200+409 {
		t.Fatal("concurrent saves", a, b)
	}
}

func TestKVDeleteFailureAndRetry(t *testing.T) {
	s := &server{kv: t.TempDir()}
	const key = "ls/LastEdited"
	path, err := s.kvPath(key)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.Mkdir(path, 0700); err != nil {
		t.Fatal(err)
	}
	blocker := filepath.Join(path, "blocker")
	if err := os.WriteFile(blocker, []byte("keep"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := s.kvDel(key); err == nil {
		t.Fatal("delete of nonempty directory reported success")
	}
	if err := os.Remove(blocker); err != nil {
		t.Fatal(err)
	}
	if err := s.kvDel(key); err != nil {
		t.Fatal(err)
	}
	if err := s.kvDel(key); err != nil {
		t.Fatal("delete must be idempotent", err)
	}
}

// שינוי שם באותה תיקייה: לא דורס קובץ קיים, לא יוצא מהתיקייה, והנתיב החדש מותר לכתיבה
func TestRenameFile(t *testing.T) {
	s := newServer(t.TempDir(), t.TempDir())
	s.port = 47998
	dir := t.TempDir()
	f := filepath.Join(dir, "a.ktav")
	os.WriteFile(f, []byte("a"), 0600)
	os.WriteFile(filepath.Join(dir, "taken.ktav"), []byte("b"), 0600)
	s.allow(f)
	m := s.routes([]byte("<html></html>"))
	post := func(path, name string) (int, map[string]any) {
		body, _ := json.Marshal(map[string]string{"path": path, "name": name})
		r := httptest.NewRequest("POST", "http://127.0.0.1:47998/api/file/rename", bytes.NewReader(body))
		r.Host = "127.0.0.1:47998"
		r.Header.Set("X-Ktavya-Token", s.token)
		w := httptest.NewRecorder()
		m.ServeHTTP(w, r)
		var out map[string]any
		json.Unmarshal(w.Body.Bytes(), &out)
		return w.Code, out
	}
	if c, _ := post(f, "taken.ktav"); c != 409 {
		t.Fatal("existing file overwritten", c)
	}
	if c, _ := post(f, `..\b.ktav`); c != 400 {
		t.Fatal("left the folder", c)
	}
	c, out := post(f, "חדש.ktav")
	np := filepath.Join(dir, "חדש.ktav")
	if c != 200 || out["path"] != np {
		t.Fatal("rename failed", c, out)
	}
	if _, err := os.Stat(f); err == nil {
		t.Fatal("old file still there")
	}
	if _, ok := s.isAllowed(np); !ok {
		t.Fatal("new path not allowed")
	}
}

func TestChangedAfterSync(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "a.ktav")
	sum := sha256.Sum256([]byte("old"))
	if err := os.WriteFile(path, []byte("old"), 0600); err != nil {
		t.Fatal(err)
	}
	err := atomicWriteChecked(path, []byte("new"), func() error {
		if err := os.WriteFile(path, []byte("external"), 0600); err != nil {
			t.Fatal(err)
		}
		return verifyExpected(path, hex.EncodeToString(sum[:]))
	})
	if err != errChanged {
		t.Fatalf("change missed: %v", err)
	}
	data, _ := os.ReadFile(path)
	files, _ := os.ReadDir(dir)
	if string(data) != "external" || len(files) != 1 {
		t.Fatal("conflict changed the target or left a temporary file")
	}
}
