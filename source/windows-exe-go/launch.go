package main

// נקודת הכניסה. קודם מנסים להעביר את הקובץ לחלון שכבר פתוח (דרך השרת המקומי שלו);
// אחרת מפעילים שרת מקומי ופותחים את התוכנה מ־http://127.0.0.1:<port>/.
// אם השרת לא עולה (כל הפורטים תפוסים) – המצב הישן: קובץ HTML מקומי (fileMode ב־main.go).

import (
	"fmt"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

func localBase() string {
	if h := os.Getenv("KTAVYA_HOME_BASE"); h != "" { // לבדיקות
		return h
	}
	base := os.Getenv("LOCALAPPDATA")
	if base == "" {
		base = os.TempDir()
	}
	return base
}

// פרופיל דפדפן נפרד לכתביא: התוספים שהותקנו ב־Edge של המשתמש (למשל תוכנות הורדה) לא פועלים בחלון של כתביא,
// ו־Edge פותח תהליך משלו, כך שהדגלים שלנו חלים גם כש־Edge כבר פתוח. הנתונים של כתביא בדיסק (data), לא בפרופיל.
// דף העברת הנתונים מהגרסה הישנה (file://) נפתח בפרופיל הרגיל – שם נמצאים הנתונים הישנים.
// KTAVYA_SHARED_PROFILE=1 – הפרופיל הרגיל של הדפדפן, כמו עד 3.46.
func profileArgs(u string) []string {
	if strings.HasPrefix(u, "file:") || os.Getenv("KTAVYA_SHARED_PROFILE") != "" {
		return nil
	}
	dir := filepath.Join(localBase(), "Ktavya", "browser")
	prefs := filepath.Join(dir, "Default", "Preferences")
	if _, err := os.Stat(prefs); err != nil {
		os.MkdirAll(filepath.Dir(prefs), 0700)
		// שפות ובדיקת איות בעברית כבר בפתיחה הראשונה
		os.WriteFile(prefs, []byte(`{"intl":{"accept_languages":"he,en-US,en"},"spellcheck":{"dictionaries":["he","en-US"],"use_spelling_service":false},"browser":{"has_seen_welcome_page":true}}`), 0600)
	}
	return []string{"--user-data-dir=" + dir, "--no-first-run", "--no-default-browser-check", "--disable-extensions"}
}

func launchBrowser(u string) {
	cands := []string{
		filepath.Join(os.Getenv("ProgramFiles(x86)"), `Microsoft\Edge\Application\msedge.exe`),
		filepath.Join(os.Getenv("ProgramFiles"), `Microsoft\Edge\Application\msedge.exe`),
		filepath.Join(os.Getenv("ProgramFiles"), `Google\Chrome\Application\chrome.exe`),
		filepath.Join(os.Getenv("ProgramFiles(x86)"), `Google\Chrome\Application\chrome.exe`),
		filepath.Join(os.Getenv("LOCALAPPDATA"), `Google\Chrome\Application\chrome.exe`),
	}
	before := snapshotWindows()
	for _, c := range cands {
		if _, err := os.Stat(c); err == nil {
			args := append(profileArgs(u), "--app="+u, "--start-maximized")
			if exec.Command(c, args...).Start() == nil {
				maximizeNew(before)
				return
			}
		}
	}
	exec.Command("rundll32", "url.dll,FileProtocolHandler", u).Start()
}

const migratePage = `<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="utf-8"><title>כתביא – העברת טיוטות</title>
<style>body{font:16px system-ui;background:#f6f1e6;color:#333;display:flex;align-items:center;justify-content:center;height:100vh;margin:0}div{background:#fff;padding:28px 36px;border-radius:10px;box-shadow:0 2px 12px #0002;max-width:520px;line-height:1.7}</style></head>
<body><div><b>כתביא מעבירה את הטיוטות וההעדפות לתיקייה קבועה במחשב…</b><div id="s">רגע אחד.</div></div><script>
(async()=>{
 const P=new URLSearchParams(location.hash.slice(1)),api='http://127.0.0.1:'+P.get('port')+'/api/migrate',mt=P.get('mt')
 const st=document.getElementById('s');let n=0,fail=false
 const post=async b=>{const r=await fetch(api,{method:'POST',headers:{'X-Ktavya-Migrate':mt,'Content-Type':'application/json'},body:JSON.stringify(b)});if(!r.ok)throw Error(r.status);n+=(await r.json()).written||0}
 try{
  const ls={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.startsWith('ktav'))ls[k]=localStorage.getItem(k)}
  await post({ls})
  // ב־Edge אצל המשתמש IndexedDB נתקע לפעמים בלי תשובה – הגבלת זמן, כדי שההעדפות יעברו והתוכנה תיפתח בכל מקרה
  const limit=(p,ms)=>Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(Error('IndexedDB timeout')),ms))])
  const db=await limit(new Promise((res,rej)=>{const r=indexedDB.open('ktav-studio');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);r.onupgradeneeded=()=>{}}),4000)
  const all=s=>limit(new Promise((res,rej)=>{if(!db.objectStoreNames.contains(s))return res([]);const q=db.transaction(s).objectStore(s).getAll();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)}),8000)
  const drafts=await all('docs');for(const d of drafts){st.textContent='טיוטה: '+(d.title||'');await post({drafts:[d]})}
  const vers=await all('versions');let batch=[],size=0
  for(const v of vers){delete v.vid;batch.push(v);size+=(v.json||'').length;if(size>8e6){await post({versions:batch});batch=[];size=0}}
  if(batch.length)await post({versions:batch})
  await post({done:true})
 }catch(e){fail=true;console.error(e)}
 const q=P.get('q')||'';location.replace(P.get('app')+'?'+q+(q?'&':'')+'migr='+(fail?'fail':n)+'#t='+P.get('t'))
})()
</script></body></html>`

func main() {
	args := []string{}
	newWin, serveOnly, noServer, resetOnly := false, false, false, false
	for _, a := range os.Args[1:] {
		switch a {
		case "--new-window":
			newWin = true
		case "--serve-only":
			serveOnly = true
		case "--no-server":
			noServer = true
		case "--reset-prefs":
			// מההסרה ("מחיקת ההגדרות"): המסיר כותב את הסימון ומפעיל כך – מוחקים ויוצאים, בלי חלון
			resetOnly = true
		default:
			args = append(args, a)
		}
	}
	word := len(args) > 1 && args[0] == "--word"
	path := ""
	if word {
		path = args[1]
	} else if len(args) > 0 {
		path = args[0]
	}
	// המצב הישן מקבל את הפרמטרים בלי הדגלים החדשים
	oldArgs := append([]string{os.Args[0]}, args...)
	if newWin {
		oldArgs = append(oldArgs, "--new-window")
	}
	if noServer {
		os.Args = oldArgs
		fileMode()
		return
	}
	base := localBase()
	home := filepath.Join(base, "Ktavya")
	oldDir := filepath.Join(base, "KtavYad-Studio")
	data := filepath.Join(home, "data")
	os.MkdirAll(data, 0700)
	logPath = filepath.Join(data, "launcher.log")
	launchLog(fmt.Sprintf("start %s args=%q", appVersion, os.Args[1:]))
	resetPrefsIfAsked(data) // איפוס העדפות שהמתקין ביקש (resetprefs.go)
	if resetOnly {
		return
	}
	os.MkdirAll(oldDir, 0755)
	// 1. חלון קיים: מעבירים אליו את הקובץ
	if !newWin && !serveOnly {
		for try := 0; try < 2; try++ {
			acked, u, ok, key := handoff(data, path, word)
			if ok {
				launchLog(fmt.Sprintf("handoff: file=%q acked=%v", path, acked))
				if acked {
					// החלון שקיבל מציג ‎·<key> בכותרת (io/disk.js › listen → ackOpen); waitAck שומר אותו ב־ackWindow
					if key != "" && !waitAck(key, 2*time.Second) {
						launchLog("handoff: ack title not seen")
					}
					h := findAppWindow()
					launchLog(fmt.Sprintf("handoff: window=%#x title=%q", h, winTitle(h)))
					focusWindow(h)
				} else {
					launchBrowser(u)
				}
				return
			}
			if try == 0 && path == "" {
				break
			}
		}
	}
	// 2. שרת חדש
	s := newServer(home, oldDir)
	l, err := s.listen()
	if err != nil {
		os.Args = oldArgs
		fileMode()
		return
	}
	// הקובץ הישן נשאר (גיבוי למצב הישן, ודף העברת הנתונים)
	oldHTML := filepath.Join(oldDir, "KtavYad.html")
	if old, err := os.ReadFile(oldHTML); err != nil || string(old) != string(app) {
		os.WriteFile(oldHTML, app, 0644)
	}
	writeFontList(oldDir)
	q := []string{}
	if path != "" {
		if id := s.addPending(path, word); id != "" {
			q = append(q, "open="+id)
			if word {
				q = append(q, "word=1")
			}
		}
	}
	query := strings.Join(q, "&")
	u := s.appURL(query)
	// 3. בפעם הראשונה עם השרת: העברת הטיוטות וההעדפות מהגרסה הישנה (אם הייתה)
	if _, err := os.Stat(filepath.Join(data, "migrated.txt")); err != nil {
		if _, err := os.Stat(filepath.Join(oldDir, "runs.txt")); err == nil || os.Getenv("KTAVYA_FORCE_MIGRATE") != "" {
			s.migrateTok = randHex(24)
			mp := filepath.Join(oldDir, "migrate.html")
			if os.WriteFile(mp, []byte(migratePage), 0644) == nil {
				frag := url.Values{}
				frag.Set("port", strconv.Itoa(s.port))
				frag.Set("mt", s.migrateTok)
				frag.Set("app", "http://127.0.0.1:"+strconv.Itoa(s.port)+"/")
				frag.Set("q", query)
				frag.Set("t", s.token)
				u = "file:///" + strings.TrimPrefix(strings.ReplaceAll(mp, "\\", "/"), "/") + "#" + frag.Encode()
			}
		} else {
			atomicWrite(filepath.Join(data, "migrated.txt"), []byte("fresh "+time.Now().Format(time.RFC3339)))
		}
	}
	if serveOnly {
		fmt.Println("KTAVYA_URL=" + u)
		os.Stdout.Sync()
	} else {
		go launchBrowser(u)
	}
	s.serve(l, app)
}

// יומן קצר של המפעיל (data\launcher.log, עד 64KB) – כדי לראות במחשב של המשתמש מה קרה בפתיחת קובץ
var logPath string

func launchLog(msg string) {
	if logPath == "" {
		return
	}
	if st, err := os.Stat(logPath); err == nil && st.Size() > 64*1024 {
		os.Rename(logPath, logPath+".old")
	}
	f, err := os.OpenFile(logPath, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0600)
	if err != nil {
		return
	}
	defer f.Close()
	fmt.Fprintf(f, "%s pid=%d %s\n", time.Now().Format("2006-01-02 15:04:05.000"), os.Getpid(), msg)
}
