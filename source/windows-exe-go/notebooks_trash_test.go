package main

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestNotebookTrash(t *testing.T) {
	b := newNotebookBench(t)
	dir, bin := t.TempDir(), t.TempDir()
	root := filepath.Join(dir, "מחברת")
	page := put(t, filepath.Join(root, "א", "דף.docx"), "תוכן")
	old := time.Now().Add(-48 * time.Hour).Truncate(time.Second)
	os.Chtimes(page, old, old)
	b.pick(root)
	b.want(200, "pick", q{})
	real := recycleFile
	t.Cleanup(func() { recycleFile = real })

	// אין סל, או שהמשתמש ביטל: הקובץ נשאר, ולא נשאר עותק
	for _, e := range []error{errNoBin, errStays} {
		recycleFile = func(string) error { return e }
		b.want(422, "trash", q{"path": page})
	}
	recycleFile = func(string) error { return nil } // נראה שהצליח, אבל הקובץ במקומו
	b.want(422, "trash", q{"path": page})
	if left, _ := os.ReadDir(filepath.Join(b.s.data, "undo")); content(page) != "תוכן" || len(left) != 0 {
		t.Fatal("a failed delete changed something")
	}
	recycleFile = func(p string) error { return os.Rename(p, filepath.Join(bin, filepath.Base(p))) }
	token := b.want(200, "trash", q{"path": page})["token"].(string)
	if content(page) != "אין" || content(filepath.Join(bin, "דף.docx")) != "תוכן" {
		t.Fatal("not in the bin")
	}
	b.want(400, "restore", q{"token": "אחר"})
	// בינתיים נוצר שם קובץ אחר
	put(t, page, "חדש")
	got := b.want(200, "restore", q{"token": token})
	back := got["path"].(string)
	if content(page) != "חדש" || content(back) != "תוכן" {
		t.Fatal(got)
	}
	if st, _ := os.Stat(back); !st.ModTime().Equal(old) {
		t.Fatal("time", st.ModTime())
	}
	b.want(400, "restore", q{"token": token})
	// נשמרים רק העותקים האחרונים
	for i := 0; i < undoKept+3; i++ {
		b.want(200, "trash", q{"path": put(t, filepath.Join(root, "הרבה.docx"), "x")})
	}
	if left, _ := os.ReadDir(filepath.Join(b.s.data, "undo")); len(left) != undoKept {
		t.Fatal(len(left))
	}
}

// רק דף שבתיקיית המחברת נמחק: לא קובץ מקושר, ולא מה שמחוץ לה גם דרך קישור תיקייה ו־".."
func TestNotebookTrashAccess(t *testing.T) {
	b := newNotebookBench(t)
	dir := t.TempDir()
	root := filepath.Join(dir, "מחברת")
	put(t, filepath.Join(root, "א", "דף.docx"), "1")
	other := put(t, filepath.Join(root, "א", "תמונה.png"), "3")
	out := put(t, filepath.Join(dir, "בחוץ", "סוד.docx"), "2")
	linkFolder(t, filepath.Join(root, "קישור"), filepath.Dir(out))
	real := recycleFile
	t.Cleanup(func() { recycleFile = real })
	recycleFile = os.Remove
	b.pick(root)
	b.want(200, "pick", q{})
	b.pick(out)
	b.want(200, "pick-file", q{})
	for _, p := range []string{out, other, root, filepath.Join(root, "א"), filepath.Join(root, "קישור", "סוד.docx"), root + "/א/../../בחוץ/סוד.docx"} {
		b.want(403, "trash", q{"path": p})
	}
	if content(out) != "2" || content(other) != "3" {
		t.Fatal("deleted")
	}
}
