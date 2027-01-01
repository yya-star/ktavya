package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io/fs"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

// קישור תיקייה: ב־Windows junction, שלא דורש הרשאה
func linkFolder(t *testing.T, link, target string) {
	t.Helper()
	if runtime.GOOS == "windows" {
		if out, err := exec.Command("cmd", "/c", "mklink", "/J", link, target).CombinedOutput(); err != nil {
			t.Fatalf("junction: %v %s", err, out)
		}
	} else if err := os.Symlink(target, link); err != nil {
		t.Fatal(err)
	}
}

// הסוגים כמו ש־Go נותן אותם ב־Windows: קובץ של OneDrive וקישור תיקייה נראים אותו דבר, עד שבודקים לאן מגיעים
func TestPlainFile(t *testing.T) {
	for _, c := range []struct {
		mode  fs.FileMode
		toDir bool
		want  bool
	}{{0666, false, true}, {fs.ModeIrregular | 0666, false, true}, {fs.ModeIrregular | 0666, true, false}, {fs.ModeSymlink, false, false}, {fs.ModeDir, true, false}, {fs.ModeDir | fs.ModeIrregular, true, false}, {fs.ModeNamedPipe, false, false}} {
		if got := plainFile(c.mode, func() bool { return c.toDir }); got != c.want {
			t.Errorf("%v %v: %v", c.mode, c.toDir, got)
		}
	}
}

func TestFolder(t *testing.T) {
	root := t.TempDir()
	dir := filepath.Join(root, "ספר")
	outside := filepath.Join(root, "סוד.docx")
	deep := filepath.Join(dir, "1", "2", "3", "4", "5")
	for _, d := range []string{filepath.Join(dir, "פרקים"), filepath.Join(dir, ".git"), deep} {
		if err := os.MkdirAll(d, 0700); err != nil {
			t.Fatal(err)
		}
	}
	files := []string{"א.ktav", "ב.DOCX", "~$ב.docx", "ג.txt", "פרקים/ד.docx", ".git/ה.docx", "1/2/3/4/ו.ktav", "1/2/3/4/5/ז.ktav"}
	for _, f := range append(files, "../סוד.docx") {
		if err := os.WriteFile(filepath.Join(dir, filepath.FromSlash(f)), []byte("x"), 0600); err != nil {
			t.Fatal(err)
		}
	}
	linked := filepath.Join(dir, "קישור.docx")
	hasLink := os.Symlink(outside, linked) == nil // ב־Windows נדרשת הרשאה, ולקישור תיקייה (junction) לא
	folderLink := filepath.Join(dir, "תיקייה")
	linkFolder(t, folderLink, root)

	list, more, err := listFolder(dir, nil)
	if err != nil {
		t.Fatal(err)
	}
	var got, skipped []string
	for _, f := range list {
		if name := filepath.ToSlash(filepath.Join(f.Dir, f.Name)); f.Skip == "" {
			got = append(got, name)
		} else {
			skipped = append(skipped, f.Skip+" "+name)
		}
	}
	wantSkipped := "link תיקייה"
	if hasLink {
		wantSkipped = "link קישור.docx, " + wantSkipped
	}
	if s := strings.Join(skipped, ", "); s != wantSkipped {
		t.Fatalf("links are reported: %s", s)
	}
	// התיקייה של החיבור היא עצמה קישור
	around := filepath.Join(root, "דרך קישור")
	linkFolder(t, around, dir)
	if l, _, err := listFolder(around, nil); err != nil || len(l) != len(list) || !inFolder(around, filepath.Join(around, "א.ktav")) {
		t.Fatalf("a folder that is a link: %d %v", len(l), err)
	}
	if _, _, err := listFolder(filepath.Join(root, "חסרה"), nil); err == nil {
		t.Fatal("a missing folder")
	}
	if want := "1/2/3/4/ו.ktav א.ktav ב.DOCX פרקים/ד.docx"; strings.Join(got, " ") != want || !more {
		t.Fatalf("list: %v %v", got, more)
	}

	s := newServer(filepath.Join(root, "home"), "")
	s.port = 1
	m := s.routes(nil)
	doc := filepath.Join(dir, "א.ktav")
	post := func(path, doc, file, token string) int {
		q := strings.NewReplacer(`\`, `\\`)
		r := httptest.NewRequest("POST", path, strings.NewReader(`{"path":"`+q.Replace(doc)+`","file":"`+q.Replace(file)+`"}`))
		r.Host = "127.0.0.1:1"
		r.Header.Set("X-Ktavya-Token", token)
		w := httptest.NewRecorder()
		m.ServeHTTP(w, r)
		return w.Code
	}
	other := filepath.Join(dir, "פרקים", "ד.docx")
	if c := post("/api/folder/list", doc, "", s.token); c != 403 {
		t.Fatalf("a folder of a file that was never opened: %d", c)
	}
	s.allow(doc)
	if c := post("/api/folder/list", doc, "", "x"); c != 401 {
		t.Fatalf("token: %d", c)
	}
	if c := post("/api/folder/read", doc, other, s.token); c != 200 {
		t.Fatalf("read: %d", c)
	}
	if _, ok := s.isAllowed(other); ok {
		t.Fatal("reading must not allow writing")
	}
	bad := []string{outside, filepath.Join(dir, "ג.txt"), dir + string(filepath.Separator) + ".." + string(filepath.Separator) + "סוד.docx", "ב.DOCX", "", filepath.Join(dir, "ג.txt:ד.docx"), filepath.Join(dir, "~$ב.docx"), filepath.Join(dir, "חסר.docx"), filepath.Join(folderLink, "סוד.docx")}
	if hasLink {
		bad = append(bad, linked)
	}
	for _, f := range bad {
		for _, path := range []string{"/api/folder/read", "/api/folder/open"} {
			if c := post(path, doc, f, s.token); c != 403 {
				t.Fatalf("%s %q: %d", path, f, c)
			}
		}
	}
	if c := post("/api/folder/open", doc, other, s.token); c != 200 {
		t.Fatalf("open: %d", c)
	}
	if _, ok := s.isAllowed(other); !ok {
		t.Fatal("an opened file can be saved")
	}
}

func TestFolderLimits(t *testing.T) {
	dir := t.TempDir()
	for i := 0; i < folderFiles+1; i++ {
		if err := os.WriteFile(filepath.Join(dir, fmt.Sprintf("%04d.ktav", i)), nil, 0600); err != nil {
			t.Fatal(err)
		}
	}
	if files, more, _ := listFolder(dir, nil); len(files) != folderFiles || !more {
		t.Fatalf("number of files: %d %v", len(files), more)
	}
	stop := make(chan struct{})
	close(stop)
	if files, _, _ := listFolder(dir, stop); len(files) != 0 {
		t.Fatalf("a request that was dropped: %d", len(files))
	}

	s := newServer(filepath.Join(t.TempDir(), "home"), "")
	s.port = 1
	m := s.routes(nil)
	doc := filepath.Join(dir, "0000.ktav")
	s.allow(doc)
	for size, want := range map[int64]int{folderRead: 200, folderRead + 1: 413} {
		if err := os.Truncate(doc, size); err != nil {
			t.Fatal(err)
		}
		body, _ := json.Marshal(map[string]string{"path": doc, "file": doc})
		r := httptest.NewRequest("POST", "/api/folder/read", bytes.NewReader(body))
		r.Host = "127.0.0.1:1"
		r.Header.Set("X-Ktavya-Token", s.token)
		w := httptest.NewRecorder()
		m.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("size %d: %d", size, w.Code)
		}
	}
}
