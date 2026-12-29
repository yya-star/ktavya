package main

// תוספים שמותקנים מחוץ לרושם (במתקין משלהם), בתיקייה home\plugins\<מזהה>.
// הדף מקבל את קבצי התוסף (/api/plugins/list) ומחליט אם להפעיל אותו (אישור המשתמש וההרשאות – בעורך).
// לתוסף כזה יכול להיות חלק מקומי (helper): תוכנה שרצה מוסתרת ומקבלת בקשות JSON בשורות דרך stdin/stdout.
// תהליך אחד לכל תוסף, נפתח בבקשה הראשונה, נסגר אחרי זמן בלי שימוש ובסגירת רושם.

import (
	"bufio"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
)

const (
	pluginMaxBytes = 8 << 20
	helperTimeout  = 60 * time.Second
	helperIdle     = 10 * time.Minute
	helperMaxLine  = 64 << 20
)

var (
	pluginIDRe   = regexp.MustCompile(`^[a-z][a-z0-9-]{1,39}$`)
	pluginTextRe = regexp.MustCompile(`(?i)\.(html?|js|mjs|css|json|txt|md|svg)$`)
	pluginMime   = map[string]string{".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp"}
)

type pluginHost struct {
	mu      sync.Mutex
	helpers map[string]*helperProc
}

type helperProc struct {
	cmd     *exec.Cmd
	in      io.WriteCloser
	mu      sync.Mutex // כתיבה ל־stdin
	wait    map[int64]chan helperReply
	waitMu  sync.Mutex
	next    int64
	last    time.Time
	done    chan struct{}
	stopped bool
}

type helperReply struct {
	ID     int64           `json:"id"`
	Result json.RawMessage `json:"result"`
	Error  string          `json:"error"`
}

func (s *server) pluginsDir() string { return filepath.Join(s.home, "plugins") }

// readPluginFolder: קבצי הטקסט והתמונות של תוסף (בלי קובצי הפעלה), כמו בקובץ ‎.ktplugin
func readPluginFolder(dir string) (map[string]string, error) {
	files := map[string]string{}
	total := 0
	err := filepath.WalkDir(dir, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() || d.Type()&fs.ModeSymlink != 0 {
			return nil
		}
		rel, _ := filepath.Rel(dir, p)
		rel = filepath.ToSlash(rel)
		ext := strings.ToLower(filepath.Ext(p))
		mime, image := pluginMime[ext]
		if !pluginTextRe.MatchString(p) && !image {
			return nil
		}
		b, err := os.ReadFile(p)
		if err != nil {
			return err
		}
		if total += len(b); total > pluginMaxBytes {
			return errors.New("plugin too large")
		}
		if image {
			files[rel] = "data:" + mime + ";base64," + base64.StdEncoding.EncodeToString(b)
		} else {
			files[rel] = string(b)
		}
		return nil
	})
	if _, ok := files["plugin.json"]; err == nil && !ok {
		err = errors.New("no plugin.json")
	}
	return files, err
}

// helperPath: הנתיב לחלק המקומי לפי plugin.json, רק קובץ ‎.exe בתוך תיקיית התוסף
func (s *server) helperPath(id string) (string, error) {
	if !pluginIDRe.MatchString(id) {
		return "", errors.New("bad plugin id")
	}
	dir := filepath.Join(s.pluginsDir(), id)
	var m struct {
		ID     string `json:"id"`
		Helper string `json:"helper"`
	}
	b, err := os.ReadFile(filepath.Join(dir, "plugin.json"))
	if err != nil || json.Unmarshal(b, &m) != nil || m.ID != id {
		return "", errors.New("plugin not found")
	}
	rel := filepath.Clean(filepath.FromSlash(m.Helper))
	if m.Helper == "" || filepath.IsAbs(rel) || strings.HasPrefix(rel, "..") || !strings.EqualFold(filepath.Ext(rel), ".exe") {
		return "", errors.New("plugin has no helper")
	}
	p := filepath.Join(dir, rel)
	if fi, err := os.Lstat(p); err != nil || !fi.Mode().IsRegular() {
		return "", errors.New("helper missing")
	}
	return p, nil
}

func (s *server) startHelper(id string) (*helperProc, error) {
	path, err := s.helperPath(id)
	if err != nil {
		return nil, err
	}
	cmd := exec.Command(path)
	cmd.Dir = filepath.Dir(path)
	cmd.Env = append(os.Environ(), "KTAVYA_PLUGIN="+id, "KTAVYA_DATA="+filepath.Join(s.data, "plugins", id))
	hideConsole(cmd)
	in, err := cmd.StdinPipe()
	if err != nil {
		return nil, err
	}
	out, err := cmd.StdoutPipe()
	if err != nil {
		return nil, err
	}
	os.MkdirAll(filepath.Join(s.data, "plugins", id), 0o700)
	if err := cmd.Start(); err != nil {
		return nil, err
	}
	h := &helperProc{cmd: cmd, in: in, wait: map[int64]chan helperReply{}, last: time.Now(), done: make(chan struct{})}
	go func() {
		sc := bufio.NewScanner(out)
		sc.Buffer(make([]byte, 64<<10), helperMaxLine)
		for sc.Scan() {
			var r helperReply
			if json.Unmarshal(sc.Bytes(), &r) != nil {
				continue
			}
			h.waitMu.Lock()
			ch := h.wait[r.ID]
			delete(h.wait, r.ID)
			h.waitMu.Unlock()
			if ch != nil {
				ch <- r
			}
		}
		cmd.Wait()
		h.waitMu.Lock()
		h.stopped = true
		for k, ch := range h.wait {
			ch <- helperReply{ID: k, Error: "החלק המקומי של התוסף נסגר"}
			delete(h.wait, k)
		}
		h.waitMu.Unlock()
		close(h.done)
	}()
	return h, nil
}

func (h *helperProc) call(method string, params json.RawMessage) helperReply {
	h.waitMu.Lock()
	if h.stopped {
		h.waitMu.Unlock()
		return helperReply{Error: "החלק המקומי של התוסף נסגר"}
	}
	h.next++
	id := h.next
	ch := make(chan helperReply, 1)
	h.wait[id] = ch
	h.last = time.Now()
	h.waitMu.Unlock()
	if len(params) == 0 {
		params = json.RawMessage("null")
	}
	line, _ := json.Marshal(map[string]any{"id": id, "method": method, "params": params})
	h.mu.Lock()
	_, err := h.in.Write(append(line, '\n'))
	h.mu.Unlock()
	if err != nil {
		return helperReply{Error: "לא ניתן לפנות לחלק המקומי של התוסף"}
	}
	select {
	case r := <-ch:
		return r
	case <-time.After(helperTimeout):
		h.waitMu.Lock()
		delete(h.wait, id)
		h.waitMu.Unlock()
		return helperReply{Error: "החלק המקומי של התוסף לא ענה בזמן"}
	}
}

func (h *helperProc) stop() {
	h.in.Close() // סוף הקלט – תוכנה מסודרת יוצאת לבד
	select {
	case <-h.done:
	case <-time.After(2 * time.Second):
		if h.cmd.Process != nil {
			h.cmd.Process.Kill()
		}
	}
}

func (s *server) helper(id string) (*helperProc, error) {
	p := s.plugins
	p.mu.Lock()
	defer p.mu.Unlock()
	if h := p.helpers[id]; h != nil {
		select {
		case <-h.done:
		default:
			return h, nil
		}
	}
	h, err := s.startHelper(id)
	if err != nil {
		return nil, err
	}
	p.helpers[id] = h
	return h, nil
}

// stopIdleHelpers: סגירת תהליכים שלא השתמשו בהם זמן מה; all – כולם (ביציאה)
func (s *server) stopIdleHelpers(all bool) {
	p := s.plugins
	p.mu.Lock()
	var stop []*helperProc
	for id, h := range p.helpers {
		h.waitMu.Lock()
		idle := len(h.wait) == 0 && time.Since(h.last) > helperIdle
		h.waitMu.Unlock()
		if all || idle {
			stop = append(stop, h)
			delete(p.helpers, id)
		}
	}
	p.mu.Unlock()
	for _, h := range stop {
		h.stop()
	}
}

func (s *server) pluginRoutes(m *http.ServeMux) {
	s.plugins = &pluginHost{helpers: map[string]*helperProc{}}
	go func() {
		t := time.NewTicker(time.Minute)
		defer t.Stop()
		for {
			select {
			case <-t.C:
				s.stopIdleHelpers(false)
			case <-s.quit:
				s.stopIdleHelpers(true)
				return
			}
		}
	}()
	m.HandleFunc("/api/plugins/list", s.guard(func(w http.ResponseWriter, r *http.Request) {
		type item struct {
			ID     string            `json:"id"`
			Files  map[string]string `json:"files,omitempty"`
			Helper bool              `json:"helper"`
			Error  string            `json:"error,omitempty"`
		}
		list := []item{}
		entries, _ := os.ReadDir(s.pluginsDir())
		for _, e := range entries {
			if !e.IsDir() || !pluginIDRe.MatchString(e.Name()) {
				continue
			}
			files, err := readPluginFolder(filepath.Join(s.pluginsDir(), e.Name()))
			it := item{ID: e.Name(), Files: files}
			if err != nil {
				it.Files, it.Error = nil, err.Error()
			}
			_, herr := s.helperPath(e.Name())
			it.Helper = herr == nil
			list = append(list, it)
		}
		writeJSON(w, map[string]any{"plugins": list})
	}))
	m.HandleFunc("/api/plugins/call", s.guard(func(w http.ResponseWriter, r *http.Request) {
		var q struct {
			Plugin string          `json:"plugin"`
			Method string          `json:"method"`
			Params json.RawMessage `json:"params"`
		}
		if readJSON(r, &q) != nil || q.Method == "" || len(q.Method) > 100 {
			fail(w, 400, "bad")
			return
		}
		h, err := s.helper(q.Plugin)
		if err != nil {
			writeJSON(w, map[string]any{"error": "לא ניתן להפעיל את החלק המקומי של התוסף: " + err.Error()})
			return
		}
		rep := h.call(q.Method, q.Params)
		if rep.Error != "" {
			writeJSON(w, map[string]any{"error": rep.Error})
			return
		}
		if len(rep.Result) == 0 {
			rep.Result = json.RawMessage("null")
		}
		writeJSON(w, map[string]any{"result": rep.Result})
	}))
}
