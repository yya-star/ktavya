//go:build windows && !hosttest

package main

import (
	"errors"
	"fmt"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"time"
	"unsafe"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
	"golang.org/x/sys/windows/registry"
)

const wvKey = `SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}`

func installed() bool {
	for _, root := range []registry.Key{registry.CURRENT_USER, registry.LOCAL_MACHINE} {
		k, err := registry.OpenKey(root, wvKey, registry.QUERY_VALUE|registry.WOW64_32KEY)
		if err == nil {
			v, _, e := k.GetStringValue("pv")
			k.Close()
			if e == nil && v != "" && v != "0.0.0.0" {
				return true
			}
		}
	}
	return false
}

// The work area of the primary screen, in the units of the window options.
func workArea() (int, int) {
	user := syscall.NewLazyDLL("user32.dll")
	var r struct{ Left, Top, Right, Bottom int32 }
	if ok, _, _ := user.NewProc("SystemParametersInfoW").Call(0x30, 0, uintptr(unsafe.Pointer(&r)), 0); ok == 0 {
		return 0, 0
	}
	dpi := uintptr(96)
	if p := user.NewProc("GetDpiForSystem"); p.Find() == nil {
		if d, _, _ := p.Call(); d != 0 {
			dpi = d
		}
	}
	return int(r.Right-r.Left) * 96 / int(dpi), int(r.Bottom-r.Top) * 96 / int(dpi)
}
func message(s string, flags uintptr) bool {
	text, _ := syscall.UTF16PtrFromString(s)
	title, _ := syscall.UTF16PtrFromString("רושם " + appVersion)
	ret, _, _ := syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(text)), uintptr(unsafe.Pointer(title)), flags|0x180000)
	return ret == 6
}
func main() {
	// A file opened from Explorer starts a second process, which exits after
	// handing the path over. Only that process may raise a window, so it passes
	// the right on; otherwise the open window stays behind Explorer and
	// WebView2 renders the document at background speed.
	const asfwAny = ^uintptr(0)
	syscall.NewLazyDLL("user32.dll").NewProc("AllowSetForegroundWindow").Call(asfwAny)
	// From the uninstaller ("delete the settings"): it writes the reset mark and runs us this way.
	// Reset and leave, before the single-instance check and without a window.
	if len(os.Args) > 1 && os.Args[1] == "--reset-prefs" {
		if base := os.Getenv("LOCALAPPDATA"); base != "" {
			resetPrefsIfAsked(filepath.Join(base, "Ktavya"+profileSuffix(appVersion), "data"))
		}
		return
	}
	if err := runDesktop(); err != nil {
		message(err.Error(), 0x10)
	}
}

type opening struct {
	path string
	word bool
}

func runDesktop() error {
	if !installed() {
		return errors.New("נדרש Microsoft Edge WebView2 Runtime. התקינו את Evergreen Standalone Installer x64 של Microsoft ופתחו שוב את רושם.")
	}
	base := os.Getenv("KTAVYA_HOME_BASE")
	if base == "" {
		base = os.Getenv("LOCALAPPDATA")
	}
	if base == "" {
		return errors.New("תיקיית הנתונים המקומית אינה זמינה")
	}
	suffix := profileSuffix(appVersion)
	home := filepath.Join(base, "Ktavya"+suffix)
	profile := filepath.Join(home, "webview2")
	fonts := filepath.Join(home, "wails-fonts")
	for _, dir := range []string{fonts, filepath.Join(profile, "Default")} {
		if err := os.MkdirAll(dir, 0700); err != nil {
			return err
		}
	}
	h := &host{server: newServer(home, fonts)}
	logPath = filepath.Join(h.data, "wails.log")
	incoming := make(chan opening, 64)
	send := func(path string, word bool) {
		select {
		case incoming <- opening{path, word}:
		default:
			message("תור הפתיחה מלא. נסו לפתוח שוב את המסמך.", 0x30)
		}
	}
	application.KtavyaRoute = h.route
	application.KtavyaDrop = func(source string, files []string) {
		if !h.trustedDrop(source) {
			return
		}
		for _, p := range files {
			if filepath.IsAbs(p) && documentPath(p) {
				send(p, false)
			}
		}
	}
	h.ownFrame = !h.nativeFrame()
	assets := h.assets()
	desktop := application.New(application.Options{
		Name: "רושם", Description: "רושם " + appVersion,
		Assets: application.AssetOptions{Handler: assets, DisableLogging: true},
		SingleInstance: &application.SingleInstanceOptions{UniqueID: "Ktavya.Standalone.Wails3" + suffix, OnSecondInstanceLaunch: func(d application.SecondInstanceData) {
			if len(d.Args) < 2 {
				send("", false)
				return
			}
			send(fileArg(d.Args[1:], d.WorkingDir))
		}},
		Windows: application.WindowsOptions{WndClass: "KtavyaStandaloneWails3" + suffix, WebviewUserDataPath: profile, AdditionalBrowserArgs: []string{"--lang=he-IL", "--disable-extensions",
			// Layout of a large document runs on timers; a covered window must not slow it down.
			"--disable-background-timer-throttling", "--disable-renderer-backgrounding",
			"--disable-backgrounding-occluded-windows"},
			DisabledFeatures: []string{"CalculateNativeWinOcclusion"}},
	})
	// Only the first instance should claim a port or initialise the profile.
	prev, _ := os.ReadFile(h.infoFile())
	if prevAlive(prev) {
		return errors.New("סגרו את חלון רושם הקודם (חלון Edge) לפני ההפעלה. אם החלון כבר נסגר, המתינו כחצי דקה.")
	}
	listener, err := h.listen()
	if err != nil {
		return fmt.Errorf("לא ניתן להפעיל את השרת המקומי: %w", err)
	}
	defer listener.Close()
	pref, err := os.OpenFile(filepath.Join(profile, "Default", "Preferences"), os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err == nil {
		pref.WriteString(`{"intl":{"accept_languages":"he-IL,he,en-US,en"},"spellcheck":{"dictionaries":["he","en-US"],"use_spelling_service":false}}`)
		pref.Close()
	}
	resetPrefsIfAsked(h.data)
	writeFontList(fonts)
	cwd, _ := os.Getwd()
	p, word := fileArg(os.Args[1:], cwd)
	query := ""
	if p != "" {
		if !documentPath(p) {
			return errors.New("סוג הקובץ אינו נתמך")
		}
		id := h.addPending(p, word)
		if id == "" {
			return errors.New("לא ניתן לפתוח את הקובץ שנבחר")
		}
		query = "open=" + id
		if word {
			query += "&word=1"
		}
	}
	width, height := normalSize(workArea())
	win := desktop.Window.NewWithOptions(application.WebviewWindowOptions{
		Name: "main", Title: "רושם – כתיבה שעושה רושם", URL: h.appURL(query),
		Width: width, Height: height, MinWidth: 640, MinHeight: 440, StartState: application.WindowStateMaximised,
		DevToolsEnabled: false, ZoomControlEnabled: false, EnableFileDrop: true,
		Frameless: h.ownFrame,
	})
	h.picker = func(kind, name string) (string, error) {
		var p string
		var err error
		if kind == "open" {
			p, err = desktop.Dialog.OpenFile().SetTitle("פתיחת מסמך").AddFilter("מסמכים", "*.ktav;*.alon;*.docx;*.txt;*.json;*.md;*.html;*.htm").AttachToWindow(win).PromptForSingleSelection()
		} else if kind == "folder" || kind == "folder-view" {
			p, err = desktop.Dialog.OpenFile().SetTitle(map[string]string{"folder": "תיקייה לעותק נוסף של החיבורים", "folder-view": "תיקייה של עותקים, לשחזור"}[kind]).CanChooseDirectories(true).CanChooseFiles(false).AttachToWindow(win).PromptForSingleSelection()
		} else {
			d := desktop.Dialog.SaveFile()
			d.SetOptions(&application.SaveFileDialogOptions{Title: "שמירה בשם", Filename: name, CanCreateDirectories: true, Window: win, Filters: []application.FileFilter{{DisplayName: strings.ToUpper(kind[1:]), Pattern: "*" + kind}}})
			p, err = d.PromptForSingleSelection()
		}
		if err != nil && (errors.Is(err, os.ErrClosed) || strings.Contains(strings.ToLower(err.Error()), "cancel")) {
			return "", nil
		}
		return p, err
	}
	h.closing = func() { win.Close() }
	h.reveal = func(dir string) { _ = exec.Command("explorer.exe", dir).Start() }
	h.window = func(action string) bool {
		switch action {
		case "min":
			win.Minimise()
		case "max":
			win.ToggleMaximise()
		case "close":
			// Outside the WebView request stack; the closing hook asks the editor first.
			go win.Close()
		}
		return win.IsMaximised()
	}
	win.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) {
		id, repeat := h.requestClose()
		if id == "" {
			return
		}
		e.Cancel()
		if !repeat {
			win.ExecJS(fmt.Sprintf("window.__ktavyaBeforeClose?.(%q)", id))
			return
		}
		h.muClose.Lock()
		stalled := h.ticket == id && time.Since(h.requested) > 20*time.Second
		if stalled {
			h.requested = time.Now()
		}
		h.muClose.Unlock()
		if stalled {
			// A renderer reload may have lost the original request.
			win.ExecJS(fmt.Sprintf("window.__ktavyaBeforeClose?.(%q)", id))
			go func() {
				force := message("טרם התקבל אישור יציאה. סגירה כפויה עלולה לאבד שינויים. לסגור בכל זאת?", 0x134)
				if force && h.resolve(id, true) {
					win.Close()
				}
			}()
		}
	})
	// The native lifetime owns the server, even when the WebView reloads.
	h.clientUp()
	srv := http.Server{Handler: transport(assets), ReadHeaderTimeout: 10 * time.Second}
	go func() {
		if err := srv.Serve(listener); err != nil && !errors.Is(err, http.ErrServerClosed) {
			launchLog(err.Error())
		}
	}()
	defer srv.Close()
	// Do not call Show() during window construction. Wails may otherwise
	// try to create another window before the first one has finished loading.
	ready := make(chan struct{}, 1)
	win.OnWindowEvent(events.Common.WindowRuntimeReady, func(*application.WindowEvent) {
		select {
		case ready <- struct{}{}:
		default:
		}
	})
	go func() {
		<-ready
		for item := range incoming {
			win.UnMinimise()
			win.Show()
			win.Focus()
			if item.path == "" {
				continue
			}
			if h.closePending() {
				message("רושם בתהליך סגירה. בטלו את הסגירה או פתחו את הקובץ שוב לאחר היציאה.", 0x30)
				continue
			}
			if !documentPath(item.path) {
				message("סוג הקובץ אינו נתמך", 0x30)
				continue
			}
			id := h.addPending(item.path, item.word)
			if id == "" {
				message("לא ניתן לפתוח את הקובץ שנבחר", 0x30)
				continue
			}
			if !h.deliver(id, item.word, 90*time.Second) {
				message("החלון לא קיבל את המסמך. נסו לפתוח אותו מתפריט קובץ.", 0x30)
			}
		}
	}()
	launchLog(appVersion + " Wails 3.1.0")
	return desktop.Run()
}
