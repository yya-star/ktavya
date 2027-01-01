package main

import (
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func testHost(t *testing.T) *host {
	t.Helper()
	d := t.TempDir()
	h := &host{server: newServer(d, d)}
	h.port = 47999
	h.closing = func() {}
	return h
}
func call(h *host, path, body, token string) *httptest.ResponseRecorder {
	r := httptest.NewRequest("POST", "http://127.0.0.1:47999"+path, strings.NewReader(body))
	r.Header.Set("X-Ktavya-Token", token)
	w := httptest.NewRecorder()
	h.assets().ServeHTTP(w, r)
	return w
}
func TestCloseTickets(t *testing.T) {
	h := testHost(t)
	done := make(chan bool, 1)
	h.closing = func() { done <- true }
	h.kvPut("ls/ktav-studio-running", "yes")
	id, repeat := h.requestClose()
	if id == "" || repeat {
		t.Fatal("ticket")
	}
	if i, r := h.requestClose(); !r || i != id {
		t.Fatal("repeat")
	}
	if call(h, "/_shell/close", `{"id":"`+id+`","approve":true}`, "").Code != 401 {
		t.Fatal("unauthenticated")
	}
	if call(h, "/_shell/close", `{"id":"`+id+`","approve":false}`, h.token).Code != 200 {
		t.Fatal("cancel")
	}
	next, _ := h.requestClose()
	if h.resolve(id, true) {
		t.Fatal("stale approval")
	}
	if _, ok := h.kvGet("ls/ktav-studio-running"); !ok {
		t.Fatal("premature clean")
	}
	if call(h, "/_shell/close", `{"id":"`+next+`","approve":true}`, h.token).Code != 200 {
		t.Fatal("approval")
	}
	select {
	case <-done:
	case <-time.After(time.Second):
		t.Fatal("close not called")
	}
	if _, ok := h.kvGet("ls/ktav-studio-running"); ok {
		t.Fatal("running")
	}
}
func TestPickerAuthority(t *testing.T) {
	h := testHost(t)
	p := filepath.Join(t.TempDir(), "בדיקה.ktav")
	h.picker = func(kind, name string) (string, error) { return p, nil }
	if call(h, "/_shell/pick", `{"kind":".exe"}`, h.token).Code != 400 {
		t.Fatal("format")
	}
	r := call(h, "/_shell/pick", `{"kind":".ktav","path":"/forged"}`, h.token)
	if r.Code != 200 || !strings.Contains(r.Body.String(), `"fresh":true`) {
		t.Fatal(r.Body)
	}
	if _, err := os.Stat(p); !os.IsNotExist(err) {
		t.Fatal("premature write")
	}
	if _, ok := h.isAllowed(p); !ok {
		t.Fatal("not authorized")
	}
	if _, ok := h.isAllowed("/forged"); ok {
		t.Fatal("forged")
	}
	leaflet := filepath.Join(t.TempDir(), "דף")
	h.picker = func(string, string) (string, error) { return leaflet, nil }
	if !strings.Contains(call(h, "/_shell/pick", `{"kind":".alon","name":"דף.alon"}`, h.token).Body.String(), `דף.alon`) {
		t.Fatal("leaflet")
	}
	if !documentPath("דף.ALON") {
		t.Fatal("leaflet path")
	}
	// קובץ Word ישן נפתח גם מחלון הבחירה, וסוג שהעורך לא מכיר נדחה
	for name, code := range map[string]int{"ישן.DOC": 200, "תבנית.dotx": 200, "מכתב.rtf": 200, "תוכנה.exe": 400} {
		other := filepath.Join(t.TempDir(), name)
		if err := os.WriteFile(other, []byte("x"), 0600); err != nil {
			t.Fatal(err)
		}
		h.picker = func(string, string) (string, error) { return other, nil }
		if got := call(h, "/_shell/pick", `{"kind":"open"}`, h.token).Code; got != code {
			t.Fatal(name, got)
		}
	}
	// "שמירה בסוג אחר"
	for _, kind := range saveKinds {
		exported := filepath.Join(t.TempDir(), "יצוא"+kind)
		h.picker = func(string, string) (string, error) { return exported, nil }
		if r := call(h, "/_shell/pick", `{"kind":"`+kind+`","name":"יצוא`+kind+`"}`, h.token); r.Code != 200 {
			t.Fatal(kind, r.Code)
		}
	}
	h.picker = func(string, string) (string, error) { return "", nil }
	if !strings.Contains(call(h, "/_shell/pick", `{"kind":"open"}`, h.token).Body.String(), "cancelled") {
		t.Fatal("cancel")
	}
}
func TestSecondLaunch(t *testing.T) {
	h := testHost(t)
	dir := t.TempDir()
	for _, n := range []string{"דף א.ktav", "דף ב.docx", "דף ג.alon"} {
		p, word := fileArg([]string{n}, dir)
		if word || p != filepath.Join(dir, n) {
			t.Fatal("relative path")
		}
		if err := os.WriteFile(p, []byte(n), 0600); err != nil {
			t.Fatal(err)
		}
		id := h.addPending(p, false)
		if id == "" {
			t.Fatal("pending")
		}
		r := call(h, "/api/pending", `{"id":"`+id+`"}`, h.token)
		var item pendingOpen
		if json.Unmarshal(r.Body.Bytes(), &item) != nil || item.Path != p {
			t.Fatal("delivery")
		}
		if call(h, "/api/pending", `{"id":"`+id+`"}`, h.token).Code == 200 {
			t.Fatal("twice")
		}
	}
}
func TestRestrictedTransport(t *testing.T) {
	h := testHost(t)
	m := h.assets()
	for _, path := range []string{"/", "/fonts.js", "/_shell/bridge.js"} {
		req := httptest.NewRequest("GET", "http://127.0.0.1:47999"+path, nil)
		w := httptest.NewRecorder()
		m.ServeHTTP(w, req)
		if w.Code != 200 {
			t.Fatal(path)
		}
		w = httptest.NewRecorder()
		transport(m).ServeHTTP(w, req)
		if w.Code != 404 {
			t.Fatal("exposed", path)
		}
	}
}

func TestDesktopOrigin(t *testing.T) {
	h := testHost(t)
	const base = "http://127.0.0.1:47999"
	for _, c := range []struct {
		src             string
		intercept, drop bool
	}{
		{h.appURL("open=some-id"), true, true}, {base + "/", true, true},
		{base + "/api/ping", true, false}, {base + "/api/events?x", false, false},
		{base + "/fonts.js", true, false}, {base + "/print/a", true, false},
		{"http://127.0.0.1:48000/", false, false}, {"https://127.0.0.1:47999/", false, false},
		{"http://127.0.0.1:47999@example.com/", false, false}, {"http://example.com@127.0.0.1:47999/", false, false},
		{"http://wails.localhost/", false, false}, {"file:///document", false, false},
	} {
		u, err := url.Parse(c.src)
		if err != nil || h.route(u) != c.intercept || h.trustedDrop(c.src) != c.drop {
			t.Errorf("unexpected policy for %s", c.src)
		}
	}
	if h.trustedDrop("%") || h.route(nil) {
		t.Fatal("invalid URL accepted")
	}
}

func TestCloseUnderContention(t *testing.T) {
	h := testHost(t)
	id, _ := h.requestClose()
	var accepted atomic.Int32
	var wg sync.WaitGroup
	for i := 0; i < 32; i++ {
		wg.Go(func() {
			if h.resolve(id, true) {
				accepted.Add(1)
			}
		})
	}
	wg.Wait()
	if accepted.Load() != 1 || !h.closePending() {
		t.Fatal("expected exactly one approval")
	}
	if id, _ := h.requestClose(); id != "" {
		t.Fatal("reopened after approval")
	}
}

func TestBackupFolderPicker(t *testing.T) {
	h := testHost(t)
	dir := t.TempDir()
	h.picker = func(string, string) (string, error) { return dir, nil }
	// נתיב שהדף שולח לא נכנס לשום מקום
	r := call(h, "/_shell/pick", `{"kind":"folder","name":"/forged","dir":"/forged"}`, h.token)
	if r.Code != 200 || strings.Contains(r.Body.String(), "forged") {
		t.Fatal(r.Code, r.Body)
	}
	if body := call(h, "/api/backup/state", `{}`, h.token).Body.String(); !strings.Contains(body, `"state":"ok"`) {
		t.Fatal(body)
	}
	shown := ""
	h.reveal = func(dir string) { shown = dir }
	if call(h, "/_shell/folder", `{"dir":"/forged"}`, h.token).Code != 200 || !strings.HasPrefix(shown, dir) {
		t.Fatal("show", shown)
	}
	if call(h, "/_shell/pick", `{"kind":"folder-view"}`, h.token).Code != 200 {
		t.Fatal("view")
	}
	h.picker = func(string, string) (string, error) { return "", nil }
	if !strings.Contains(call(h, "/_shell/pick", `{"kind":"folder"}`, h.token).Body.String(), "cancelled") {
		t.Fatal("cancel")
	}
	if body := call(h, "/api/backup/state", `{}`, h.token).Body.String(); !strings.Contains(body, `"state":"ok"`) {
		t.Fatal("cancelling keeps the folder", body)
	}
}

func TestOnePickerAtATime(t *testing.T) {
	h := testHost(t)
	entered, release := make(chan struct{}), make(chan struct{})
	h.picker = func(string, string) (string, error) { close(entered); <-release; return "", nil }
	done := make(chan int, 1)
	pick := func() int { return call(h, "/_shell/pick", `{"kind":"open"}`, h.token).Code }
	go func() { done <- pick() }()
	<-entered
	code := pick()
	close(release)
	if code != 409 || <-done != 200 {
		t.Fatal("picker overlap or cancellation")
	}
}

func TestOpenAfterCancelledClose(t *testing.T) {
	h := testHost(t)
	ch := make(chan []byte, 4)
	h.subs[ch] = true
	p := filepath.Join(t.TempDir(), "דוגמה.ktav")
	if err := os.WriteFile(p, []byte("test"), 0600); err != nil {
		t.Fatal(err)
	}
	ticket, _ := h.requestClose()
	if h.deliver(h.addPending(p, false), false, time.Millisecond) || len(ch) != 0 {
		t.Fatal("delivered during close")
	}
	if !h.resolve(ticket, false) {
		t.Fatal("cancel")
	}
	id := h.addPending(p, false)
	done := make(chan bool, 1)
	go func() { done <- h.deliver(id, false, time.Second) }()
	select {
	case <-ch:
		if call(h, "/api/pending", `{"id":"`+id+`"}`, h.token).Code != 200 {
			t.Fatal("not consumed")
		}
	case <-time.After(time.Second):
		t.Fatal("event missing")
	}
	if !<-done || len(ch) != 0 {
		t.Fatal("duplicate event or missing acknowledgement")
	}
}

func TestWindowActions(t *testing.T) {
	h := testHost(t)
	var got []string
	h.window = func(a string) bool {
		got = append(got, a)
		return a == "max"
	}
	if call(h, "/_shell/window", `{"action":"close"}`, "").Code != 401 || len(got) != 0 {
		t.Fatal("window action without a token")
	}
	if call(h, "/_shell/window", `{"action":"run"}`, h.token).Code != 400 || len(got) != 0 {
		t.Fatal("unknown window action")
	}
	if !strings.Contains(call(h, "/_shell/window", `{"action":"max"}`, h.token).Body.String(), `"maximised":true`) {
		t.Fatal("window state")
	}
	if h.nativeFrame() {
		t.Fatal("the editor draws the title row by default")
	}
	for _, on := range []bool{false, true} {
		if call(h, "/_shell/window", fmt.Sprintf(`{"action":"frame","on":%t}`, on), h.token).Code != 200 || h.nativeFrame() == on {
			t.Fatal("frame choice", on)
		}
	}
}

func TestNormalSize(t *testing.T) {
	for _, c := range [][4]int{{1280, 693, 998, 568}, {2560, 1400, 1280, 850}, {700, 480, 640, 440}, {0, 0, 1280, 850}} {
		if w, h := normalSize(c[0], c[1]); w != c[2] || h != c[3] {
			t.Errorf("screen %dx%d: window %dx%d", c[0], c[1], w, h)
		}
	}
}

func TestProfileSuffix(t *testing.T) {
	if profileSuffix("0.3.79") != "" || profileSuffix("0.3.80") != "" {
		t.Fatal("production path changed")
	}
	if profileSuffix("0.3.80-rc.1") != "-Review-0.3.80-rc.1" {
		t.Fatal("review builds need a separate profile")
	}
}
