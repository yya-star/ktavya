package main

// הדפסה ו־PDF דרך המפעיל. חלון ההדפסה של הדפדפן משבש את העמודים (פריסת הדפסה, טקסט מקביל), אבל
// Edge עצמו מייצר PDF תקין. התוכנה שולחת את עמודי ההדפסה (#print-root, עם הסגנונות ו־@page) כ־HTML עצמאי;
// המפעיל מגיש אותו מהשרת המקומי (אותו מקור – הגופנים המותקנים זמינים), מריץ Edge נסתר (--headless, בלי חלון)
// עם --print-to-pdf, ומחזיר כתובת ל־PDF. התוכנה מציגה אותו בתצוגה מקדימה משלה, ומשם מדפיסים או שומרים.
// בלי ספריות חדשות. הקבצים בתיקייה print בתיקיית הנתונים; כל בקשה מוחקת קבצים ישנים משעה.

import (
	"context"
	"errors"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"
)

var printName = regexp.MustCompile(`^[0-9a-f]{32}\.(html|pdf)$`)

// browserPath: אותם מועמדים כמו בהפעלת החלון (launch.go)
func browserPath() string {
	for _, c := range []string{
		filepath.Join(os.Getenv("ProgramFiles(x86)"), `Microsoft\Edge\Application\msedge.exe`),
		filepath.Join(os.Getenv("ProgramFiles"), `Microsoft\Edge\Application\msedge.exe`),
		filepath.Join(os.Getenv("ProgramFiles"), `Google\Chrome\Application\chrome.exe`),
		filepath.Join(os.Getenv("ProgramFiles(x86)"), `Google\Chrome\Application\chrome.exe`),
		filepath.Join(os.Getenv("LOCALAPPDATA"), `Google\Chrome\Application\chrome.exe`),
	} {
		if _, err := os.Stat(c); err == nil {
			return c
		}
	}
	if c := os.Getenv("KTAVYA_PDF_BROWSER"); c != "" { // לבדיקות ב־Linux
		return c
	}
	return ""
}

func (s *server) printDir() string { return filepath.Join(s.data, "print") }

// cleanPrint: קבצים שנוצרו לפני יותר משעה
func cleanPrint(dir string) {
	ents, _ := os.ReadDir(dir)
	for _, e := range ents {
		if fi, err := e.Info(); err == nil && time.Since(fi.ModTime()) > time.Hour {
			os.Remove(filepath.Join(dir, e.Name()))
		}
	}
}

// renderPDF: Edge נסתר מדפיס את הכתובת לקובץ PDF. פרופיל זמני – לא נוגע בפרופיל של חלון כתביא
func renderPDF(browser, url, out string) error {
	if browser == "" {
		return errors.New("לא נמצא Edge או Chrome")
	}
	prof, err := os.MkdirTemp("", "ktavya-pdf-")
	if err != nil {
		return err
	}
	defer os.RemoveAll(prof)
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()
	// אין בדף סקריפטים (CSP), והגופנים והתמונות מוטמעים – תקציב זמן קצר מספיק לטעינה
	cmd := exec.CommandContext(ctx, browser, "--headless", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
		"--disable-extensions", "--user-data-dir="+prof, "--no-pdf-header-footer", "--print-to-pdf="+out,
		"--virtual-time-budget=3000", "--run-all-compositor-stages-before-draw", url)
	hideConsole(cmd)
	b, runErr := cmd.CombinedOutput()
	// יש מחשבים שבהם msedge.exe חוזר מיד ותהליך אחר של הדפדפן ממשיך לכתוב את ה־PDF ברקע –
	// מחכים שהקובץ ייכתב עד הסוף (גודל שלא משתנה), עד תום הזמן
	if waitStable(ctx, out) {
		return nil
	}
	if runErr != nil {
		return errors.New(runErr.Error() + ": " + strings.TrimSpace(string(b)))
	}
	return errors.New("ה־PDF לא נוצר")
}

// waitStable: הקובץ קיים, לא ריק, ובשתי בדיקות רצופות באותו גודל
func waitStable(ctx context.Context, path string) bool {
	last := int64(-1)
	for {
		if fi, err := os.Stat(path); err == nil && fi.Size() > 0 {
			if fi.Size() == last {
				return true
			}
			last = fi.Size()
		}
		select {
		case <-ctx.Done():
			return false
		case <-time.After(300 * time.Millisecond):
		}
	}
}

func (s *server) printRoutes(m *http.ServeMux) {
	m.HandleFunc("/api/pdf", s.guard(func(w http.ResponseWriter, r *http.Request) {
		var q struct{ HTML string }
		if readJSON(r, &q) != nil || q.HTML == "" {
			fail(w, 400, "bad")
			return
		}
		dir := s.printDir()
		os.MkdirAll(dir, 0o700)
		cleanPrint(dir)
		id := randHex(16)
		page := filepath.Join(dir, id+".html")
		if err := os.WriteFile(page, []byte(q.HTML), 0o600); err != nil {
			fail(w, 500, err.Error())
			return
		}
		// הדף לא נמחק מיד: תהליך של הדפדפן שעוד רץ ברקע עלול לבקש אותו אחרי שהתשובה כבר חזרה.
		// הוא נמחק עם שאר הקבצים הישנים (cleanPrint)
		out := filepath.Join(dir, id+".pdf")
		if err := renderPDF(browserPath(), "http://127.0.0.1:"+strconv.Itoa(s.port)+"/print/"+id+".html", out); err != nil {
			fail(w, 500, "pdf: "+err.Error())
			return
		}
		fi, _ := os.Stat(out)
		writeJSON(w, map[string]any{"url": "/print/" + id + ".pdf", "size": fi.Size()})
	}))
	// הדף להדפסה (ל־Edge הנסתר, בלי סיסמה – השם אקראי וחד־פעמי) וה־PDF (לתצוגה המקדימה בתוך כתביא)
	m.HandleFunc("/print/", func(w http.ResponseWriter, r *http.Request) {
		name := strings.TrimPrefix(r.URL.Path, "/print/")
		if !s.hostOK(r) || r.Method != http.MethodGet || !printName.MatchString(name) {
			fail(w, 404, "not found")
			return
		}
		b, err := os.ReadFile(filepath.Join(s.printDir(), name))
		if err != nil {
			fail(w, 404, "not found")
			return
		}
		h := w.Header()
		h.Set("Cache-Control", "no-store")
		h.Set("Referrer-Policy", "no-referrer")
		if strings.HasSuffix(name, ".pdf") {
			h.Set("Content-Type", "application/pdf")
			h.Set("Content-Disposition", `inline; filename="ktavya.pdf"`)
		} else {
			h.Set("Content-Type", "text/html; charset=utf-8")
			// הדף להדפסה: בלי סקריפטים ובלי פנייה החוצה – רק תוכן, סגנונות, גופנים ותמונות מוטמעים
			h.Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline' data:; font-src data: 'self'; img-src * data:")
		}
		w.Write(b)
	})
}
