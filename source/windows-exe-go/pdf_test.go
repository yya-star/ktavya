// PDF דרך Edge נסתר (pdf.go) – מקצה לקצה: הדף נשלח, ה־PDF חוזר בגודל העמוד שב־@page. דילוג אם אין Edge/Chrome
package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"regexp"
	"strconv"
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
	b, _ := io.ReadAll(res.Body)
	if res.StatusCode != 200 {
		t.Fatal(res.StatusCode, string(b))
	}
	var out struct{ URL string }
	json.Unmarshal(b, &out)
	pr, err := http.Get(base + out.URL)
	if err != nil || pr.StatusCode != 200 || pr.Header.Get("Content-Type") != "application/pdf" {
		t.Fatal("get pdf", err, pr.StatusCode)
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
	if r, _ := http.Get(base + "/print/../server.json"); r.StatusCode != 404 {
		t.Fatal("bad name", r.StatusCode)
	}
	req2, _ := http.NewRequest("POST", base+"/api/pdf", bytes.NewReader(body))
	if r, _ := http.DefaultClient.Do(req2); r.StatusCode != 401 {
		t.Fatal("no token", r.StatusCode)
	}
}
