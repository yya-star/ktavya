// חלק מקומי לדוגמה. בנייה: go build -o ..\helper.exe
// המפעיל של כתביא מריץ אותו מוסתר ושולח בקשות JSON, אחת בכל שורה, דרך stdin:
//
//	{"id": 1, "method": "count", "params": {...}}
//
// והתשובה, שורה אחת לכל בקשה (באותו id), דרך stdout:
//
//	{"id": 1, "result": ...}   או   {"id": 1, "error": "..."}
//
// כשהקלט נסגר (כתביא נסגרת או לא השתמשו בו זמן מה) – יוצאים.
// משתני סביבה: KTAVYA_PLUGIN – מזהה התוסף, KTAVYA_DATA – תיקייה לנתונים של התוסף.
package main

import (
	"bufio"
	"encoding/json"
	"os"
	"strings"
)

type request struct {
	ID     int64           `json:"id"`
	Method string          `json:"method"`
	Params json.RawMessage `json:"params"`
}

func main() {
	in := bufio.NewScanner(os.Stdin)
	in.Buffer(make([]byte, 64<<10), 16<<20)
	out := json.NewEncoder(os.Stdout)
	for in.Scan() {
		var q request
		if json.Unmarshal(in.Bytes(), &q) != nil {
			continue
		}
		switch q.Method {
		case "count":
			var p struct{ Text string }
			json.Unmarshal(q.Params, &p)
			out.Encode(map[string]any{"id": q.ID, "result": map[string]int{"words": len(strings.Fields(p.Text))}})
		default:
			out.Encode(map[string]any{"id": q.ID, "error": "פעולה לא מוכרת: " + q.Method})
		}
	}
}
