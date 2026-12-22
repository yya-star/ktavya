// רושם – מפעיל לווינדוס: שומר את התוכנה בתיקייה קבועה ופותח אותה בחלון יישום של Edge/Chrome.
// קובץ שמועבר בשורת הפקודה (לחיצה כפולה על ‎.ktav אחרי ההתקנה) נפתח בתוכנה:
// המפעיל כותב אותו לקובץ open/<n>.js ליד ה־HTML ומעביר ?open=<n>, והתוכנה טוענת אותו (app/startup.js).
// החלון נפתח על כל המסך (maximize_windows.go).
// התיקייה נשארת KtavYad-Studio כדי שהטיוטות וההגדרות מגרסאות קודמות יישמרו.
package main

import (
	_ "embed"
	"encoding/base64"
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

const appVersion = "0.3.75"

//go:embed KtavYad.html
var app []byte

const maxOpen = 64 << 20

func prepareOpen(dir, path string) string {
	data, err := os.ReadFile(path)
	if err != nil || len(data) > maxOpen {
		return ""
	}
	od := filepath.Join(dir, "open")
	os.MkdirAll(od, 0755)
	// ניקוי קבצי פתיחה ישנים
	if ents, err := os.ReadDir(od); err == nil {
		for _, e := range ents {
			if info, err := e.Info(); err == nil && time.Since(info.ModTime()) > 24*time.Hour {
				os.Remove(filepath.Join(od, e.Name()))
			}
		}
	}
	id := strconv.FormatInt(time.Now().UnixNano(), 36)
	payload, _ := json.Marshal(map[string]string{
		"name": filepath.Base(path),
		"b64":  base64.StdEncoding.EncodeToString(data),
	})
	js := "window.__kyOpen=" + string(payload) + ";"
	if os.WriteFile(filepath.Join(od, id+".js"), []byte(js), 0644) != nil {
		return ""
	}
	return id
}

type inboxItem struct {
	ID   string `json:"id"`
	Word bool   `json:"word"`
	T    int64  `json:"t"`
}

// open/inbox.js: רשימת הקבצים שנשלחו לחלון הפתוח (התוכנה קוראת אותה, ראו app/startup.js › watchInbox)
func readInbox(dir string) []inboxItem {
	var list []inboxItem
	if b, err := os.ReadFile(filepath.Join(dir, "open", "inbox.json")); err == nil {
		json.Unmarshal(b, &list)
	}
	return list
}

func writeInbox(dir string, list []inboxItem) {
	od := filepath.Join(dir, "open")
	os.MkdirAll(od, 0755)
	if list == nil {
		list = []inboxItem{}
	}
	b, _ := json.Marshal(list)
	os.WriteFile(filepath.Join(od, "inbox.json"), b, 0644)
	tmp := filepath.Join(od, "inbox.tmp")
	if os.WriteFile(tmp, []byte("window.__kyInbox="+string(b)+";"), 0644) == nil {
		os.Remove(filepath.Join(od, "inbox.js"))
		os.Rename(tmp, filepath.Join(od, "inbox.js"))
	}
}

func ensureInbox(dir string) {
	if _, err := os.Stat(filepath.Join(dir, "open", "inbox.js")); err != nil {
		writeInbox(dir, nil)
	}
}

func addInbox(dir, id string, word bool) {
	now := time.Now().Unix()
	keep := []inboxItem{}
	for _, it := range readInbox(dir) {
		if now-it.T < 600 {
			keep = append(keep, it)
		}
	}
	writeInbox(dir, append(keep, inboxItem{id, word, now}))
}

func removeInbox(dir, id string) {
	keep := []inboxItem{}
	for _, it := range readInbox(dir) {
		if it.ID != id {
			keep = append(keep, it)
		}
	}
	writeInbox(dir, keep)
}

func fileMode() {
	base := os.Getenv("LOCALAPPDATA")
	if base == "" {
		base = os.TempDir()
	}
	dir := filepath.Join(base, "KtavYad-Studio")
	os.MkdirAll(dir, 0755)
	file := filepath.Join(dir, "KtavYad.html")
	if old, err := os.ReadFile(file); err != nil || string(old) != string(app) {
		os.WriteFile(file, app, 0644)
	}
	url := "file:///" + strings.ReplaceAll(file, "\\", "/")
	// חלון אחד. ‎--new-window מכריח חלון נוסף.
	args := []string{}
	newWin := false
	for _, a := range os.Args[1:] {
		if a == "--new-window" {
			newWin = true
		} else {
			args = append(args, a)
		}
	}
	os.Args = append([]string{os.Args[0]}, args...)
	ensureInbox(dir)
	openID, openWord := "", false
	if !newWin {
		if h := findAppWindow(); h != 0 {
			word := len(os.Args) > 2 && os.Args[1] == "--word"
			path := ""
			if word {
				path = os.Args[2]
			} else if len(os.Args) > 1 {
				path = os.Args[1]
			}
			if path == "" {
				focusWindow(h)
				return
			}
			if id := prepareOpen(dir, path); id != "" {
				addInbox(dir, id, word)
				focusWindow(h)
				// החלון הפתוח מאשר שקיבל את הקובץ (מוסיף ‎·<id> לכותרת לרגע). בלי אישור תוך 7 שניות –
				// הקובץ נמחק מהתיבה ונפתח חלון חדש עם הקובץ, כך שהמסמך נפתח תמיד.
				if waitAck(id, 7*time.Second) {
					return
				}
				removeInbox(dir, id)
				openID, openWord = id, word
			} else {
				focusWindow(h)
				return
			}
		}
	}
	// רשימת הגופנים המותקנים (fonts.js ליד ה־HTML)
	writeFontList(dir)
	// ‎--word <קובץ> – נשלח מהתוסף ל־Word: נפתח ישר בתצוגת העמודים, בלי חלון הייבוא
	if openID != "" {
		url += "?open=" + openID
		if openWord {
			url += "&word=1"
		}
	} else if len(os.Args) > 2 && os.Args[1] == "--word" {
		if id := prepareOpen(dir, os.Args[2]); id != "" {
			url += "?open=" + id + "&word=1"
		}
	} else if len(os.Args) > 1 {
		if id := prepareOpen(dir, os.Args[1]); id != "" {
			url += "?open=" + id
		}
	}
	// מספר ההפעלה (כדי שהתוכנה תזהה דפדפן שמוחק את הנתונים שלה בכל סגירה)
	runs := 0
	if b, err := os.ReadFile(filepath.Join(dir, "runs.txt")); err == nil {
		runs, _ = strconv.Atoi(strings.TrimSpace(string(b)))
	}
	runs++
	os.WriteFile(filepath.Join(dir, "runs.txt"), []byte(strconv.Itoa(runs)), 0644)
	if strings.Contains(url, "?") {
		url += "&run=" + strconv.Itoa(runs)
	} else {
		url += "?run=" + strconv.Itoa(runs)
	}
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
			if exec.Command(c, "--app="+url, "--start-maximized").Start() == nil {
				maximizeNew(before)
				return
			}
		}
	}
	exec.Command("rundll32", "url.dll,FileProtocolHandler", file).Start()
}
