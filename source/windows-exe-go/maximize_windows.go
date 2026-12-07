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
)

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
