package main

import (
	"bytes"
	_ "embed"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"
)

const appVersion = "0.4.0"

// A review build must never open the installed application's drafts or
// hand a second launch to its running window.
func profileSuffix(version string) string {
	if strings.Contains(version, "-rc.") {
		return "-Review-" + version
	}
	return ""
}

//go:embed KtavYad.html
var app []byte

//go:embed bridge.js
var bridge []byte

var logPath string

func launchLog(msg string) {
	if logPath == "" {
		return
	}
	f, err := os.OpenFile(logPath, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0600)
	if err == nil {
		fmt.Fprintln(f, time.Now().Format(time.RFC3339), msg)
		f.Close()
	}
}

type host struct {
	*server
	picker    func(string, string) (string, error)
	closing   func()
	window    func(string) bool
	reveal    func(string)
	ownFrame  bool
	muPicker  sync.Mutex
	muClose   sync.Mutex
	ticket    string
	requested time.Time
	approved  bool
}

func (h *host) requestClose() (ticket string, repeat bool) {
	h.muClose.Lock()
	defer h.muClose.Unlock()
	if h.approved {
		return "", false
	}
	if h.ticket != "" {
		return h.ticket, true
	}
	h.ticket = randHex(16)
	h.requested = time.Now()
	return h.ticket, false
}
func (h *host) resolve(id string, ok bool) bool {
	h.muClose.Lock()
	defer h.muClose.Unlock()
	if !eq(h.ticket, id) || h.approved {
		return false
	}
	h.ticket = ""
	h.approved = ok
	return true
}

// Only the desktop origin is intercepted. WebView2 needs a real, unbuffered
// connection for the event stream. Never forward a remote origin to our APIs.
func (h *host) desktopURL(u *url.URL) bool {
	return u != nil && u.Scheme == "http" && u.User == nil && u.Host == "127.0.0.1:"+strconv.Itoa(h.port)
}
func (h *host) route(u *url.URL) bool {
	return h.desktopURL(u) && u.Path != "/api/events"
}
func (h *host) trustedDrop(source string) bool {
	u, err := url.Parse(source)
	return err == nil && h.desktopURL(u) && u.Path == "/"
}
func (h *host) closePending() bool {
	h.muClose.Lock()
	defer h.muClose.Unlock()
	return h.approved || h.ticket != ""
}

// The kinds that the editor reads or explains: OPENABLE in src/io/fileops/foreign.js (compared in tests/chrome/openkinds.js).
var openKinds = []string{".ktav", ".alon", ".json", ".docx", ".dotx", ".doc", ".dot", ".rtf", ".txt", ".md", ".html", ".htm", ".odt"}

// The kinds that the editor saves through the dialog: Save, and "שמירה בסוג אחר" (src/io/fileops/export.js), and a large library backup (src/io/archive.js).
var saveKinds = []string{".ktav", ".alon", ".docx", ".pdf", ".rtf", ".txt", ".html", ".md", ".kybackup"}

func documentPath(path string) bool {
	return slices.Contains(openKinds, strings.ToLower(filepath.Ext(path)))
}
func openFilter() string { return "*" + strings.Join(openKinds, ";*") }
func fileArg(args []string, cwd string) (string, bool) {
	word := false
	for _, a := range args {
		if a == "--word" {
			word = true
			continue
		}
		if strings.HasPrefix(a, "--") || a == "" {
			continue
		}
		if !filepath.IsAbs(a) {
			a = filepath.Join(cwd, a)
		}
		return filepath.Clean(a), word
	}
	return "", word
}
func (h *host) assets() http.Handler {
	frame := "native"
	if h.ownFrame {
		frame = "own"
	}
	html := bytes.Replace(app, []byte("</body>"), []byte(`<script type="module" src="/_shell/bridge.js" data-frame="`+frame+`"></script></body>`), 1)
	m := h.routes(html)
	m.HandleFunc("/_shell/bridge.js", func(w http.ResponseWriter, r *http.Request) {
		if !h.hostOK(r) {
			fail(w, 403, "host")
			return
		}
		w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		w.Write(bridge)
	})
	m.HandleFunc("/_shell/pick", h.guard(h.pick))
	// פתיחת התיקייה של העותקים בסייר הקבצים. הנתיב נלקח מההגדרה, ולא מהדף
	m.HandleFunc("/_shell/folder", h.guard(func(w http.ResponseWriter, _ *http.Request) {
		dir := h.backupFolder()
		if dir == "" || h.reveal == nil {
			fail(w, 409, "missing")
			return
		}
		h.reveal(dir)
		writeJSON(w, map[string]bool{"ok": true})
	}))
	m.HandleFunc("/_shell/window", h.guard(h.windowAction))
	m.HandleFunc("/_shell/menu", h.guard(func(w http.ResponseWriter, r *http.Request) {
		id, _ := h.requestClose()
		writeJSON(w, map[string]string{"id": id})
	}))
	m.HandleFunc("/_shell/close", h.guard(func(w http.ResponseWriter, r *http.Request) {
		var q struct {
			ID      string
			Approve bool
		}
		if readJSON(r, &q) != nil || !h.resolve(q.ID, q.Approve) {
			fail(w, 409, "stale close")
			return
		}
		if q.Approve {
			h.kvDel("ls/ktav-studio-running")
		}
		writeJSON(w, map[string]bool{"ok": true})
		if q.Approve {
			// No timer is required for persistence. The approval follows the
			// editor's final flush. Dispatch outside the WebView request stack.
			go h.closing()
		}
	}))
	return m
}

// The window opens maximised. This is the size it returns to: always clearly
// smaller than the screen, also when Windows enlarges the display.
func normalSize(screenW, screenH int) (int, int) {
	w, h := 1280, 850
	if screenW > 0 && screenH > 0 {
		w, h = min(w, screenW*78/100), min(h, screenH*82/100)
	}
	return max(w, 640), max(h, 440)
}

// The editor draws the title row. A file marks the choice of the ordinary
// Windows caption, because the frame is fixed before the page is loaded.
func (h *host) frameFile() string { return filepath.Join(h.data, "native-frame") }
func (h *host) nativeFrame() bool {
	_, err := os.Stat(h.frameFile())
	return err == nil
}
func (h *host) windowAction(w http.ResponseWriter, r *http.Request) {
	var q struct {
		Action string
		On     bool
	}
	if readJSON(r, &q) != nil {
		fail(w, 400, "invalid window action")
		return
	}
	switch q.Action {
	case "min", "max", "close", "state":
		if h.window == nil {
			fail(w, 409, "no window")
			return
		}
		writeJSON(w, map[string]bool{"maximised": h.window(q.Action)})
	case "frame":
		var err error
		if q.On {
			err = os.Remove(h.frameFile())
			if os.IsNotExist(err) {
				err = nil
			}
		} else {
			err = os.WriteFile(h.frameFile(), nil, 0600)
		}
		if err != nil {
			fail(w, 500, "frame")
			return
		}
		writeJSON(w, map[string]bool{"ok": true})
	default:
		fail(w, 400, "invalid window action")
	}
}

// Only streaming and printing require real HTTP. All desktop APIs go through the Wails handler.
func transport(assets http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/events" || strings.HasPrefix(r.URL.Path, "/print/") {
			assets.ServeHTTP(w, r)
			return
		}
		http.NotFound(w, r)
	})
}
func (h *host) pick(w http.ResponseWriter, r *http.Request) {
	if !h.muPicker.TryLock() {
		fail(w, http.StatusConflict, "חלון בחירת קובץ כבר פתוח")
		return
	}
	defer h.muPicker.Unlock()
	var q struct {
		Kind string
		Name string
	}
	if readJSON(r, &q) != nil || h.picker == nil {
		fail(w, 400, "invalid picker")
		return
	}
	switch q.Kind {
	case "folder":
		h.pickFolder(w, q.Kind, h.chooseBackup)
		return
	case "folder-view":
		h.pickFolder(w, q.Kind, h.viewBackup)
		return
	case "open":
		q.Name = ""
	default:
		if !slices.Contains(saveKinds, q.Kind) {
			fail(w, 400, "invalid format")
			return
		}
		q.Name = filepath.Base(q.Name)
		if strings.ContainsAny(q.Name, ":/\\\x00") || !strings.EqualFold(filepath.Ext(q.Name), q.Kind) {
			q.Name = "רושם" + q.Kind
		}
	}
	p, err := h.picker(q.Kind, q.Name)
	if err != nil {
		fail(w, 500, "dialog failed")
		return
	}
	if p == "" {
		writeJSON(w, map[string]bool{"cancelled": true})
		return
	}
	if q.Kind != "open" && filepath.Ext(p) == "" {
		p += q.Kind
	}
	if !filepath.IsAbs(p) || (q.Kind == "open" && !documentPath(p)) || (q.Kind != "open" && !strings.EqualFold(filepath.Ext(p), q.Kind)) {
		fail(w, 400, "סיומת הקובץ אינה מתאימה לסוג שנבחר")
		return
	}
	st, err := os.Stat(p)
	fresh := os.IsNotExist(err) && q.Kind != "open"
	if !fresh && (err != nil || !st.Mode().IsRegular()) {
		fail(w, 400, "לא ניתן לגשת לקובץ")
		return
	}
	h.allow(p)
	writeJSON(w, map[string]any{"path": p, "name": filepath.Base(p), "fresh": fresh})
}

// התיקייה של העותק הנוסף (backup.go). הנתיב נקבע כאן ולא מגיע מהדף, והדף מקבל אותו רק כדי להציג
func (h *host) pickFolder(w http.ResponseWriter, kind string, use func(string) error) {
	dir, err := h.picker(kind, "")
	if err != nil {
		fail(w, 500, "dialog failed")
		return
	}
	if dir == "" {
		writeJSON(w, map[string]bool{"cancelled": true})
		return
	}
	if err := use(dir); err != nil {
		failBackup(w, err)
		return
	}
	writeJSON(w, map[string]string{"dir": dir})
}

// Queue while the editor is starting. A consumed ID cannot open the same file twice.
func (h *host) deliver(id string, word bool, limit time.Duration) bool {
	deadline := time.Now().Add(limit)
	for time.Now().Before(deadline) {
		if !h.closePending() && h.broadcast(map[string]any{"type": "open", "id": id, "word": word}) > 0 {
			for i := 0; i < 30; i++ {
				time.Sleep(100 * time.Millisecond)
				h.mu.Lock()
				_, present := h.pending[id]
				h.mu.Unlock()
				if !present {
					return true
				}
			}
		} else {
			time.Sleep(100 * time.Millisecond)
		}
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	_, pending := h.pending[id]
	delete(h.pending, id)
	return !pending
}
