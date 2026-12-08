package main

// 2.12: רשימת הגופנים המותקנים במחשב, לרשימת הגופנים של התוכנה.
// המפעיל קורא את תיקיות הגופנים של Windows (של המערכת ושל המשתמש), מוציא מכל קובץ את שם המשפחה
// ואת סימון התמיכה בעברית (טבלת OS/2: ulUnicodeRange1 סיבית 11, ulCodePageRange1 סיבית 5),
// וכותב fonts.js ליד ה־HTML: window.__kySysFonts=[{"f":"David","he":true,"n":"דוד"},…]
// התוכנה טוענת אותו בפתיחה (src/fonts.js). נבנה מחדש רק כשתוכן התיקיות השתנה.

import (
	"encoding/binary"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"unicode/utf16"
)

type sysFont struct {
	F  string `json:"f"`
	He bool   `json:"he"`
	N  string `json:"n,omitempty"`
}

func fontDirs() []string {
	var out []string
	if w := os.Getenv("WINDIR"); w != "" {
		out = append(out, filepath.Join(w, "Fonts"))
	}
	if l := os.Getenv("LOCALAPPDATA"); l != "" {
		out = append(out, filepath.Join(l, "Microsoft", "Windows", "Fonts"))
	}
	if d := os.Getenv("KTAVYA_FONT_DIR"); d != "" { // לבדיקות
		out = append(out, d)
	}
	return out
}

func writeFontList(dir string) {
	defer func() { recover() }()
	var files []string
	sig := ""
	for _, d := range fontDirs() {
		ents, err := os.ReadDir(d)
		if err != nil {
			continue
		}
		var latest int64
		n := 0
		for _, e := range ents {
			ext := strings.ToLower(filepath.Ext(e.Name()))
			if ext != ".ttf" && ext != ".otf" && ext != ".ttc" {
				continue
			}
			files = append(files, filepath.Join(d, e.Name()))
			n++
			if info, err := e.Info(); err == nil && info.ModTime().UnixNano() > latest {
				latest = info.ModTime().UnixNano()
			}
		}
		sig += fmt.Sprintf("%s|%d|%d;", d, n, latest)
	}
	out := filepath.Join(dir, "fonts.js")
	sigFile := filepath.Join(dir, "fonts.sig")
	if old, err := os.ReadFile(sigFile); err == nil && string(old) == sig {
		if _, err := os.Stat(out); err == nil {
			return
		}
	}
	seen := map[string]*sysFont{}
	for _, f := range files {
		for _, sf := range readFontFile(f) {
			if sf.F == "" || strings.HasPrefix(sf.F, ".") || strings.HasPrefix(sf.F, "@") {
				continue
			}
			k := strings.ToLower(sf.F)
			if p, ok := seen[k]; ok {
				p.He = p.He || sf.He
				if p.N == "" {
					p.N = sf.N
				}
				continue
			}
			c := sf
			seen[k] = &c
		}
	}
	list := make([]sysFont, 0, len(seen))
	for _, v := range seen {
		list = append(list, *v)
	}
	sort.Slice(list, func(i, j int) bool { return strings.ToLower(list[i].F) < strings.ToLower(list[j].F) })
	b, _ := json.Marshal(list)
	tmp := out + ".tmp"
	if os.WriteFile(tmp, []byte("window.__kySysFonts="+string(b)+";"), 0644) == nil {
		os.Remove(out)
		os.Rename(tmp, out)
		os.WriteFile(sigFile, []byte(sig), 0644)
	}
}

func readFontFile(path string) []sysFont {
	f, err := os.Open(path)
	if err != nil {
		return nil
	}
	defer f.Close()
	at := func(off int64, n int) []byte {
		b := make([]byte, n)
		if _, err := f.ReadAt(b, off); err != nil {
			return nil
		}
		return b
	}
	head := at(0, 12)
	if head == nil {
		return nil
	}
	var offs []int64
	if string(head[:4]) == "ttcf" {
		cnt := int(binary.BigEndian.Uint32(head[8:12]))
		if cnt > 64 {
			cnt = 64
		}
		b := at(12, 4*cnt)
		if b == nil {
			return nil
		}
		for i := 0; i < cnt; i++ {
			offs = append(offs, int64(binary.BigEndian.Uint32(b[4*i:])))
		}
	} else {
		offs = []int64{0}
	}
	var res []sysFont
	for _, o := range offs {
		if sf, ok := parseFace(at, o); ok {
			res = append(res, sf)
		}
	}
	return res
}

func parseFace(at func(int64, int) []byte, base int64) (sysFont, bool) {
	h := at(base, 12)
	if h == nil {
		return sysFont{}, false
	}
	nt := int(binary.BigEndian.Uint16(h[4:6]))
	if nt == 0 || nt > 200 {
		return sysFont{}, false
	}
	dirb := at(base+12, 16*nt)
	if dirb == nil {
		return sysFont{}, false
	}
	tables := map[string][2]uint32{}
	for i := 0; i < nt; i++ {
		e := dirb[16*i:]
		tables[string(e[:4])] = [2]uint32{binary.BigEndian.Uint32(e[8:12]), binary.BigEndian.Uint32(e[12:16])}
	}
	var sf sysFont
	if t, ok := tables["OS/2"]; ok && t[1] >= 54 {
		n := int(t[1])
		if n > 96 {
			n = 96
		}
		if b := at(int64(t[0]), n); b != nil {
			ver := binary.BigEndian.Uint16(b[0:2])
			ur1 := binary.BigEndian.Uint32(b[42:46])
			sf.He = ur1&(1<<11) != 0
			if ver >= 1 && len(b) >= 82 {
				cp1 := binary.BigEndian.Uint32(b[78:82])
				sf.He = sf.He || cp1&(1<<5) != 0
			}
		}
	}
	t, ok := tables["name"]
	if !ok || t[1] < 6 || t[1] > 1<<20 {
		return sysFont{}, false
	}
	nb := at(int64(t[0]), int(t[1]))
	if nb == nil {
		return sysFont{}, false
	}
	count := int(binary.BigEndian.Uint16(nb[2:4]))
	so := int(binary.BigEndian.Uint16(nb[4:6]))
	best := map[string]string{} // מפתח: nameID/שפה
	for i := 0; i < count && 6+12*i+12 <= len(nb); i++ {
		r := nb[6+12*i:]
		pid := binary.BigEndian.Uint16(r[0:2])
		lang := binary.BigEndian.Uint16(r[4:6])
		nid := binary.BigEndian.Uint16(r[6:8])
		ln := int(binary.BigEndian.Uint16(r[8:10]))
		off := int(binary.BigEndian.Uint16(r[10:12]))
		if nid != 1 && nid != 16 {
			continue
		}
		if so+off+ln > len(nb) {
			continue
		}
		raw := nb[so+off : so+off+ln]
		var s string
		if pid == 3 || pid == 0 {
			u := make([]uint16, len(raw)/2)
			for j := range u {
				u[j] = binary.BigEndian.Uint16(raw[2*j:])
			}
			s = string(utf16.Decode(u))
		} else if pid == 1 && lang == 0 {
			s = string(raw)
			lang = 0x409
		} else {
			continue
		}
		key := fmt.Sprintf("%d/%x", nid, lang)
		if _, ok := best[key]; !ok {
			best[key] = strings.TrimSpace(s)
		}
	}
	// שם המשפחה (nameID 1) הוא מה ש־Chrome מזהה בבטחה; nameID 16 רק אם אין 1
	pick := func(lang uint16) string {
		if v := best[fmt.Sprintf("1/%x", lang)]; v != "" {
			return v
		}
		return best[fmt.Sprintf("16/%x", lang)]
	}
	sf.F = pick(0x409)
	if sf.F == "" {
		for k, v := range best {
			if strings.HasPrefix(k, "1/") && v != "" {
				sf.F = v
				break
			}
		}
	}
	if he := pick(0x40d); he != "" && he != sf.F {
		sf.N = he
	}
	return sf, sf.F != ""
}
