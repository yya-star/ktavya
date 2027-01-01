package main

import (
	"errors"
	"io"
	"os"
	"syscall"
	"time"
)

const (
	accessDelete      = 0x00010000
	flagDeleteOnClose = 0x04000000
	shareAll          = syscall.FILE_SHARE_READ | syscall.FILE_SHARE_WRITE | syscall.FILE_SHARE_DELETE
)

func openWin(p string, access, share, create, flags uint32) (syscall.Handle, error) {
	name, err := syscall.UTF16PtrFromString(p)
	if err != nil {
		return syscall.InvalidHandle, err
	}
	return syscall.CreateFile(name, access, share, nil, create, flags, 0)
}

func sharingErr(err error) bool {
	var en syscall.Errno
	return errors.As(err, &en) && (en == 32 || en == 33)
}

// lockedElsewhere: תוכנה אחרת מחזיקה את הקובץ ולא מרשה לכתוב בו. קובץ לקריאה בלבד אינו נחשב.
// אנטי־וירוס ואינדקס החיפוש מחזיקים קובץ לרגע, ולכן נעילה נקבעת רק אחרי כמה ניסיונות
func lockedElsewhere(p string) bool {
	for i := 0; ; i++ {
		h, err := openWin(p, syscall.GENERIC_WRITE, shareAll, syscall.OPEN_EXISTING, syscall.FILE_ATTRIBUTE_NORMAL)
		if err == nil {
			syscall.CloseHandle(h)
			return false
		}
		if !sharingErr(err) {
			return false
		}
		if i == 4 {
			return true
		}
		time.Sleep(60 * time.Millisecond)
	}
}

// readShared קוראת גם קובץ שמוחזק למחיקה בסגירה, ולא יותר מ־4KB
func readShared(p string) ([]byte, error) {
	h, err := openWin(p, syscall.GENERIC_READ, shareAll, syscall.OPEN_EXISTING, syscall.FILE_ATTRIBUTE_NORMAL)
	if err != nil {
		return nil, err
	}
	f := os.NewFile(uintptr(h), p)
	defer f.Close()
	return io.ReadAll(io.LimitReader(f, 4096))
}

// markHeld: סימן שאף אחד לא מחזיק נשאר אחרי הפסקת חשמל או ניתוק מהרשת, ואינו נחשב
func markHeld(p string) bool {
	h, err := openWin(p, syscall.GENERIC_READ, 0, syscall.OPEN_EXISTING, syscall.FILE_ATTRIBUTE_NORMAL)
	if err == nil {
		syscall.CloseHandle(h)
		return false
	}
	return sharingErr(err)
}

func holdMark(p string, text []byte) (io.Closer, error) {
	create := func() (syscall.Handle, error) {
		return openWin(p, syscall.GENERIC_READ|syscall.GENERIC_WRITE|accessDelete, syscall.FILE_SHARE_READ,
			syscall.CREATE_NEW, syscall.FILE_ATTRIBUTE_HIDDEN|flagDeleteOnClose)
	}
	h, err := create()
	if errors.Is(err, os.ErrExist) && !markHeld(p) {
		os.Remove(p)
		h, err = create()
	}
	if err != nil {
		return nil, err
	}
	f := os.NewFile(uintptr(h), p)
	if _, err := f.Write(text); err != nil {
		f.Close()
		return nil, err
	}
	return f, nil
}
