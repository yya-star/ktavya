// PDF דרך Edge נסתר (pdf.go) – מקצה לקצה: הדף נשלח, ה־PDF חוזר בגודל העמוד שב־@page. דילוג אם אין Edge/Chrome
package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"testing"
)

func TestPrintPDF(t *testing.T) {
	if browserPath() == "" {
		t.Skip("no browser")
	}
	s := &server{data: t.TempDir(), token: "tok", fontsDir: t.TempDir()}
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer l.Close()
	s.port = l.Addr().(*net.TCPAddr).Port
	go http.Serve(l, s.routes([]byte("<html></html>")))
	base := "http://127.0.0.1:" + strconv.Itoa(s.port)
	html := `<!DOCTYPE html><html dir="rtl"><head><meta charset="utf-8"><style>@page{size:100mm 150mm;margin:0}body{margin:0}.p{height:150mm;break-after:page}</style></head>` +
		`<body><div class="p">עמוד ראשון</div><div class="p">עמוד שני</div></body></html>`
	body, _ := json.Marshal(map[string]string{"HTML": html})
	req, _ := http.NewRequest("POST", base+"/api/pdf", bytes.NewReader(body))
	req.Header.Set("X-Ktavya-Token", "tok")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	b, _ := io.ReadAll(res.Body)
	if res.StatusCode != 200 {
		t.Fatal(res.StatusCode, string(b))
	}
	var out struct{ URL string }
	json.Unmarshal(b, &out)
	pr, err := http.Get(base + out.URL)
	if err != nil {
		t.Fatal("get pdf", err)
	}
	defer pr.Body.Close()
	if pr.StatusCode != 200 || pr.Header.Get("Content-Type") != "application/pdf" {
		t.Fatal("get pdf", pr.StatusCode)
	}
	pdf, _ := io.ReadAll(pr.Body)
	if !bytes.HasPrefix(pdf, []byte("%PDF")) {
		t.Fatal("not a pdf")
	}
	// 100×150 מ״מ = 283.46×425.2 נקודות; שני עמודים
	boxes := regexp.MustCompile(`/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)`).FindAllSubmatch(pdf, -1)
	if len(boxes) != 2 {
		t.Fatal("pages", len(boxes))
	}
	w, _ := strconv.ParseFloat(string(boxes[0][1]), 64)
	if w < 282 || w > 285 {
		t.Fatal("width", w)
	}
	r, err := http.Get(base + "/print/../server.json")
	if err != nil {
		t.Fatal(err)
	}
	defer r.Body.Close()
	if r.StatusCode != 404 {
		t.Fatal("bad name", r.StatusCode)
	}
	req2, _ := http.NewRequest("POST", base+"/api/pdf", bytes.NewReader(body))
	r, err = http.DefaultClient.Do(req2)
	if err != nil {
		t.Fatal(err)
	}
	defer r.Body.Close()
	if r.StatusCode != 401 {
		t.Fatal("no token", r.StatusCode)
	}
}

// בדיקת חוזה הנתיבים ואבטחתם בלי להפעיל דפדפן; אינה מחליפה את TestPrintPDF.
func TestPrintRoutes(t *testing.T) {
	s := &server{data: t.TempDir(), token: "tok", port: 47999, fontsDir: t.TempDir()}
	if err := os.MkdirAll(s.printDir(), 0700); err != nil {
		t.Fatal(err)
	}
	id := strings.Repeat("a", 32)
	for name, content := range map[string]string{id + ".html": "<html>page</html>", id + ".pdf": "%PDF-test"} {
		if err := os.WriteFile(filepath.Join(s.printDir(), name), []byte(content), 0600); err != nil {
			t.Fatal(err)
		}
	}
	m := s.routes([]byte("<html></html>"))
	request := func(method, host, path, token, origin, body string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(method, "http://"+host+path, strings.NewReader(body))
		r.Header.Set("X-Ktavya-Token", token)
		r.Header.Set("Origin", origin)
		w := httptest.NewRecorder()
		m.ServeHTTP(w, r)
		return w
	}
	const host = "127.0.0.1:47999"
	for _, tc := range []struct {
		name, method, host, path, token, origin, body string
		status                                        int
	}{
		{"missing-token", "POST", host, "/api/pdf", "", "", `{"HTML":"x"}`, 401},
		{"foreign-origin", "POST", host, "/api/pdf", "tok", "https://example.invalid", `{"HTML":"x"}`, 403},
		{"empty-html", "POST", host, "/api/pdf", "tok", "", `{"HTML":""}`, 400},
		{"wrong-method", "GET", host, "/api/pdf", "tok", "", "", 405},
		{"foreign-host", "GET", "example.invalid", "/print/" + id + ".pdf", "", "", "", 404},
		{"bad-name", "GET", host, "/print/server.json", "", "", "", 404},
		{"missing-file", "GET", host, "/print/" + strings.Repeat("b", 32) + ".pdf", "", "", "", 404},
		{"wrong-print-method", "POST", host, "/print/" + id + ".pdf", "", "", "", 404},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if w := request(tc.method, tc.host, tc.path, tc.token, tc.origin, tc.body); w.Code != tc.status {
				t.Errorf("status %d, want %d", w.Code, tc.status)
			}
		})
	}
	page := request("GET", host, "/print/"+id+".html", "", "", "")
	if page.Code != 200 || page.Header().Get("Content-Type") != "text/html; charset=utf-8" || !strings.Contains(page.Header().Get("Content-Security-Policy"), "default-src 'none'") {
		t.Fatal("print HTML response", page.Code, page.Header())
	}
	pdf := request("GET", host, "/print/"+id+".pdf", "", "", "")
	if pdf.Code != 200 || pdf.Header().Get("Content-Type") != "application/pdf" || pdf.Header().Get("Cache-Control") != "no-store" || pdf.Body.String() != "%PDF-test" {
		t.Fatal("print PDF response", pdf.Code, pdf.Header())
	}
}
