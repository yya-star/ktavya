//go:build !windows

package main

import (
	"os"
)

// מחוץ ל־Windows רצות רק הבדיקות: מה שהמשתמש היה בוחר כתוב בקובץ
func pickInWindow(bool, string) (string, error) {
	b, err := os.ReadFile(os.Getenv("KTAVYA_TEST_PICK"))
	return string(b), err
}

func documentsDir() (string, error) { return os.UserHomeDir() }
func hideFile(string)               {}
