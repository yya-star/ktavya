package main

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"runtime"
	"syscall"
	"unsafe"
)

var (
	shell32          = syscall.NewLazyDLL("shell32.dll")
	ole32            = syscall.NewLazyDLL("ole32.dll")
	shGetFolderPath  = shell32.NewProc("SHGetFolderPathW")
	coInitialize     = ole32.NewProc("CoInitializeEx")
	coUninitialize   = ole32.NewProc("CoUninitialize")
	coCreateInstance = ole32.NewProc("CoCreateInstance")
	coTaskMemFree    = ole32.NewProc("CoTaskMemFree")
	getForeground    = syscall.NewLazyDLL("user32.dll").NewProc("GetForegroundWindow")
)

// inShell מריצה על חוט אחד עם COM, כמו שחלונות הבחירה של Windows דורשים
func inShell(run func() error) error {
	done := make(chan error, 1)
	go func() {
		runtime.LockOSThread()
		defer runtime.UnlockOSThread()
		const apartment, noOLE1 = 2, 4
		if hr, _, _ := coInitialize.Call(0, apartment|noOLE1); int32(hr) < 0 {
			done <- fmt.Errorf("COM: %#x", uint32(hr))
			return
		}
		defer coUninitialize.Call()
		done <- run()
	}()
	return <-done
}

type guid struct {
	a    uint32
	b, c uint16
	d    [8]byte
}

var (
	clsidOpenDialog = guid{0xDC1C5A9C, 0xE88A, 0x4DDE, [8]byte{0xA5, 0xA1, 0x60, 0xF8, 0x2A, 0x20, 0xAE, 0xF7}}
	iidOpenDialog   = guid{0xD57C7288, 0xD4AD, 0x4768, [8]byte{0xBE, 0x02, 0x9D, 0x96, 0x95, 0x32, 0xD9, 0x60}}
)

// מקום הפונקציה בטבלה של IFileOpenDialog ושל IShellItem
const (
	comRelease     = 2
	dlgShow        = 3
	dlgSetTypes    = 4
	dlgSetOptions  = 9
	dlgGetOptions  = 10
	dlgSetTitle    = 17
	dlgGetResult   = 20
	itemGetName    = 5
	pickFolders    = 0x20
	onDisk         = 0x40
	mustExist      = 0x1000
	nameOnDisk     = 0x80058000
	userCancelled  = 0x800704C7
	inprocComplete = 1
)

type comObject struct{ table *[32]uintptr }

func (o *comObject) call(method int, args ...uintptr) error {
	hr, _, _ := syscall.SyscallN(o.table[method], append([]uintptr{uintptr(unsafe.Pointer(o))}, args...)...)
	if int32(hr) < 0 {
		return comError(uint32(hr))
	}
	return nil
}

type comError uint32

func (e comError) Error() string { return fmt.Sprintf("Windows: %#x", uint32(e)) }

type filterSpec struct{ name, pattern *uint16 }

// openDialog יוצרת את החלון בלי להציג אותו
func openDialog(folder bool, title string) (*comObject, error) {
	var dlg *comObject
	hr, _, _ := coCreateInstance.Call(uintptr(unsafe.Pointer(&clsidOpenDialog)), 0, inprocComplete,
		uintptr(unsafe.Pointer(&iidOpenDialog)), uintptr(unsafe.Pointer(&dlg)))
	if int32(hr) < 0 || dlg == nil {
		return nil, comError(uint32(hr))
	}
	var options uint32
	err := dlg.call(dlgGetOptions, uintptr(unsafe.Pointer(&options)))
	options |= onDisk | mustExist
	if folder {
		options = options&^mustExist | pickFolders
	}
	if err == nil {
		err = dlg.call(dlgSetOptions, uintptr(options))
	}
	if t, e := syscall.UTF16PtrFromString(title); err == nil && e == nil {
		err = dlg.call(dlgSetTitle, uintptr(unsafe.Pointer(t)))
	}
	if err == nil && !folder {
		name, _ := syscall.UTF16PtrFromString("מסמכי Word ורושם")
		pattern, _ := syscall.UTF16PtrFromString("*.docx;*.ktav")
		types := []filterSpec{{name, pattern}}
		err = dlg.call(dlgSetTypes, 1, uintptr(unsafe.Pointer(&types[0])))
		runtime.KeepAlive(types)
	}
	if err != nil {
		dlg.call(comRelease)
		return nil, err
	}
	return dlg, nil
}

// pickInWindow: נתיב ריק – המשתמש ביטל
func pickInWindow(folder bool, title string) (picked string, err error) {
	// בבדיקות אוטומטיות אין מי שיבחר בחלון
	if f := os.Getenv("KTAVYA_TEST_PICK"); f != "" {
		b, err := os.ReadFile(f)
		return string(b), err
	}
	err = inShell(func() error {
		dlg, err := openDialog(folder, title)
		if err != nil {
			return err
		}
		defer dlg.call(comRelease)
		hwnd, _, _ := getForeground.Call() // בלי חלון־אב הוא היה נפתח מאחורי רושם
		if err := dlg.call(dlgShow, hwnd); err != nil {
			if err == comError(userCancelled) {
				return nil
			}
			return err
		}
		var item *comObject
		if err := dlg.call(dlgGetResult, uintptr(unsafe.Pointer(&item))); err != nil {
			return err
		}
		defer item.call(comRelease)
		var name *uint16
		if err := item.call(itemGetName, nameOnDisk, uintptr(unsafe.Pointer(&name))); err != nil {
			return err
		}
		defer coTaskMemFree.Call(uintptr(unsafe.Pointer(name)))
		picked = syscall.UTF16ToString(unsafe.Slice(name, wideLen(name)))
		return nil
	})
	return picked, err
}

func wideLen(p *uint16) int {
	n := 0
	for *(*uint16)(unsafe.Add(unsafe.Pointer(p), n*2)) != 0 {
		n++
	}
	return n
}

// moveNew: MoveFile לא דורסת קובץ קיים, ומעבירה גם בין כוננים
func moveNew(from, to string) error {
	a, err := syscall.UTF16PtrFromString(from)
	if err != nil {
		return err
	}
	b, err := syscall.UTF16PtrFromString(to)
	if err != nil {
		return err
	}
	err = syscall.MoveFile(a, b)
	if errors.Is(err, fs.ErrExist) {
		return errExists
	}
	return err
}

func documentsDir() (string, error) {
	const personal = 5
	buf := make([]uint16, syscall.MAX_PATH)
	hr, _, _ := shGetFolderPath.Call(0, personal, 0, 0, uintptr(unsafe.Pointer(&buf[0])))
	if int32(hr) < 0 || buf[0] == 0 {
		return "", comError(uint32(hr))
	}
	return syscall.UTF16ToString(buf), nil
}

func hideFile(p string) {
	if name, err := syscall.UTF16PtrFromString(p); err == nil {
		syscall.SetFileAttributes(name, syscall.FILE_ATTRIBUTE_HIDDEN)
	}
}
