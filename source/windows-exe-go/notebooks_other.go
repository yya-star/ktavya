//go:build !windows

package main

import (
	"errors"
	"io/fs"
	"os"
)

// מחוץ ל־Windows רצות רק הבדיקות: מה שהמשתמש היה בוחר כתוב בקובץ
func pickInWindow(bool, string) (string, error) {
	b, err := os.ReadFile(os.Getenv("KTAVYA_TEST_PICK"))
	return string(b), err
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
