package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestUserItems(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "searches")
	if list, _, err := readItems(dir); err != nil || len(list) != 0 {
		t.Fatal("missing folder", list, err)
	}
	item := func(id, name, find string) string {
		return `{"format":"roshem-item","v":1,"kind":"search","id":"` + id + `","name":"` + name + `","data":{"find":"` + find + `"}}`
	}
	names := func() (out string) {
		entries, _ := os.ReadDir(dir)
		for _, e := range entries {
			out += e.Name() + ";"
		}
		return
	}
	one := item("s1", "ענף: א/ב", "ענף")
	file, err := saveItem(dir, "search", "", "", one)
	if err != nil || names() != "ענף א ב-s1.json;" {
		t.Fatal("new", file, err, names())
	}
	if _, err := saveItem(dir, "search", "", "", one); err != errChanged {
		t.Fatal("a new item over an existing file", err)
	}

	// תוכנה אחרת שינתה את הקובץ: לא דורסים ולא מוחקים
	other := item("s1", "ענף: א/ב", "עלה")
	os.WriteFile(filepath.Join(dir, file), []byte(other), 0644)
	for _, stamp := range []string{stampOf([]byte(one)), ""} {
		if _, err := saveItem(dir, "search", file, stamp, item("s1", "ענף: א/ב", "אבן")); err != errChanged {
			t.Fatal("same name", err)
		}
		if _, err := saveItem(dir, "search", file, stamp, item("s1", "אחר", "אבן")); err != errChanged {
			t.Fatal("new name", err)
		}
		if err := deleteItem(dir, file, stamp); err != errChanged {
			t.Fatal("delete", err)
		}
	}
	list, _, _ := readItems(dir)
	if len(list) != 1 || list[0].Text != other || list[0].Stamp != stampOf([]byte(other)) {
		t.Fatal("the other change is kept", list)
	}

	// עדכון ושם חדש
	if _, err := saveItem(dir, "search", file, list[0].Stamp, one); err != nil {
		t.Fatal(err)
	}
	renamed, err := saveItem(dir, "search", file, stampOf([]byte(one)), item("s1", "עלה", "ענף"))
	if err != nil || names() != "עלה-s1.json;" {
		t.Fatal("rename", err, names())
	}

	for _, bad := range []string{"", "{", `{"format":"x","kind":"search","id":"a"}`, item("../a", "x", "y"), `{"format":"roshem-item","kind":"replacements","id":"a"}`} {
		if _, err := saveItem(dir, "search", "", "", bad); err != errItemBad {
			t.Error("accepted", bad, err)
		}
	}
	outside := filepath.Join(filepath.Dir(dir), "x.json")
	os.WriteFile(outside, []byte("{}"), 0644)
	for _, f := range []string{"../x.json", outside, `..\x.json`, "", "a.txt", "x.json:a.json"} {
		if err := deleteItem(dir, f, stampOf([]byte("{}"))); err != errItemBad {
			t.Error("path", f, err)
		}
	}

	// קובץ גדול נשאר ונספר, וקובץ פגום נמסר לעורך
	os.WriteFile(filepath.Join(dir, "big.json"), make([]byte, itemMaxBytes+1), 0644)
	os.WriteFile(filepath.Join(dir, "broken.json"), []byte("{"), 0644)
	if list, unread, err := readItems(dir); err != nil || len(list) != 2 || unread != 1 {
		t.Fatal(len(list), unread, err)
	}
	list, _, _ = readItems(dir)
	for _, f := range list {
		if f.File == renamed {
			if err := deleteItem(dir, f.File, f.Stamp); err != nil {
				t.Fatal(err)
			}
		}
	}
	if names() != "big.json;broken.json;" {
		t.Fatal("delete", names())
	}
}
