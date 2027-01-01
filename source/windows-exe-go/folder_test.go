package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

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
	if runtime.GOOS == "windows" {
		if out, err := exec.Command("cmd", "/c", "mklink", "/J", folderLink, root).CombinedOutput(); err != nil {
			t.Fatalf("junction: %v %s", err, out)
		}
	} else if err := os.Symlink(root, folderLink); err != nil {
		t.Fatal(err)
	}

	list, more := listFolder(dir, nil)
	var got []string
	for _, f := range list {
		got = append(got, filepath.ToSlash(filepath.Join(f.Dir, f.Name)))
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
	if files, more := listFolder(dir, nil); len(files) != folderFiles || !more {
		t.Fatalf("number of files: %d %v", len(files), more)
	}
	stop := make(chan struct{})
	close(stop)
	if files, _ := listFolder(dir, stop); len(files) != 0 {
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
