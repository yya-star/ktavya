//go:build windows

package main

import (
	"os"
	"path/filepath"
	"syscall"
	"unsafe"
)

var replaceFileW = syscall.NewLazyDLL("kernel32.dll").NewProc("ReplaceFileW")

// The backup is the actual displaced file, including a write that landed
// between the final comparison and ReplaceFileW. Never overwrite it on retry.
func replaceDocument(tmp, path, expected string) error {
	dir, err := os.MkdirTemp(filepath.Dir(path), "Roshem-Recovery-")
	if err != nil {
		return err
	}
	defer os.Remove(dir) // only removes an empty recovery directory
	backup := filepath.Join(dir, filepath.Base(path))
	dest, err := syscall.UTF16PtrFromString(path)
	if err != nil {
		return err
	}
	src, err := syscall.UTF16PtrFromString(tmp)
	if err != nil {
		return err
	}
	prev, err := syscall.UTF16PtrFromString(backup)
	if err != nil {
		return err
	}
	ok, _, callErr := replaceFileW.Call(uintptr(unsafe.Pointer(dest)), uintptr(unsafe.Pointer(src)), uintptr(unsafe.Pointer(prev)), 0, 0, 0)
	if ok == 0 {
		if _, statErr := os.Lstat(backup); !os.IsNotExist(statErr) {
			return &recoveryError{backup, callErr}
		}
		return callErr
	}
	if err := verifyExpected(backup, expected); err != nil {
		return &recoveryError{backup, err}
	}
	if err := os.Remove(backup); err != nil {
		return &recoveryError{backup, err}
	}
	return nil
}
