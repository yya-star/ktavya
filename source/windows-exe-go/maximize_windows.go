package main

// חלון התוכנה נפתח על כל המסך.
// הדגל --start-maximized עובד רק כש־Edge/Chrome לא פועל כבר ברקע (ב־Edge "האצת הפעלה" משאירה אותו פועל),
// ולכן המפעיל מחכה לחלון החדש של כתביא (כותרת שמכילה "כתביא", מחלקה Chrome_WidgetWin_1) ומגדיל אותו.
// חלונות כתביא שהיו פתוחים לפני ההפעלה לא נוגעים בהם.

import (
	"fmt"
	"strconv"
	"strings"
	"syscall"
	"time"
	"unsafe"
)

var (
	user32            = syscall.NewLazyDLL("user32.dll")
	pEnumWindows      = user32.NewProc("EnumWindows")
	pGetWindowTextW   = user32.NewProc("GetWindowTextW")
	pGetClassNameW    = user32.NewProc("GetClassNameW")
	pIsWindowVisible  = user32.NewProc("IsWindowVisible")
	pShowWindow       = user32.NewProc("ShowWindow")
	pSetForegroundWin = user32.NewProc("SetForegroundWindow")
	pIsIconic         = user32.NewProc("IsIconic")
	pAllowSetFg       = user32.NewProc("AllowSetForegroundWindow")
	pKeybdEvent       = user32.NewProc("keybd_event")
	pBringToTop       = user32.NewProc("BringWindowToTop")
	pGetForeground    = user32.NewProc("GetForegroundWindow")
	pFlashWindow      = user32.NewProc("FlashWindow")
	pGetWinThreadPid  = user32.NewProc("GetWindowThreadProcessId")
	pAttachThread     = user32.NewProc("AttachThreadInput")
	pSetWindowPos     = user32.NewProc("SetWindowPos")
	pSwitchToThis     = user32.NewProc("SwitchToThisWindow")
	pSetFocus         = user32.NewProc("SetFocus")
	pSetActive        = user32.NewProc("SetActiveWindow")
	pIsZoomed         = user32.NewProc("IsZoomed")
	kernel32          = syscall.NewLazyDLL("kernel32.dll")
	pGetCurThreadId   = kernel32.NewProc("GetCurrentThreadId")
)

const swRestore = 9

// חלון כתביא שכבר פתוח (חלון יישום: הכותרת היא רק שם המסמך, בלי "Microsoft Edge"/"Google Chrome" כמו בלשונית רגילה)
func findAppWindow() uintptr {
	if ackWindow != 0 {
		if v, _, _ := pIsWindowVisible.Call(ackWindow); v != 0 {
			return ackWindow
		}
	}
	for _, h := range appWindows() {
		t := winText(h, pGetWindowTextW)
		// רק חלון של כתביא עצמה – הכותרת שהתוכנה קובעת היא "<שם> – כתביא" (ואולי ‎·<id> לרגע אחרי קבלת קובץ)
		if strings.Contains(t, "Microsoft") || strings.Contains(t, "Google Chrome") || !isAppTitle(t) {
			continue
		}
		return h
	}
	// כותרת בשלב מעבר (למשל בזמן פתיחת הקובץ) – כל חלון יישום שיש בכותרתו "כתביא"
	for _, h := range appWindows() {
		if t := winText(h, pGetWindowTextW); !strings.Contains(t, "Microsoft") && !strings.Contains(t, "Google Chrome") {
			return h
		}
	}
	return 0
}

func isAppTitle(t string) bool {
	if i := strings.LastIndex(t, " ·"); i >= 0 {
		t = t[:i]
	}
	return strings.HasSuffix(t, " – כתביא")
}

// waitAck: מחכה שאחד מחלונות כתביא יציג ‎·<id> בכותרת (ראו app/startup.js › ackOpen)
// ackWindow = החלון שהציג את האישור. אחרי האישור הכותרת משתנה (שם הקובץ החדש), ולכן החיפוש לפי כותרת
// נכשל ("focus: no Ktavya window found" ביומן של 3.17) – מביאים לחזית את החלון הזה עצמו.
var ackWindow uintptr

func waitAck(id string, d time.Duration) bool {
	end := time.Now().Add(d)
	for time.Now().Before(end) {
		for _, h := range appWindows() {
			if strings.HasSuffix(winText(h, pGetWindowTextW), " ·"+id) {
				ackWindow = h
				return true
			}
		}
		time.Sleep(150 * time.Millisecond)
	}
	return false
}

// מביא את החלון לקדמה במקום ובגודל שבו היה (ממוזער – משוחזר)
func focusWindow(h uintptr) {
	if h == 0 {
		// מה יש על המסך (לאבחון): כל חלונות Chrome/Edge הגלויים והכותרות שלהם
		var titles []string
		cb := syscall.NewCallback(func(w, _ uintptr) uintptr {
			if v, _, _ := pIsWindowVisible.Call(w); v != 0 && strings.HasPrefix(winText(w, pGetClassNameW), "Chrome_WidgetWin") {
				titles = append(titles, strconv.Quote(winText(w, pGetWindowTextW)))
			}
			return 1
		})
		pEnumWindows.Call(cb, 0)
		launchLog("focus: no Ktavya window found; chrome windows=" + strings.Join(titles, ","))
		return
	}
	if v, _, _ := pIsIconic.Call(h); v != 0 {
		pShowWindow.Call(h, swRestore)
	}
	pAllowSetFg.Call(uintptr(0xFFFFFFFF))
	isFg := func() bool { fg, _, _ := pGetForeground.Call(); return fg == h }
	// 1. הדרך הרגילה + לחיצה מדומה על Alt (משחררת את חסימת החלון הקדמי)
	pKeybdEvent.Call(0x12, 0, 0, 0)
	pKeybdEvent.Call(0x12, 0, 2, 0)
	pBringToTop.Call(h)
	pSetForegroundWin.Call(h)
	if isFg() {
		launchLog("focus: ok (SetForegroundWindow)")
		return
	}
	// 2. חיבור הקלט לחלון שבחזית עכשיו (AttachThreadInput) – אז Windows מרשה להעביר את החזית
	fg, _, _ := pGetForeground.Call()
	fgThread, _, _ := pGetWinThreadPid.Call(fg, 0)
	me, _, _ := pGetCurThreadId.Call()
	target, _, _ := pGetWinThreadPid.Call(h, 0)
	if fgThread != 0 {
		pAttachThread.Call(me, fgThread, 1)
		pAttachThread.Call(target, fgThread, 1)
	}
	const swpNoMove, swpNoSize, swpShow = 0x2, 0x1, 0x40
	topmost, notopmost := ^uintptr(0), ^uintptr(1) // HWND_TOPMOST = -1, HWND_NOTOPMOST = -2
	pSetWindowPos.Call(h, topmost, 0, 0, 0, 0, swpNoMove|swpNoSize|swpShow)
	pSetWindowPos.Call(h, notopmost, 0, 0, 0, 0, swpNoMove|swpNoSize|swpShow)
	pBringToTop.Call(h)
	pSetForegroundWin.Call(h)
	pSetActive.Call(h)
	pSetFocus.Call(h)
	if fgThread != 0 {
		pAttachThread.Call(me, fgThread, 0)
		pAttachThread.Call(target, fgThread, 0)
	}
	if isFg() {
		launchLog("focus: ok (AttachThreadInput)")
		return
	}
	// 3. SwitchToThisWindow – מה ש־Alt+Tab עושה
	pSwitchToThis.Call(h, 1)
	time.Sleep(200 * time.Millisecond)
	if isFg() {
		launchLog("focus: ok (SwitchToThisWindow)")
		return
	}
	pFlashWindow.Call(h, 1)
	launchLog("focus: FAILED, window flashed; foreground=" + winText(fg, pGetWindowTextW))
}

const swMaximize = 3

func winText(h uintptr, proc *syscall.LazyProc) string {
	buf := make([]uint16, 512)
	n, _, _ := proc.Call(h, uintptr(unsafe.Pointer(&buf[0])), uintptr(len(buf)))
	return syscall.UTF16ToString(buf[:n])
}

// appWindows מחזיר את החלונות הגלויים של כתביא
func appWindows() []uintptr {
	var out []uintptr
	cb := syscall.NewCallback(func(h, _ uintptr) uintptr {
		if v, _, _ := pIsWindowVisible.Call(h); v != 0 &&
			strings.HasPrefix(winText(h, pGetClassNameW), "Chrome_WidgetWin") &&
			strings.Contains(winText(h, pGetWindowTextW), "כתביא") {
			out = append(out, h)
		}
		return 1
	})
	pEnumWindows.Call(cb, 0)
	return out
}

func snapshotWindows() map[uintptr]bool {
	m := map[uintptr]bool{}
	for _, h := range appWindows() {
		m[h] = true
	}
	return m
}

func maximizeNew(before map[uintptr]bool) {
	deadline := time.Now().Add(40 * time.Second)
	for time.Now().Before(deadline) {
		time.Sleep(150 * time.Millisecond)
		for _, h := range appWindows() {
			if !before[h] {
				pShowWindow.Call(h, swMaximize)
				pSetForegroundWin.Call(h)
				// Edge מחזיר לפעמים את הגודל השמור של החלון רגע אחרי ההגדלה – בודקים עוד 3 שניות ומגדילים שוב
				again := 0
				for end := time.Now().Add(3 * time.Second); time.Now().Before(end); time.Sleep(200 * time.Millisecond) {
					if z, _, _ := pIsZoomed.Call(h); z == 0 {
						pShowWindow.Call(h, swMaximize)
						again++
					}
				}
				z, _, _ := pIsZoomed.Call(h)
				launchLog(fmt.Sprintf("maximize: window=%#x zoomed=%v again=%d", h, z != 0, again))
				return
			}
		}
	}
	launchLog("maximize: no new Ktavya window within 40s")
}

func winTitle(h uintptr) string {
	if h == 0 {
		return ""
	}
	return winText(h, pGetWindowTextW)
}
