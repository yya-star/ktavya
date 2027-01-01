package main

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestNotebookMovesNeverOverwrite(t *testing.T) {
	b := newNotebookBench(t)
	root := filepath.Join(t.TempDir(), "מחברת")
	one := put(t, filepath.Join(root, "א", "דף.docx"), "ראשון")
	two := put(t, filepath.Join(root, "ב", "דף.docx"), "שני")
	b.pick(root)
	b.want(200, "pick", q{})

	got := b.want(200, "move", q{"root": root, "section": "ב", "path": one})
	if got["name"] != "דף 2.docx" || content(two) != "שני" || content(got["path"].(string)) != "ראשון" || content(one) != "אין" {
		t.Fatal(got)
	}
	// חזרה, כמו בביטול
	if got = b.want(200, "move", q{"root": root, "section": "א", "path": got["path"].(string), "name": "דף.docx"}); content(one) != "ראשון" {
		t.Fatal(got)
	}
	// שינוי שם דרך העברה לאותו מקום; הסיומת לא משתנה
	b.want(400, "move", q{"root": root, "section": "א", "path": one, "name": "דף.ktav"})
	put(t, filepath.Join(root, "א", "דף 2.docx"), "תפוס")
	got = b.want(200, "move", q{"root": root, "section": "א", "path": one, "name": "דף 2.docx"})
	if got["name"] != "דף 2 2.docx" {
		t.Fatal(got)
	}
	b.want(409, "section", q{"root": root, "name": "ב"})
	b.want(409, "rename", q{"root": root, "section": "א", "name": "ב"})
	b.want(200, "rename", q{"root": root, "section": "א", "name": "ג"})
	moved := filepath.Join(root, "ג", "דף 2 2.docx")
	if content(moved) != "ראשון" {
		t.Fatal("section rename lost a page")
	}
	if p, ok := b.s.isAllowed(moved); !ok || p != moved {
		t.Fatal("an open page is not allowed after a rename", p)
	}
	// המחברת עצמה
	to := b.want(200, "rename", q{"root": root, "name": "שם אחר"})["to"].(string)
	b.want(403, "read", q{"root": root})
	b.want(200, "read", q{"root": to})
}

func TestMoveNew(t *testing.T) {
	dir := t.TempDir()
	a, c := put(t, filepath.Join(dir, "א.docx"), "1"), put(t, filepath.Join(dir, "ב.docx"), "2")
	if err := moveNew(a, c); !errors.Is(err, errExists) || content(a) != "1" || content(c) != "2" {
		t.Fatal(err)
	}
	if err := moveNew(a, filepath.Join(dir, "ג.docx")); err != nil || content(a) != "אין" {
		t.Fatal(err)
	}
	if !strings.Contains(freeName(dir, "ב.docx"), "ב 2") {
		t.Fatal(freeName(dir, "ב.docx"))
	}
}

// מה שמחוץ למחברת לא זז, גם לא דרך קישור תיקייה ו־"..", וקובץ מקושר זז רק אחרי שנבחר
func TestNotebookMoveAccess(t *testing.T) {
	b := newNotebookBench(t)
	dir := t.TempDir()
	root := filepath.Join(dir, "מחברת")
	page := put(t, filepath.Join(root, "א", "דף.docx"), "1")
	out := put(t, filepath.Join(dir, "בחוץ", "סוד.docx"), "2")
	linkFolder(t, filepath.Join(root, "קישור"), filepath.Dir(out))
	b.pick(root)
	b.want(200, "pick", q{})
	for _, p := range []string{out, filepath.Join(root, "קישור", "סוד.docx"), root + "/א/../../בחוץ/סוד.docx"} {
		b.want(403, "move", q{"root": root, "section": "א", "path": p})
	}
	for _, section := range []string{"..", "קישור", "../בחוץ", "אין"} {
		b.want(403, "move", q{"root": root, "section": section, "path": page})
		b.want(403, "rename", q{"root": root, "section": section, "name": "x"})
	}
	for _, name := range []string{"../x", "con", ".x", "a/b"} {
		b.want(400, "rename", q{"root": root, "section": "א", "name": name})
		b.want(400, "move", q{"root": root, "section": "א", "path": page, "name": name + ".docx"})
	}
	b.want(403, "rename", q{"root": dir, "name": "x"})
	if content(page) != "1" || content(out) != "2" {
		t.Fatal("moved")
	}
	b.pick(out)
	b.want(200, "pick-file", q{})
	if got := b.want(200, "move", q{"root": root, "section": "א", "path": out}); content(got["path"].(string)) != "2" || content(out) != "אין" {
		t.Fatal(got)
	}
	// ביטול מחזיר את הקובץ למקום שממנו בא, גם מחוץ למחברת, ולא דורס קובץ שנוצר שם בינתיים
	here := filepath.Join(root, "א", "סוד.docx")
	back := b.want(200, "move", q{"root": root, "section": "", "path": here})["token"].(string)
	put(t, here, "חדש")
	b.want(409, "move-back", q{"token": back})
	if content(here) != "חדש" || content(filepath.Join(root, "סוד.docx")) != "2" {
		t.Fatal("undo overwrote a file")
	}
	b.want(400, "move-back", q{"token": back})
	b.want(400, "move-back", q{"token": "x"})
	again := b.want(200, "move", q{"root": root, "section": "", "path": page})["token"].(string)
	if b.want(200, "move-back", q{"token": again}); content(page) != "1" {
		t.Fatal("not back")
	}
}

func TestNotebookMoveWaitsForShortLock(t *testing.T) {
	tries := 0
	act := func(free int, err error) func() error {
		return func() error {
			if tries++; tries >= free {
				return nil
			}
			return err
		}
	}
	if err := patiently(act(3, os.ErrPermission)); err != nil || tries != 3 {
		t.Fatal("a short lock", err, tries)
	}
	tries = 0
	if err := patiently(act(100, os.ErrPermission)); err == nil || tries != 8 {
		t.Fatal("a file in use", err, tries)
	}
	tries = 0
	if err := patiently(act(100, errExists)); err != errExists || tries != 1 {
		t.Fatal("other errors are not retried", err, tries)
	}
}
