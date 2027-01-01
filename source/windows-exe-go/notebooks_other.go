//go:build !windows

package main

import (
	"errors"
	"io/fs"
	"os"
	"path/filepath"
)

// מחוץ ל־Windows רצות רק הבדיקות: מה שהמשתמש היה בוחר כתוב בקובץ
func pickInWindow(bool, string) (string, error) {
	b, err := os.ReadFile(os.Getenv("KTAVYA_TEST_PICK"))
	return string(b), err
}

func recycle(p string) error {
	bin := os.Getenv("KTAVYA_TEST_BIN")
	if bin == "" {
		return errNoBin
	}
	return os.Rename(p, filepath.Join(bin, filepath.Base(p)))
}

func moveNew(from, to string) error {
	err := os.Link(from, to)
	if errors.Is(err, fs.ErrExist) {
		return errExists
	}
	if err != nil {
		return err
	}
	return os.Remove(from)
}

func documentsDir() (string, error) { return os.UserHomeDir() }
func hideFile(string)               {}
