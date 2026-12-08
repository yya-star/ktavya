# כתביא – מעבד תמלילים תורני

> **גרסת בטא (3.3-beta).** התוכנה בפיתוח פעיל, ועדיין לא נבדקה בהרחבה על Windows ו־Word. נשמח לדיווח על תקלות ב־Issues.

**כתביא** (Ktavya, לשעבר "כתב יד") הוא מעבד תמלילים לכתיבת חיבורים תורניים: גוף עם כמה מערכות ביאורים, ועימוד של ספר (משנה ברורה, שולחן ערוך, דף גמרא, טקסט מקביל, טורים) שמתעדכן תוך כדי הכתיבה.

התוכנה כולה רצה בדפדפן (Edge או Chrome), בלי שרת ובלי חיבור לרשת. ל־Windows יש מפעיל וקובץ התקנה.

## תכונות עיקריות
- **מערכות ביאורים** בלי הגבלה: לכל מערכת שם, סימון, מספור וצורת עריכה (מתחת לשורה, מתחת לפסקה, בצד, בחלון צף). ביאורים מקוננים ושולחן ביאורים.
- **עימוד ספר** חי: משנה ברורה, שולחן ערוך, דף גמרא עם פירושי צד, טקסט מקביל, 2–3 טורים. ביאורים בתחתית העמוד, אלמנות ויתומות, עמודים מלאים.
- **עיצוב תורני**: דיבור המתחיל, הזחת שורה שנייה, מרכוז שורה אחרונה, עיצוב סוגריים, ריווח של ספר, "צורת המפרשים" (רציף, בלי ציון).
- **כלי טקסט עברי**: הסרת ניקוד וטעמים, גרשיים ומקף עברי אמיתיים, כיווניות חכמה לאנגלית ומספרים.
- **Word**: ייבוא וייצוא של ‎.docx, כולל מספור, הערות שוליים, טבלאות ותמונות.
- **הפקה לדפוס**: PDF בגודל העמוד המדויק עם גלישה וסימני חיתוך, דף שער, כלי ליטוש עמוד.
- **עלון בעימוד חופשי**: מסגרות טקסט מקושרות, תמונות וצורות, תבניות לעלון שבת, דף מקורות והזמנה.
- **מצב תאימות Word**: פתיחה ועריכה של ‎.docx בצורתו ושמירה חזרה, ותוסף ניסיוני ל־Word.
- **בדיקה לפני הדפסה**: איתור בעיות ותיקון בלחיצה, אשף הדפסה והתאמה למספר עמודים.
- **פורמט פתוח** ‎.ktav (JSON), טיוטות אוטומטיות, נקודות שחזור וגיבוי נייד.

## הורדה
קובצי התקנה מוכנים נמצאים בעמוד [Releases](../../releases).
- `Ktavya-Setup-X.Y.exe` – התקנה למשתמש הנוכחי, בלי הרשאות מנהל.
- `Ktavya-X.Y.exe` – גרסה ניידת, בלי התקנה.
- `Ktavya-Word-Addin-Setup-X.Y.exe` – תוסף ל־Word (ניסיוני).

הקבצים אינם חתומים דיגיטלית, ולכן Windows SmartScreen עשוי להזהיר: "מידע נוסף" ← "הפעל בכל זאת".

## בנייה מהמקור
```bash
cd source
npm install          # רק אם רוצים לבנות מחדש את vendor/runtime.js
python build.py      # יוצר KtavYad.html – קובץ אחד שנפתח בדפדפן
```

מפעיל Windows (Go):
```bash
cp source/KtavYad.html source/windows-exe-go/
cd source/windows-exe-go
rsrc -ico ktavya.ico -arch amd64      # go install github.com/akavel/rsrc@latest
GOOS=windows GOARCH=amd64 go build -ldflags "-s -w -H windowsgui" -o Ktavya.exe
```

קובץ התקנה (NSIS):
```bash
makensis -DVERSION=3.3 -DAPPEXE=Ktavya.exe -DOUTFILE=Ktavya-Setup-3.3.exe source/installer/ktavya.nsi
```

## בדיקות
```bash
node tests/chrome/run-all.js source/KtavYad.html
```
נדרשים Node ו־Chrome (puppeteer-core). פרטים ב־[tests/README.md](tests/README.md).

## מבנה המאגר
| תיקייה | תוכן |
|---|---|
| `source/src` | קוד העורך (ProseMirror), מנוע העימוד (`layout/`), הממשק (`ui/`) |
| `source/vendor` | ספריות וגופנים מקומיים (רישיונות ב־`NOTICES.md`) |
| `source/windows-exe-go` | המפעיל ל־Windows |
| `source/installer` | סקריפט ההתקנה |
| `source/word-addin` | התוסף ל־Word (C#) |
| `docs` | ארכיטקטורה, פורמט הקובץ, תכונות, תוספים |
| `examples` | חיבורים לדוגמה לכל תבנית עימוד |
| `tests` | בדיקות אוטומטיות וקובצי בדיקה |

## תיעוד
- [ARCHITECTURE](docs/ARCHITECTURE.md) – מבנה המערכת ומנוע העימוד
- [FORMAT](docs/FORMAT.md) – פורמט ‎.ktav
- [FEATURES](docs/FEATURES.md) – רשימת התכונות
- [WORDMODE](docs/WORDMODE.md) – מצב תאימות Word
- [PAGEWRITE](docs/PAGEWRITE.md) – כתיבה בתצוגת דפים
- [LEAFLET](docs/LEAFLET.md) – עלון בעימוד חופשי
- [DEVNOTES](docs/DEVNOTES.md) – הערות פיתוח לפי גרסה
- [CHANGELOG](CHANGELOG.md) – מה השתנה בכל גרסה

---

## English

> Beta (3.3-beta): under active development.

**Ktavya** is a Hebrew word processor for writing Torah works: a main text with any number of commentary/note systems, and live book layout (Mishnah Berurah, Shulchan Aruch, Talmud page, parallel text, columns) that updates as you type.

It runs entirely in the browser (Edge/Chrome), offline, built on ProseMirror. A Go launcher and an NSIS installer package it for Windows. Features include a free-layout leaflet mode, a Word compatibility mode with an experimental Word add-in, preflight checks before printing, Word (.docx) import/export, print-ready PDF with bleed and crop marks, an open JSON file format (`.ktav`) and drafts/backups.

Build: `cd source && python build.py` produces a single `KtavYad.html`. Tests: `node tests/chrome/run-all.js source/KtavYad.html`. Prebuilt Windows binaries are on the Releases page.

## רישיון
הקוד מופץ לפי רישיון GNU GPL גרסה 3 ([LICENSE](LICENSE)). הגופנים והספריות שב־`source/vendor` כפופים לרישיונות שלהם (`source/vendor/NOTICES.md`).

Licensed under the GNU General Public License v3.0. Bundled fonts and libraries keep their own licenses.
