package main

// איפוס העדפות מההתקנה. בהתקנה יש אפשרות (לא מסומנת) "איפוס ההעדפות"; המתקין כותב data\reset-prefs.txt,
// ובהפעלה הבאה המפעיל מוחק את כל רשומות ls/ (העדפות, תצוגה לכל חיבור, מקום הסמן, הרשימות האחרונות) – כמו משתמש חדש.
// הטיוטות (d/), הגרסאות והקבצים עצמם לא נמחקים.

import (
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

func resetPrefsIfAsked(data string) {
	mark := filepath.Join(data, "reset-prefs.txt")
	if _, err := os.Stat(mark); err != nil {
		return
	}
	kv := filepath.Join(data, "kv")
	ents, _ := os.ReadDir(kv)
	n := 0
	for _, e := range ents {
		if k, ok := kvKeyOf(e.Name()); ok && strings.HasPrefix(k, "ls/") && os.Remove(filepath.Join(kv, e.Name())) == nil {
			n++
		}
	}
	os.Remove(mark)
	launchLog("reset-prefs: removed " + strconv.Itoa(n) + " preference entries")
}
