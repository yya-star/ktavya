package main

// 2.4: חלון התוכנה נפתח על כל המסך.
// הדגל --start-maximized עובד רק כש־Edge/Chrome לא פועל כבר ברקע (ב־Edge "האצת הפעלה" משאירה אותו פועל),
// ולכן המפעיל מחכה לחלון החדש של כתביא (כותרת שמכילה "כתביא", מחלקה Chrome_WidgetWin_1) ומגדיל אותו.
// חלונות כתביא שהיו פתוחים לפני ההפעלה לא נוגעים בהם.

import (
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
)

const swRestore = 9

// 2.9: חלון כתביא שכבר פתוח (חלון יישום: הכותרת היא רק שם המסמך, בלי "Microsoft Edge"/"Google Chrome" כמו בלשונית רגילה)
func findAppWindow() uintptr {
	for _, h := range appWindows() {
		t := winText(h, pGetWindowTextW)
		// 2.11: רק חלון של כתביא עצמה – הכותרת שהתוכנה קובעת היא "<שם> – כתביא" (ואולי ‎·<id> לרגע אחרי קבלת קובץ)
		if strings.Contains(t, "Microsoft") || strings.Contains(t, "Google Chrome") || !isAppTitle(t) {
			continue
		}
		return h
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
func waitAck(id string, d time.Duration) bool {
	end := time.Now().Add(d)
	for time.Now().Before(end) {
		for _, h := range appWindows() {
			if strings.HasSuffix(winText(h, pGetWindowTextW), " ·"+id) {
				return true
			}
		}
		time.Sleep(150 * time.Millisecond)
	}
	return false
}

// מביא את החלון לקדמה במקום ובגודל שבו היה (ממוזער – משוחזר)
func focusWindow(h uintptr) {
	if v, _, _ := pIsIconic.Call(h); v != 0 {
		pShowWindow.Call(h, swRestore)
	}
	pAllowSetFg.Call(uintptr(0xFFFFFFFF))
	pSetForegroundWin.Call(h)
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
	deadline := time.Now().Add(20 * time.Second)
	for time.Now().Before(deadline) {
		time.Sleep(150 * time.Millisecond)
		for _, h := range appWindows() {
			if !before[h] {
				pShowWindow.Call(h, swMaximize)
				pSetForegroundWin.Call(h)
				return
			}
		}
	}
}
