package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// החלון של כתביא בפרופיל נפרד בלי תוספים; דף העברת הנתונים – בפרופיל הרגיל
func TestProfileArgs(t *testing.T) {
	home := t.TempDir()
	t.Setenv("KTAVYA_HOME_BASE", home)
	t.Setenv("KTAVYA_SHARED_PROFILE", "")
	if a := profileArgs("file:///C:/x/migrate.html#p=1"); a != nil {
		t.Fatalf("migrate page should use the normal profile, got %v", a)
	}
	a := strings.Join(profileArgs("http://127.0.0.1:5000/"), " ")
	if !strings.Contains(a, "--disable-extensions") || !strings.Contains(a, "--user-data-dir="+filepath.Join(home, "Ktavya", "browser")) {
		t.Fatalf("unexpected args: %s", a)
	}
	b, err := os.ReadFile(filepath.Join(home, "Ktavya", "browser", "Default", "Preferences"))
	if err != nil || !strings.Contains(string(b), `"he"`) {
		t.Fatalf("preferences not written: %v %s", err, b)
	}
	t.Setenv("KTAVYA_SHARED_PROFILE", "1")
	if profileArgs("http://127.0.0.1:5000/") != nil {
		t.Fatal("shared profile override ignored")
	}
}
