package main

import (
	"os"
	"path/filepath"
	"testing"
)

// סל המיחזור האמיתי: הקובץ יורד מהתיקייה, ולא נמחק כשהוא מוחזק בתוכנה אחרת
func TestRecycle(t *testing.T) {
	p := put(t, filepath.Join(t.TempDir(), "דף של בדיקה.docx"), "x")
	h, err := openWin(p, 0x80000000, 1, 3, 0x80) // קריאה, ומרשה לאחרים רק לקרוא
	if err != nil {
		t.Fatal(err)
	}
	f := os.NewFile(uintptr(h), p)
	if err := recycle(p); err == nil || content(p) != "x" {
		t.Fatal("recycled a file in use", err)
	}
	f.Close()
	if err := recycle(p); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Lstat(p); err == nil {
		t.Fatal("still there")
	}
	if recycle(`\\server\share\x.docx`) != errNoBin {
		t.Fatal("no bin on a network path")
	}
}
