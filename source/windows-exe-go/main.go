// כתביא – מפעיל לווינדוס: שומר את התוכנה בתיקייה קבועה ופותח אותה בחלון יישום של Edge/Chrome.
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

func main() {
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
	if len(os.Args) > 1 {
		if id := prepareOpen(dir, os.Args[1]); id != "" {
			url += "?open=" + id
		}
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
