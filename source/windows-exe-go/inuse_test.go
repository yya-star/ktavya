package main

import (
	"encoding/binary"
	"os"
	"path/filepath"
	"testing"
	"unicode/utf16"
)

func ownerFile(name string) []byte {
	b := make([]byte, 162)
	u := utf16.Encode([]rune(name))
	b[0] = byte(len(u))
	binary.LittleEndian.PutUint16(b[54:], uint16(len(u)))
	for i, c := range u {
		binary.LittleEndian.PutUint16(b[56+2*i:], c)
	}
	return b
}

func TestWordOwner(t *testing.T) {
	dir := t.TempDir()
	for file, owner := range map[string]string{
		"מסמך ארוך.docx": "~$מך ארוך.docx",
		"abcdefg.docx":   "~$bcdefg.docx",
		"אב.docx":        "~$אב.docx",
	} {
		doc := filepath.Join(dir, file)
		if _, found := wordOwner(doc); found {
			t.Fatal("owner before it exists", file)
		}
		if err := os.WriteFile(filepath.Join(dir, owner), ownerFile("משתמש אחר"), 0600); err != nil {
			t.Fatal(err)
		}
		if name, found := wordOwner(doc); !found || name != "משתמש אחר" {
			t.Fatalf("%s: %q %v", file, name, found)
		}
	}
	for _, bad := range [][]byte{nil, make([]byte, 54), make([]byte, 162), append(make([]byte, 54), 50, 0, 'a', 0)} {
		if name := ownerName(bad); name != "" {
			t.Fatalf("name from a broken file: %q", name)
		}
	}
}
