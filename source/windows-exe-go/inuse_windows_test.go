package main

import (
	"os"
	"path/filepath"
	"syscall"
	"testing"
)

func TestFileLockedByAnotherProgram(t *testing.T) {
	s, dir := newServer(t.TempDir(), ""), t.TempDir()
	doc := filepath.Join(dir, "מסמך ארוך.docx")
	os.WriteFile(doc, []byte("x"), 0600)
	// קובץ בעלים שנשאר אחרי קריסה, בלי נעילה
	os.WriteFile(filepath.Join(dir, "~$מך ארוך.docx"), ownerFile("משתמש אחר"), 0600)
	if use := s.useOf(doc); use.Busy {
		t.Fatalf("free file: %+v", use)
	}
	h, err := openWin(doc, syscall.GENERIC_READ|syscall.GENERIC_WRITE, syscall.FILE_SHARE_READ, syscall.OPEN_EXISTING, 0)
	if err != nil {
		t.Fatal(err)
	}
	if use := s.useOf(doc); !use.Busy || use.App != "word" || use.By != "משתמש אחר" {
		t.Fatalf("locked file: %+v", use)
	}
	syscall.CloseHandle(h)
	if use := s.useOf(doc); use.Busy {
		t.Fatalf("released file: %+v", use)
	}
	os.Chmod(doc, 0400)
	defer os.Chmod(doc, 0600)
	if use := s.useOf(doc); use.Busy {
		t.Fatalf("read only file: %+v", use)
	}
}

func TestOpenMark(t *testing.T) {
	a, b, dir := newServer(t.TempDir(), ""), newServer(t.TempDir(), ""), t.TempDir()
	doc := filepath.Join(dir, "ספר.ktav")
	os.WriteFile(doc, []byte("x"), 0600)
	a.allow(doc)
	b.allow(doc)
	// סימן שנשאר בלי מי שמחזיק אותו
	os.WriteFile(markPath(doc), []byte("{}"), 0600)
	if use := b.useOf(doc); use.Busy {
		t.Fatalf("stale mark: %+v", use)
	}
	a.hold([]string{doc})
	if use := a.useOf(doc); use.Busy {
		t.Fatalf("own file: %+v", use)
	}
	if use := b.useOf(doc); !use.Busy || use.App != "roshem" || !use.Here || use.By == "" {
		t.Fatalf("open elsewhere: %+v", use)
	}
	b.hold([]string{doc})
	// שמירה, מחיקה ושינוי שם של הקובץ עצמו מותרים
	if err := saveDocument(doc, []byte("y"), ""); err != nil {
		t.Fatal(err)
	}
	a.hold(nil)
	if _, err := os.Stat(markPath(doc)); !os.IsNotExist(err) {
		t.Fatal("the mark was left behind", err)
	}
	if use := b.useOf(doc); use.Busy {
		t.Fatalf("closed elsewhere: %+v", use)
	}
}
