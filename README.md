# כתביא – מעבד תמלילים ועימוד תורני

**גרסה 0.3.93.** מעבד תמלילים ל־Windows לכתיבת ספר או עלון עם מערכות ביאורים (הערות שוליים מרובות, גמרא, שולחן ערוך, משנה ברורה, טורים מקבילים), עימוד לדפוס, ייבוא וייצוא Word (DOCX) ו־PDF.

- העורך: **ProseMirror** ב־JavaScript רגיל (מודולי ES), נבנה לקובץ HTML אחד – `KtavYad.html`.
- המפעיל ל־Windows: **Go** – שרת מקומי (127.0.0.1) ששומר ישירות לדיסק (`%LOCALAPPDATA%\Ktavya\data`), בחלון **WebView2** דרך Wails v3 (`source/windows-wails`, המפעיל הראשי מ־3.61). המפעיל הקודם, שפותח את ה־HTML בחלון אפליקציה של Edge/Chrome (`source/windows-exe-go`), נשאר כגיבוי נייד וכמקור קוד השרת. מתקין ב־**NSIS**.
- מה חדש בכל גרסה: בחלון "מה חדש" בתוכנה, ובפירוט בקובץ `Ktavya-STATUS-X.Y.md` שמצורף לכל גרסה.

## מה יש כאן
| תיקייה | תוכן |
|---|---|
| `source/src` | קוד התוכנה – מפה מלאה ב־`docs/GUIDE.md` ("איפה מחפשים מה" + טבלת כל הקבצים) |
| `source/vendor` | ספריות JS בנויות (ProseMirror, fflate ועוד; רישיונות ב־`NOTICES.md`) – אין צורך ב־npm install כדי לבנות |
| `source/windows-wails` | המפעיל הראשי (Wails v3, WebView2) – משתמש בקוד השרת של `windows-exe-go` |
| `source/windows-exe-go` | השרת המקומי, מפעיל Edge (גיבוי) ובדיקות Go |
| `source/installer` | המתקין (`ktavya.nsi`) |
| `source/tools` | כלי בנייה ועזר (`code-map.js`, `css-topics.py`, `test.js` ועוד) |
| `tests/chrome` | הבדיקות האוטומטיות (`run-all.js`, תוצאות צפויות ב־`expected/`; פירוט ב־`tests/chrome/README.md`) |
| `docs` | מפת הקוד, ארכיטקטורה, פורמט הקובץ, תוכניות |
| `examples` | תשעה חיבורי דוגמה (משמשים גם בבדיקות העימוד) |

הפקדים של Word ואיפה הם ברושם: [docs/word-controls.md](docs/word-controls.md).

## בנייה
```
cd source
npm run build                      # = python build.py KtavYad.html
```
המפעיל והמתקין (ב־Windows; ההפצה המלאה – `source/tools/release/release.ps1`):
```
python windows-wails\build.py --test --out <תיקייה>     # בונה גם את ה־HTML ומריץ את בדיקות Go של שני המפעילים
cd installer
makensis "-DVERSION=X.Y" "-DAPPEXE=<תיקייה>\Ktavya-X.Y-Wails3.exe" "-DOUTFILE=Ktavya-Setup-X.Y.exe" ktavya.nsi
```
מלכודת: ב־`build.py` תמיד ייבוא עם שמות (`import { a } from './x.js'`).

## בדיקות
דרישות: Node 18+, Python, Chrome (משתנה `CHROME` אם הוא לא בנתיב ברירת המחדל), ו־`npm i puppeteer-core@23` בתיקייה `tests/chrome`.
```
cd source
npm test                           # בונה ומריץ את כל הבדיקות
npm test -- --only=v344            # בדיקה אחת
npm test -- --jobs=4               # במקביל
```
- כל בדיקה מושווית ל־`tests/chrome/expected/<שם>.json`; ב־Windows בדיקות שתלויות בגופנים או בכלים – ב־`expected/win32/`.
- `exh`/`exhg` = גיבוב העימוד של הדוגמאות: אם השתנו – העימוד השתנה.
- אחרי שינוי מכוון: `--only=<שם> --update`, ולתעד ב־`STATUS.md` למה.
- בדיקות Word: ב־Windows – Word אמיתי; ב־Linux – LibreOffice ו־python-docx.

## כללים לקוד
- קובץ עד כ־40KB, לפי נושא; עיצוב אחיד – `npm run format` (Prettier). קבצי ה"חזית" (`commands.js`, `dialogs.js`, `layout.js`, `fileops.js`, `export.js`, `docx.js`, `wordmode.js`, `ribbon.js`) רק מייצאים.
- תכונה חדשה = בדיקה חדשה ב־SUITE שבראש `tests/chrome/run-all.js`.
- תכונה שמשנה עימוד – כבויה כברירת מחדל.
