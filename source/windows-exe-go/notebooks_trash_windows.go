package main

import (
	"path/filepath"
	"runtime"
	"syscall"
	"unsafe"
)

var (
	shFileOperation = shell32.NewProc("SHFileOperationW")
	getDriveType    = syscall.NewLazyDLL("kernel32.dll").NewProc("GetDriveTypeW")
)

type shFileOp struct {
	hwnd     uintptr
	what     uint32
	from, to *uint16
	flags    uint16
	aborted  int32
	names    uintptr
	title    *uint16
}

// בכונן רשת ובכונן נשלף אין סל מיחזור, ו־Windows היה מוחק משם לתמיד
func hasBin(p string) bool {
	vol := filepath.VolumeName(p)
	if len(vol) != 2 {
		return false
	}
	root, err := syscall.UTF16PtrFromString(vol + `\`)
	if err != nil {
		return false
	}
	const fixed = 3
	t, _, _ := getDriveType.Call(uintptr(unsafe.Pointer(root)))
	return t == fixed
}

func recycle(p string) error {
	if !hasBin(p) {
		return errNoBin
	}
	from, err := syscall.UTF16FromString(p)
	if err != nil {
		return err
	}
	from = append(from, 0) // רשימה של קבצים מסתיימת בשני אפסים
	const (
		remove     = 3
		silent     = 0x4
		noConfirm  = 0x10
		allowUndo  = 0x40
		noErrors   = 0x400
		warnIfLost = 0x4000 // אם הקובץ לא נכנס לסל, Windows שואל לפני מחיקה לתמיד
	)
	return inShell(func() error {
		hwnd, _, _ := getForeground.Call()
		op := shFileOp{hwnd: hwnd, what: remove, from: &from[0], flags: silent | noConfirm | allowUndo | noErrors | warnIfLost}
		code, _, _ := shFileOperation.Call(uintptr(unsafe.Pointer(&op)))
		runtime.KeepAlive(from)
		if code == 32 || code == 33 {
			return syscall.Errno(code)
		}
		if code != 0 || op.aborted != 0 {
			return errStays
		}
		return nil
	})
}
