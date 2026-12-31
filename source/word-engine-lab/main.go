// The window of the engine lab: shows a prepared lab folder in WebView2, the browser that would run inside Word.
// Usage: lab.exe <folder> [seconds]   With seconds, the window closes by itself after the report and that pause.
package main

import (
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
)

func main() {
	if len(os.Args) < 2 {
		log.Fatal("a lab folder is needed")
	}
	folder, err := filepath.Abs(os.Args[1])
	if err != nil {
		log.Fatal(err)
	}
	stay := 0
	if len(os.Args) > 2 {
		stay, _ = strconv.Atoi(os.Args[2])
	}
	begin := time.Now()
	var app *application.App
	files := http.FileServer(http.Dir(folder))
	pages := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/report" {
			w.Header().Set("Cache-Control", "no-store")
			files.ServeHTTP(w, r)
			return
		}
		body, err := io.ReadAll(r.Body)
		if err == nil {
			err = os.WriteFile(filepath.Join(folder, "window.json"), body, 0600)
		}
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		os.WriteFile(filepath.Join(folder, "window.txt"), []byte(strconv.FormatInt(time.Since(begin).Milliseconds(), 10)), 0600)
		if stay > 0 {
			time.AfterFunc(time.Duration(stay)*time.Second, app.Quit)
		}
	})
	app = application.New(application.Options{
		Name:   "Roshem engine lab",
		Assets: application.AssetOptions{Handler: pages, DisableLogging: true},
		// A profile and a window class of its own, apart from an installed Roshem.
		Windows: application.WindowsOptions{WndClass: "RoshemEngineLab", WebviewUserDataPath: filepath.Join(os.TempDir(), "roshem-engine-lab")},
	})
	app.Window.NewWithOptions(application.WebviewWindowOptions{
		Name: "lab", Title: "ניסיון: מנוע העימוד של רושם", URL: "/", Width: 1700, Height: 1000,
	})
	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
