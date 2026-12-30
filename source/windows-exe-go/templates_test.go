package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestSharedTemplates(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "templates")
	if list, _, exists, err := readTemplates(dir); err != nil || exists || len(list) != 0 {
		t.Fatal("missing folder", list, exists, err)
	}
	text := `{"kind":"ktav-layout","id":"abc-1","name":"x"}`
	if err := saveTemplate(dir, "abc-1", "ספר: א/ב", text); err != nil {
		t.Fatal(err)
	}
	if err := saveTemplate(dir, "abc-1", "שם חדש", text); err != nil {
		t.Fatal(err)
	}
	files, _ := os.ReadDir(dir)
	if len(files) != 1 || files[0].Name() != "שם חדש-abc-1.ktlayout" {
		t.Fatal("rename", files)
	}
	for _, bad := range [][2]string{{"../x", text}, {"other", text}, {"abc-1", `{"id":"abc-1"}`}, {"abc-1", "{"}} {
		if saveTemplate(dir, bad[0], "x", bad[1]) == nil {
			t.Error("accepted", bad)
		}
	}
	os.WriteFile(filepath.Join(dir, "broken.ktlayout"), []byte("{"), 0644)
	os.WriteFile(filepath.Join(dir, "other-abc-2.ktlayout"), []byte("\ufeff"+`{"kind":"ktav-layout","id":"abc-2"}`), 0644)
	list, unread, exists, err := readTemplates(dir)
	if err != nil || !exists || unread != 1 || len(list) != 2 {
		t.Fatal(list, unread, exists, err)
	}
	if err := deleteTemplate(dir, "abc-2"); err != nil {
		t.Fatal(err)
	}
	if list, _, _, _ := readTemplates(dir); len(list) != 1 || list[0].id != "abc-1" {
		t.Fatal("delete", list)
	}
}

func TestTemplatesFolder(t *testing.T) {
	base := t.TempDir()
	t.Setenv("LOCALAPPDATA", base)
	if got := (&server{home: filepath.Join(base, "Ktavya")}).templatesDir(); got != filepath.Join(base, "Roshem", "templates") {
		t.Error("shared", got)
	}
	if got := (&server{home: filepath.Join(base, "Other")}).templatesDir(); got != filepath.Join(base, "Other", "templates") {
		t.Error("private", got)
	}
}
