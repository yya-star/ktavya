package main

import (
	"encoding/binary"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
)

// גופן מינימלי: טבלת name אחת עם שם משפחה באנגלית ובעברית
func tinyFont(en, he string) []byte {
	utf := func(s string) []byte {
		var b []byte
		for _, r := range s {
			b = binary.BigEndian.AppendUint16(b, uint16(r))
		}
		return b
	}
	a, h := utf(en), utf(he)
	name := []byte{0, 0, 0, 2, 0, 30}
	rec := func(lang, n, off int) {
		for _, v := range []int{3, 1, lang, 1, n, off} {
			name = binary.BigEndian.AppendUint16(name, uint16(v))
		}
	}
	rec(0x409, len(a), 0)
	rec(0x40d, len(h), len(a))
	name = append(append(name, a...), h...)
	f := []byte{0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0}
	f = append(f, "name\x00\x00\x00\x00"...)
	f = binary.BigEndian.AppendUint32(f, 28)
	f = binary.BigEndian.AppendUint32(f, uint32(len(name)))
	return append(f, name...)
}

func TestWordPagesFont(t *testing.T) {
	dir := t.TempDir()
	font := tinyFont("Trial Sans", "ניסיון")
	if err := os.WriteFile(filepath.Join(dir, "trial.ttf"), font, 0644); err != nil {
		t.Fatal(err)
	}
	t.Setenv("KTAVYA_FONT_DIR", dir)
	fontIndex.files = nil
	s := &server{port: 47998, token: "tok"}
	m := http.NewServeMux()
	s.wordPagesRoutes(m)
	ask := func(path, body, token string) (int, []byte) {
		r := httptest.NewRequest("POST", "http://127.0.0.1:"+strconv.Itoa(s.port)+path, strings.NewReader(body))
		r.Header.Set("X-Ktavya-Token", token)
		w := httptest.NewRecorder()
		m.ServeHTTP(w, r)
		b, _ := io.ReadAll(w.Body)
		return w.Code, b
	}
	for _, name := range []string{"Trial Sans", "trial sans", "ניסיון"} {
		code, b := ask("/api/word-pages/font", `{"family":"`+name+`"}`, "tok")
		if code != 200 || len(b) != 4+len(font) || binary.LittleEndian.Uint32(b) != uint32(len(font)) {
			t.Errorf("%s: %d, %d bytes", name, code, len(b))
		}
	}
	// שם הוא שם של משפחה, ולא נתיב
	if code, b := ask("/api/word-pages/font", `{"family":"../trial.ttf"}`, "tok"); code != 200 || len(b) != 0 {
		t.Errorf("path: %d, %d bytes", code, len(b))
	}
	for _, path := range []string{"/api/word-pages/font", "/api/word-pages/engine"} {
		if code, _ := ask(path, `{"family":"Trial Sans"}`, "no"); code != 401 {
			t.Errorf("%s without a token: %d", path, code)
		}
	}
}
