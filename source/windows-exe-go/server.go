package main

// שרת מקומי קטן בתוך המפעיל. התוכנה נפתחת מ־http://127.0.0.1:<port>/ במקום מקובץ HTML מקומי, וכך:
//   - טיוטות, העדפות, גרסאות ורשימת החיבורים נשמרים בדיסק (‎%LOCALAPPDATA%\Ktavya\data) ולא בתוך הדפדפן;
//   - קובץ שנפתח בלחיצה כפולה נשמר ישר למקומו (כתיבה אטומית: קובץ זמני ואז החלפה);
//   - חלון אחד: הפעלה נוספת מעבירה את הקובץ לחלון הפתוח דרך השרת.
// אבטחה: האזנה רק על 127.0.0.1; סיסמה אקראית לכל הפעלה בכותרת X-Ktavya-Token בכל בקשת API;
// בדיקת Host ו־Origin (נגד DNS rebinding ו־CSRF); קריאה וכתיבה של קבצים רק בנתיבים שאושרו
// (שנפתחו מהמפעיל) – לא בכל נתיב שהדף שולח. אין כותרות CORS (חוץ מהעברת הנתונים הישנים, עם סיסמה חד־פעמית).
// חיים: הדף מחזיק חיבור פתוח (/api/events). כשאין חיבור 30 שניות – השרת נסגר.

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
)

const (
	portTries = 10
	maxBody   = 300 << 20
	ackWait   = 7 * time.Second
)

var (
	basePort    = envInt("KTAVYA_PORT", 47860) // לבדיקות: פורט אחר
	graceAfter  = time.Duration(envInt("KTAVYA_GRACE_MS", 30000)) * time.Millisecond
	firstClient = time.Duration(envInt("KTAVYA_FIRST_MS", 120000)) * time.Millisecond
)

func envInt(k string, def int) int {
	if v, err := strconv.Atoi(os.Getenv(k)); err == nil && v > 0 {
		return v
	}
	return def
}

type server struct {
	home, data, kv string
	port           int
	token          string // לדף (בכותרת X-Ktavya-Token)
	secret         string // להפעלה נוספת של המפעיל (בכותרת X-Ktavya-Secret)
	migrateTok     string // חד־פעמית, להעברת הנתונים מהגרסה הישנה
	fontsDir       string
	mu             sync.Mutex
	clients        int
	everClient     bool
	idle           *time.Timer
	subs           map[chan []byte]bool
	pending        map[string]pendingOpen
	acks           map[string]chan bool
	allowed        map[string]string // מפתח מנורמל → נתיב מקורי
	allowedAt      map[string]int64  // מתי אושר כל נתיב לאחרונה (UnixMilli) – לחיתוך לפי זמן
	kvmu           sync.Mutex
	quit           chan struct{}
	quitOnce       sync.Once   // שני טיימרים של armIdle לא יסגרו את הערוץ פעמיים
	marks          openMarks   // הקבצים שפתוחים כאן, כדי שרושם במחשב אחר יידע (inuse.go)
	plugins        *pluginHost // החלקים המקומיים של תוספים (plugins.go)
	notes          notebooks   // המחברות של המשתמש (notebooks.go)
	big            bigWrites   // קבצים גדולים שנכתבים עכשיו בחלקים (bigwrite.go)
	backupView     string      // תיקייה שנבחרה רק לשחזור ממנה, עד הסגירה (backup.go)
}

type pendingOpen struct {
	Path string `json:"path"`
	Name string `json:"name"`
	Word bool   `json:"word"`
	T    int64  `json:"t"`
}

func randHex(n int) string {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return hex.EncodeToString(b)
}

func newServer(home, fontsDir string) *server {
	s := &server{home: home, fontsDir: fontsDir, subs: map[chan []byte]bool{}, pending: map[string]pendingOpen{}, acks: map[string]chan bool{}, allowed: map[string]string{}, allowedAt: map[string]int64{}, quit: make(chan struct{})}
	s.data = filepath.Join(home, "data")
	s.kv = filepath.Join(s.data, "kv")
	os.MkdirAll(s.kv, 0700)
	s.token, s.secret = randHex(24), randHex(24)
	s.loadAllowed()
	return s
}

// ---------- נתיבים מאושרים ----------
func normPath(p string) string {
	p = filepath.Clean(p)
	if runtime.GOOS == "windows" {
		p = strings.ToLower(p)
	}
	return p
}

const cspHeader = "default-src 'self'; script-src 'self' 'unsafe-inline' data: blob:; style-src 'self' 'unsafe-inline' data: blob:; " +
	"img-src * data: blob:; font-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self'; worker-src 'self' blob:; " +
	"frame-src 'self' blob: data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"

func (s *server) allowedFile() string { return filepath.Join(s.data, "allowed.json") }

// allowed.json שומר לכל נתיב מתי נפתח לאחרונה, ונשמרים 500 האחרונים בזמן
// (נחתך לפי זמן הפתיחה האחרונה ולא לפי סדר א־ב). גם קובץ בפורמט הישן – רשימת נתיבים בלבד – נקרא.
const maxAllowed = 500

type allowedItem struct {
	P string `json:"p"`
	T int64  `json:"t"`
}

func (s *server) loadAllowed() {
	b, err := os.ReadFile(s.allowedFile())
	if err != nil {
		return
	}
	var items []allowedItem
	if json.Unmarshal(b, &items) != nil {
		var old []string
		if json.Unmarshal(b, &old) != nil {
			return
		}
		for _, p := range old {
			items = append(items, allowedItem{P: p})
		}
	}
	for _, it := range items {
		if it.P == "" {
			continue
		}
		k := normPath(it.P)
		s.allowed[k] = it.P
		if it.T > s.allowedAt[k] {
			s.allowedAt[k] = it.T
		}
	}
}
func (s *server) allow(p string) {
	abs, err := filepath.Abs(p)
	if err != nil {
		return
	}
	s.mu.Lock()
	k := normPath(abs)
	s.allowed[k] = abs
	s.allowedAt[k] = time.Now().UnixMilli()
	items := make([]allowedItem, 0, len(s.allowed))
	for k, v := range s.allowed {
		items = append(items, allowedItem{P: v, T: s.allowedAt[k]})
	}
	sort.Slice(items, func(i, j int) bool {
		if items[i].T != items[j].T {
			return items[i].T > items[j].T
		}
		return items[i].P < items[j].P
	})
	if len(items) > maxAllowed {
		for _, it := range items[maxAllowed:] {
			k := normPath(it.P)
			delete(s.allowed, k)
			delete(s.allowedAt, k)
		}
		items = items[:maxAllowed]
	}
	s.mu.Unlock()
	b, _ := json.Marshal(items)
	atomicWrite(s.allowedFile(), b)
}
func (s *server) isAllowed(p string) (string, bool) {
	if p == "" || !filepath.IsAbs(p) {
		return "", false
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	v, ok := s.allowed[normPath(p)]
	return v, ok
}

// ---------- כתיבה אטומית ----------
var errChanged = errors.New("changed: הקובץ השתנה מאז שנקרא")

func verifyExpected(path, expected string) error {
	if expected == "" {
		return nil
	}
	cur, err := os.ReadFile(path)
	if err != nil {
		return errChanged
	}
	sum := sha256.Sum256(cur)
	if !strings.EqualFold(hex.EncodeToString(sum[:]), expected) {
		return errChanged
	}
	return nil
}

func atomicWrite(path string, data []byte) error {
	return atomicWriteChecked(path, data, nil)
}

func atomicWriteChecked(path string, data []byte, check func() error) error {
	return writeWithCheck(path, data, check, os.Rename)
}

// הטביעה של קובץ ריק: כך העורך מתאר קובץ שנבחר בחלון השמירה ועוד לא קיים (windows-wails/bridge.js)
var emptyHash = hex.EncodeToString(sha256.New().Sum(nil))

func missing(path string) bool {
	_, err := os.Lstat(path)
	return errors.Is(err, os.ErrNotExist)
}

func saveDocument(path string, data []byte, expected string) error {
	if expected == "" {
		return atomicWrite(path, data)
	}
	if strings.EqualFold(expected, emptyHash) && missing(path) {
		return createDocument(path, data)
	}
	return writeWithCheck(path, data, func() error { return verifyExpected(path, expected) }, func(tmp, dest string) error {
		return replaceDocument(tmp, dest, expected)
	})
}

// קובץ חדש: אין מה להחליף, וקובץ שנוצר באותו שם בינתיים לא נדרס
func createDocument(path string, data []byte) error {
	return writeWithCheck(path, data, func() error {
		if !missing(path) {
			return errChanged
		}
		return nil
	}, moveNew)
}

// An error after replacement must never retry the same write.
type recoveryError struct {
	backup string
	cause  error
}

func (e *recoveryError) Error() string {
	return fmt.Sprintf("לא ניתן לאשר את השמירה. הגרסה הקודמת נשמרה בנתיב %s. בדקו את שני הקבצים לפני שמירה נוספת. (%v)", e.backup, e.cause)
}

func writeWithCheck(path string, data []byte, check func() error, replace func(string, string) error) error {
	dir := filepath.Dir(path)
	tmp, err := os.CreateTemp(dir, tempName(path))
	if err != nil {
		return err
	}
	name := tmp.Name()
	defer os.Remove(name) // אחרי החלפה אין מה למחוק
	if _, err := tmp.Write(data); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Sync(); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	return putInPlace(name, path, check, replace)
}

// putInPlace: קובץ זמני שנכתב כולו מקבל את שם היעד
func putInPlace(name, path string, check func() error, replace func(string, string) error) error {
	// ב־Windows ‏os.Rename מחליף קובץ קיים (MoveFileEx עם REPLACE_EXISTING)
	// אנטי־וירוס או אינדקס החיפוש של Windows נועלים לפעמים קובץ לרגע – כמה ניסיונות קצרים לפני כישלון
	// כשהקובץ פתוח בתוכנה אחרת (למשל Word) ההחלפה נכשלת – מחזירים ErrLocked (הדף מציג הודעה ברורה),
	// ומי שכתב את הקובץ הזמני מוחק אותו. הקובץ המקורי לא נוגע.
	var rerr error
	for i := 0; i < 8; i++ {
		// Recheck after syncing and each backoff, as close as possible to replacement.
		if check != nil {
			if err := check(); err != nil {
				return err
			}
		}
		if rerr = replace(name, path); rerr == nil {
			return nil
		}
		if _, terminal := rerr.(*recoveryError); terminal {
			return rerr
		}
		time.Sleep(time.Duration(25*(i+1)) * time.Millisecond)
	}
	if isLockErr(rerr) {
		return fmt.Errorf("%w: %v", ErrLocked, rerr)
	}
	return rerr
}

// לפי קוד השגיאה של Windows ולא לפי הטקסט (ב־Windows בעברית ההודעה בעברית):
// 5 ERROR_ACCESS_DENIED (os.IsPermission), 32 ERROR_SHARING_VIOLATION, 33 ERROR_LOCK_VIOLATION
func isLockErr(err error) bool {
	if os.IsPermission(err) {
		return true
	}
	var en syscall.Errno
	if errors.As(err, &en) && (en == 5 || en == 32 || en == 33) {
		return true
	}
	low := strings.ToLower(err.Error())
	return strings.Contains(low, "access is denied") || strings.Contains(low, "being used")
}

// זמן שינוי וגודל; קובץ שנמחק/ננעל ברגע זה – 0 (ולא panic)
func statInfo(p string) (int64, int64) {
	st, err := os.Stat(p)
	if err != nil || st == nil {
		return 0, 0
	}
	return st.ModTime().UnixMilli(), st.Size()
}

// הקובץ נעול (פתוח ב־Word וכד׳) או מוגן מפני כתיבה – השרת מחזיר 423 והדף מציג הודעה ברורה
var ErrLocked = errors.New("file locked")

// מונה למזהי גרסאות בהעברה (שעון Windows גס מדי להבחנה בין גרסאות רצופות)
var vidSeq int64

// ---------- מאגר מפתח־ערך בדיסק ----------
// שם הקובץ: base64url של המפתח. ב־NTFS אין הבחנה בין אותיות גדולות לקטנות, ושני מפתחות שה־base64 שלהם שונה
// רק באותיות היו נופלים על אותו קובץ. מפתח עם אות לטינית גדולה (רק בו זה יכול לקרות) נשמר בשם hex ("x-…"),
// וקובץ ישן בשם base64 נקרא עדיין ומוחלף בשמירה הבאה. מפתחות רגילים (אותיות קטנות) – בלי שינוי.
func hasUpper(k string) bool { return strings.ToLower(k) != k }
func (s *server) kvPath(key string) (string, error) {
	if key == "" || len(key) > 400 {
		return "", errors.New("bad key")
	}
	if hasUpper(key) {
		return filepath.Join(s.kv, "x-"+hex.EncodeToString([]byte(key))+".json"), nil
	}
	return filepath.Join(s.kv, base64.RawURLEncoding.EncodeToString([]byte(key))+".json"), nil
}
func (s *server) kvOldPath(key string) string {
	return filepath.Join(s.kv, base64.RawURLEncoding.EncodeToString([]byte(key))+".json")
}
func (s *server) kvRead(key string) (string, bool, error) {
	p, err := s.kvPath(key)
	if err != nil {
		return "", false, err
	}
	b, err := os.ReadFile(p)
	if errors.Is(err, os.ErrNotExist) && hasUpper(key) {
		b, err = os.ReadFile(s.kvOldPath(key))
	}
	if errors.Is(err, os.ErrNotExist) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	return string(b), true, nil
}

func (s *server) kvGet(key string) (string, bool) {
	v, ok, _ := s.kvRead(key)
	return v, ok
}
func (s *server) kvPut(key, val string) error {
	p, err := s.kvPath(key)
	if err != nil {
		return err
	}
	s.kvmu.Lock()
	defer s.kvmu.Unlock()
	if err := atomicWrite(p, []byte(val)); err != nil {
		return err
	}
	if hasUpper(key) {
		os.Remove(s.kvOldPath(key))
	}
	return nil
}
func (s *server) kvDel(key string) error {
	p, err := s.kvPath(key)
	if err != nil {
		return err
	}
	s.kvmu.Lock()
	defer s.kvmu.Unlock()
	// Remove the fallback first so a failed delete cannot expose an older value.
	if hasUpper(key) {
		if err := os.Remove(s.kvOldPath(key)); err != nil && !os.IsNotExist(err) {
			return err
		}
	}
	if err := os.Remove(p); err != nil && !os.IsNotExist(err) {
		return err
	}
	return nil
}
func kvKeyOf(name string) (string, bool) {
	n := strings.TrimSuffix(name, ".json")
	if strings.HasPrefix(n, "x-") {
		if k, err := hex.DecodeString(n[2:]); err == nil {
			return string(k), true
		}
	}
	k, err := base64.RawURLEncoding.DecodeString(n)
	return string(k), err == nil
}
func (s *server) kvKeys(prefix string) []string {
	ents, _ := os.ReadDir(s.kv)
	out := []string{} // רשימה ריקה ולא null (ב־JS ‏keys.length נכשל, וזה הציג "אחסון הגרסאות אינו זמין")
	seen := map[string]bool{}
	for _, e := range ents {
		n := e.Name()
		if !strings.HasSuffix(n, ".json") || strings.HasPrefix(n, ".") {
			continue
		}
		k, ok := kvKeyOf(n)
		if !ok || seen[k] {
			continue
		}
		seen[k] = true
		if strings.HasPrefix(k, prefix) {
			out = append(out, k)
		}
	}
	sort.Strings(out)
	return out
}

// ---------- חיבורי הדף ----------
func (s *server) clientUp() {
	s.mu.Lock()
	s.clients++
	s.everClient = true
	if s.idle != nil {
		s.idle.Stop()
		s.idle = nil
	}
	s.mu.Unlock()
}
func (s *server) clientDown() {
	s.mu.Lock()
	s.clients--
	if s.clients <= 0 {
		s.clients = 0
		s.armIdle(graceAfter)
	}
	s.mu.Unlock()
}
func (s *server) armIdle(d time.Duration) {
	if s.idle != nil {
		s.idle.Stop()
	}
	s.idle = time.AfterFunc(d, func() {
		s.mu.Lock()
		n := s.clients
		s.mu.Unlock()
		if n == 0 {
			s.quitOnce.Do(func() { close(s.quit) })
		}
	})
}
func (s *server) broadcast(v any) int {
	b, _ := json.Marshal(v)
	s.mu.Lock()
	defer s.mu.Unlock()
	for ch := range s.subs {
		select {
		case ch <- b:
		default:
		}
	}
	return len(s.subs)
}

// ---------- בדיקות אבטחה ----------
func (s *server) hostOK(r *http.Request) bool {
	h := r.Host
	return h == "127.0.0.1:"+strconv.Itoa(s.port) || h == "localhost:"+strconv.Itoa(s.port)
}
func (s *server) originOK(r *http.Request) bool {
	o := r.Header.Get("Origin")
	if o == "" {
		return true
	}
	p := strconv.Itoa(s.port)
	return o == "http://127.0.0.1:"+p || o == "http://localhost:"+p
}
func eq(a, b string) bool { return a != "" && subtle.ConstantTimeCompare([]byte(a), []byte(b)) == 1 }

func (s *server) guard(next func(http.ResponseWriter, *http.Request)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !s.hostOK(r) || !s.originOK(r) {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		if r.Method != http.MethodPost && r.URL.Path != "/api/events" {
			http.Error(w, "method", http.StatusMethodNotAllowed)
			return
		}
		if !eq(r.Header.Get("X-Ktavya-Token"), s.token) {
			http.Error(w, "token", http.StatusUnauthorized)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		r.Body = http.MaxBytesReader(w, r.Body, maxBody)
		next(w, r)
	}
}

// נעילה לכל נתיב (מנורמל) – לשמירות דרך המפעיל
var pathLocks sync.Map

func (s *server) lockPath(p string) func() {
	m, _ := pathLocks.LoadOrStore(normPath(p), &sync.Mutex{})
	mu := m.(*sync.Mutex)
	mu.Lock()
	return mu.Unlock
}

func readJSON(r *http.Request, v any) error { return json.NewDecoder(r.Body).Decode(v) }
func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	json.NewEncoder(w).Encode(v)
}
func fail(w http.ResponseWriter, code int, msg string) { http.Error(w, msg, code) }

// ---------- נתיבים ----------
func (s *server) routes(appHTML []byte) *http.ServeMux {
	m := http.NewServeMux()
	page := func(w http.ResponseWriter, r *http.Request) {
		if !s.hostOK(r) {
			fail(w, 403, "forbidden")
			return
		}
		if r.URL.Path != "/" && r.URL.Path != "/KtavYad.html" {
			fail(w, 404, "not found")
			return
		}
		h := w.Header()
		h.Set("Content-Type", "text/html; charset=utf-8")
		h.Set("Cache-Control", "no-store")
		h.Set("X-Frame-Options", "DENY")
		h.Set("Referrer-Policy", "no-referrer")
		// לדף יש סיסמה שכותבת לקבצים – גם אם ייכנס קוד זר, הוא לא יוכל לשלוח מידע החוצה
		// (connect-src), לטעון תוספים או לשנות את כתובת הבסיס. קוד הדף (מוטמע, מודולים כ־data:), הגופנים המוטמעים
		// ותמונות (גם מודבקות מהרשת) – כמו קודם, כדי שלא ישתנה דבר למשתמש. בדיקה: server39 (cspBlocks)
		h.Set("Content-Security-Policy", cspHeader)
		w.Write(appHTML)
	}
	m.HandleFunc("/", page)
	m.HandleFunc("/fonts.js", func(w http.ResponseWriter, r *http.Request) {
		// רק הדף של רושם עצמו. אתר אחר שמנסה <script src="http://127.0.0.1:…/fonts.js">
		// (כדי לקרוא את רשימת הגופנים במחשב) מקבל 403. דפדפן ישן בלי Sec-Fetch-Site – כמו קודם
		if sfs := r.Header.Get("Sec-Fetch-Site"); !s.hostOK(r) || (sfs != "" && sfs != "same-origin" && sfs != "none") {
			fail(w, 403, "forbidden")
			return
		}
		w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		b, err := os.ReadFile(filepath.Join(s.fontsDir, "fonts.js"))
		if err != nil {
			b = []byte("window.__kySysFonts=null;")
		}
		w.Write(b)
	})
	m.HandleFunc("/api/ping", s.guard(func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, map[string]any{"ok": true, "version": appVersion, "data": s.data})
	}))
	m.HandleFunc("/api/events", s.guard(s.events))
	m.HandleFunc("/api/kv/load", s.guard(func(w http.ResponseWriter, r *http.Request) {
		var q struct{ Prefix string }
		if readJSON(r, &q) != nil || q.Prefix == "" {
			fail(w, 400, "bad")
			return
		}
		out := map[string]string{}
		for _, k := range s.kvKeys(q.Prefix) {
			v, ok, err := s.kvRead(k)
			if err != nil {
				fail(w, 500, "storage read failed")
				return
			}
			if ok {
				out[k] = v
			}
		}
		writeJSON(w, out)
	}))
	m.HandleFunc("/api/kv/keys", s.guard(func(w http.ResponseWriter, r *http.Request) {
		var q struct{ Prefix string }
		if readJSON(r, &q) != nil || q.Prefix == "" {
			fail(w, 400, "bad")
			return
		}
		writeJSON(w, s.kvKeys(q.Prefix))
	}))
	m.HandleFunc("/api/kv/get", s.guard(func(w http.ResponseWriter, r *http.Request) {
		var q struct{ Keys []string }
		if readJSON(r, &q) != nil {
			fail(w, 400, "bad")
			return
		}
		out := map[string]string{}
		for _, k := range q.Keys {
			v, ok, err := s.kvRead(k)
			if err != nil {
				fail(w, 500, "storage read failed")
				return
			}
			if ok {
				out[k] = v
			}
		}
		writeJSON(w, out)
	}))
	m.HandleFunc("/api/kv/put", s.guard(func(w http.ResponseWriter, r *http.Request) {
		var q struct {
			Key   string
			Value string
			Items map[string]string
		}
		if readJSON(r, &q) != nil {
			fail(w, 400, "bad")
			return
		}
		if q.Key != "" {
			if err := s.kvPut(q.Key, q.Value); err != nil {
				fail(w, 500, err.Error())
				return
			}
		}
		for k, v := range q.Items {
			if err := s.kvPut(k, v); err != nil {
				fail(w, 500, err.Error())
				return
			}
		}
		writeJSON(w, map[string]bool{"ok": true})
	}))
	m.HandleFunc("/api/kv/del", s.guard(func(w http.ResponseWriter, r *http.Request) {
		var q struct{ Keys []string }
		if readJSON(r, &q) != nil {
			fail(w, 400, "bad")
			return
		}
		for _, k := range q.Keys {
			if err := s.kvDel(k); err != nil {
				fail(w, 500, err.Error())
				return
			}
		}
		writeJSON(w, map[string]bool{"ok": true})
	}))
	m.HandleFunc("/api/file/read", s.guard(func(w http.ResponseWriter, r *http.Request) {
		var q struct{ Path string }
		if readJSON(r, &q) != nil {
			fail(w, 400, "bad")
			return
		}
		p, ok := s.isAllowed(q.Path)
		if !ok {
			fail(w, 403, "path not allowed")
			return
		}
		b, err := os.ReadFile(p)
		if err != nil {
			fail(w, 404, "cannot read")
			return
		}
		mt, sz := statInfo(p)
		writeJSON(w, map[string]any{"name": filepath.Base(p), "b64": base64.StdEncoding.EncodeToString(b), "mtime": mt, "size": sz})
	}))
	s.bigRoutes(m)
	m.HandleFunc("/api/file/write", s.guard(func(w http.ResponseWriter, r *http.Request) {
		// Expected – גיבוב SHA-256 של הקובץ כפי שהעורך מכיר אותו. אם הקובץ השתנה בינתיים (תוכנה אחרת, חלון אחר) – לא דורסים
		var q struct{ Path, B64, Expected string }
		if readJSON(r, &q) != nil {
			fail(w, 400, "bad")
			return
		}
		p, ok := s.isAllowed(q.Path)
		if !ok {
			fail(w, 403, "path not allowed")
			return
		}
		b, err := base64.StdEncoding.DecodeString(q.B64)
		if err != nil {
			fail(w, 400, "bad data")
			return
		}
		// שמירות לאותו קובץ (גם משני חלונות) – אחת אחרי השנייה, כך שהבדיקה וההחלפה לא משתלבות זו בזו
		unlock := s.lockPath(p)
		defer unlock()
		if err := saveDocument(p, b, q.Expected); err != nil {
			if errors.Is(err, errChanged) {
				fail(w, 409, err.Error())
				return
			}
			if errors.Is(err, ErrLocked) {
				fail(w, 423, "locked: "+err.Error())
				return
			}
			fail(w, 500, "write failed: "+err.Error())
			return
		}
		mt, sz := statInfo(p)
		writeJSON(w, map[string]any{"ok": true, "mtime": mt, "size": sz})
	}))
	// שינוי שם של קובץ באותה תיקייה (שינוי שם החיבור מהלשונית). לא דורסים קובץ קיים.
	m.HandleFunc("/api/file/rename", s.guard(func(w http.ResponseWriter, r *http.Request) {
		var q struct{ Path, Name string }
		if readJSON(r, &q) != nil {
			fail(w, 400, "bad")
			return
		}
		p, ok := s.isAllowed(q.Path)
		if !ok {
			fail(w, 403, "path not allowed")
			return
		}
		name := strings.TrimSpace(q.Name)
		if name == "" || name != filepath.Base(name) || strings.ContainsAny(name, `\/:*?"<>|`) || strings.HasSuffix(name, ".") {
			fail(w, 400, "bad name")
			return
		}
		np := filepath.Join(filepath.Dir(p), name)
		unlock := s.lockPath(p)
		defer unlock()
		if !strings.EqualFold(np, p) {
			if _, err := os.Lstat(np); err == nil {
				fail(w, 409, "exists")
				return
			}
		}
		if err := os.Rename(p, np); err != nil {
			if isLockErr(err) {
				fail(w, 423, "locked: "+err.Error())
				return
			}
			fail(w, 500, "rename failed: "+err.Error())
			return
		}
		s.allow(np)
		mt, sz := statInfo(np)
		writeJSON(w, map[string]any{"ok": true, "path": np, "name": filepath.Base(np), "mtime": mt, "size": sz})
	}))
	m.HandleFunc("/api/pending", s.guard(func(w http.ResponseWriter, r *http.Request) {
		var q struct{ ID string }
		if readJSON(r, &q) != nil {
			fail(w, 400, "bad")
			return
		}
		s.mu.Lock()
		it, ok := s.pending[q.ID]
		delete(s.pending, q.ID)
		s.mu.Unlock()
		if !ok {
			fail(w, 404, "no such item")
			return
		}
		writeJSON(w, it)
	}))
	m.HandleFunc("/api/ack", s.guard(func(w http.ResponseWriter, r *http.Request) {
		var q struct{ ID string }
		readJSON(r, &q)
		s.mu.Lock()
		if ch, ok := s.acks[q.ID]; ok {
			select {
			case ch <- true:
			default:
			}
		}
		s.mu.Unlock()
		writeJSON(w, map[string]bool{"ok": true})
	}))
	// הפעלה נוספת של המפעיל (לא מהדף): בלי Origin, עם הסוד שבקובץ server.json
	m.HandleFunc("/api/handoff", func(w http.ResponseWriter, r *http.Request) {
		if !s.hostOK(r) || r.Header.Get("Origin") != "" || r.Method != http.MethodPost || !eq(r.Header.Get("X-Ktavya-Secret"), s.secret) {
			fail(w, 403, "forbidden")
			return
		}
		var q struct {
			Path string
			Word bool
		}
		r.Body = http.MaxBytesReader(w, r.Body, 1<<16)
		if readJSON(r, &q) != nil {
			fail(w, 400, "bad")
			return
		}
		id := ""
		if q.Path != "" {
			id = s.addPending(q.Path, q.Word)
			if id == "" {
				fail(w, 404, "cannot open")
				return
			}
		}
		ch := make(chan bool, 1)
		key := id
		if key == "" {
			key = "focus-" + randHex(4)
		}
		s.mu.Lock()
		s.acks[key] = ch
		s.mu.Unlock()
		n := s.broadcast(map[string]any{"type": "open", "id": id, "ack": key, "word": q.Word})
		acked := false
		if n > 0 {
			select {
			case <-ch:
				acked = true
			case <-time.After(ackWait):
			}
		}
		s.mu.Lock()
		delete(s.acks, key)
		s.mu.Unlock()
		writeJSON(w, map[string]any{"acked": acked, "id": id, "token": s.token, "ack": key})
	})
	m.HandleFunc("/api/migrate", s.migrate)
	s.printRoutes(m) // PDF דרך Edge נסתר (pdf.go)
	s.itemRoutes(m)  // חיפושים שמורים ורשימות החלפה (useritems.go)
	s.templateRoutes(m)
	s.wordPagesRoutes(m) // המנוע והגופנים של "עמודי Word" (word-pages.go)
	s.useRoutes(m)       // קובץ שפתוח במקום אחר (inuse.go)
	s.backupRoutes(m)    // עותק נוסף בתיקייה שהמשתמש בחר (backup.go)
	s.folderRoutes(m)    // חיפוש בתיקייה של החיבור (folder.go)
	s.notebookRoutes(m)  // מחברות (notebooks.go)
	s.pluginRoutes(m)    // תוספים מהתיקייה והחלקים המקומיים שלהם (plugins.go)
	return m
}

func (s *server) addPending(path string, word bool) string {
	abs, err := filepath.Abs(path)
	if err != nil {
		return ""
	}
	if st, err := os.Stat(abs); err != nil || st.IsDir() {
		return ""
	}
	s.allow(abs)
	id := strconv.FormatInt(time.Now().UnixNano(), 36) + randHex(3)
	s.mu.Lock()
	s.pending[id] = pendingOpen{Path: abs, Name: filepath.Base(abs), Word: word, T: time.Now().Unix()}
	s.mu.Unlock()
	return id
}

func (s *server) events(w http.ResponseWriter, r *http.Request) {
	fl, ok := w.(http.Flusher)
	if !ok {
		fail(w, 500, "no stream")
		return
	}
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-store")
	ch := make(chan []byte, 16)
	s.mu.Lock()
	s.subs[ch] = true
	s.mu.Unlock()
	s.clientUp()
	defer func() {
		s.mu.Lock()
		delete(s.subs, ch)
		s.mu.Unlock()
		s.clientDown()
	}()
	fmt.Fprintf(w, "data: {\"type\":\"hello\"}\n\n")
	fl.Flush()
	tick := time.NewTicker(15 * time.Second)
	defer tick.Stop()
	for {
		select {
		case <-r.Context().Done():
			return
		case <-s.quit:
			return
		case b := <-ch:
			fmt.Fprintf(w, "data: %s\n\n", b)
			fl.Flush()
		case <-tick.C:
			fmt.Fprintf(w, ": ping\n\n")
			fl.Flush()
		}
	}
}

// ---------- הפעלה ----------
type serverInfo struct {
	Port   int    `json:"port"`
	Secret string `json:"secret"`
	PID    int    `json:"pid"`
}

func (s *server) infoFile() string { return filepath.Join(s.data, "server.json") }

// listen: פורט קבוע (כדי שכתובת התוכנה לא תשתנה בין הפעלות), ואם הוא תפוס – הבאים בתור
func (s *server) listen() (net.Listener, error) {
	var last error
	for i := 0; i < portTries; i++ {
		l, err := net.Listen("tcp", "127.0.0.1:"+strconv.Itoa(basePort+i))
		if err == nil {
			s.port = basePort + i
			return l, nil
		}
		last = err
	}
	return nil, last
}

func (s *server) serve(l net.Listener, appHTML []byte) {
	b, _ := json.Marshal(serverInfo{Port: s.port, Secret: s.secret, PID: os.Getpid()})
	// אם כבר רץ מופע אחר (שלא אישר העברה), זוכרים את הפרטים שלו כדי להחזיר אותם כשנסגרים
	prev, _ := os.ReadFile(s.infoFile())
	atomicWrite(s.infoFile(), b)
	srv := &http.Server{Handler: s.routes(appHTML), ReadHeaderTimeout: 10 * time.Second}
	s.mu.Lock()
	s.armIdle(firstClient)
	s.mu.Unlock()
	go srv.Serve(l)
	<-s.quit
	srv.Close()
	// רק אם הקובץ עדיין שלנו
	if cur, err := os.ReadFile(s.infoFile()); err == nil && string(cur) == string(b) {
		if prevAlive(prev) {
			atomicWrite(s.infoFile(), prev)
		} else {
			os.Remove(s.infoFile())
		}
	}
}

func (s *server) appURL(query string) string {
	u := "http://127.0.0.1:" + strconv.Itoa(s.port) + "/"
	if query != "" {
		u += "?" + query
	}
	return u + "#t=" + s.token
}

// handoff: הפעלה נוספת – מעבירה את הקובץ לשרת הפעיל. מחזירה (התקבל בחלון פתוח, כתובת לחלון חדש, הצליח להתחבר,
// ומפתח האישור: החלון שקיבל מציג ‎·<מפתח> בכותרת לרגע, וכך המפעיל מוצא אותו בוודאות)
func handoff(data string, path string, word bool) (acked bool, url string, ok bool, ackKey string) {
	b, err := os.ReadFile(filepath.Join(data, "server.json"))
	if err != nil {
		return false, "", false, ""
	}
	var info serverInfo
	if json.Unmarshal(b, &info) != nil || info.Port == 0 {
		return false, "", false, ""
	}
	abs := path
	if path != "" {
		if a, err := filepath.Abs(path); err == nil {
			abs = a
		}
	}
	body, _ := json.Marshal(map[string]any{"path": abs, "word": word})
	req, _ := http.NewRequest(http.MethodPost, "http://127.0.0.1:"+strconv.Itoa(info.Port)+"/api/handoff", strings.NewReader(string(body)))
	req.Header.Set("X-Ktavya-Secret", info.Secret)
	req.Header.Set("Content-Type", "application/json")
	cl := &http.Client{Timeout: ackWait + 3*time.Second}
	resp, err := cl.Do(req)
	if err != nil {
		return false, "", false, ""
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		io.Copy(io.Discard, resp.Body)
		return false, "", resp.StatusCode == 404, ""
	}
	var res struct {
		Acked bool
		ID    string
		Token string
		Ack   string
	}
	if json.NewDecoder(resp.Body).Decode(&res) != nil {
		return false, "", false, ""
	}
	u := "http://127.0.0.1:" + strconv.Itoa(info.Port) + "/"
	q := []string{}
	if res.ID != "" {
		q = append(q, "open="+res.ID)
		if word {
			q = append(q, "word=1")
		}
	}
	if len(q) > 0 {
		u += "?" + strings.Join(q, "&")
	}
	return res.Acked, u + "#t=" + res.Token, true, res.Ack
}

// prevAlive: המופע שכתב את server.json לפנינו עדיין מאזין בפורט שלו?
func prevAlive(prev []byte) bool {
	var info serverInfo
	if len(prev) == 0 || json.Unmarshal(prev, &info) != nil || info.Port == 0 || info.PID == os.Getpid() {
		return false
	}
	c, err := net.DialTimeout("tcp", "127.0.0.1:"+strconv.Itoa(info.Port), 400*time.Millisecond)
	if err != nil {
		return false
	}
	c.Close()
	return true
}
