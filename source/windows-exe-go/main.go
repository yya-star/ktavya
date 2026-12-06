// כתב יד • בית הכתיבה – מפעיל לווינדוס: שומר את התוכנה בתיקייה קבועה ופותח אותה בחלון יישום של Edge/Chrome
package main

import (
	_ "embed"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

//go:embed KtavYad.html
var app []byte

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
	cands := []string{
		filepath.Join(os.Getenv("ProgramFiles(x86)"), `Microsoft\Edge\Application\msedge.exe`),
		filepath.Join(os.Getenv("ProgramFiles"), `Microsoft\Edge\Application\msedge.exe`),
		filepath.Join(os.Getenv("ProgramFiles"), `Google\Chrome\Application\chrome.exe`),
		filepath.Join(os.Getenv("ProgramFiles(x86)"), `Google\Chrome\Application\chrome.exe`),
		filepath.Join(os.Getenv("LOCALAPPDATA"), `Google\Chrome\Application\chrome.exe`),
	}
	for _, c := range cands {
		if _, err := os.Stat(c); err == nil {
			if exec.Command(c, "--app="+url).Start() == nil {
				return
			}
		}
	}
	exec.Command("rundll32", "url.dll,FileProtocolHandler", file).Start()
}
