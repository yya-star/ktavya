# תוספים לכתביא

תוסף הוא תיקייה, או קובץ `.ktplugin` (zip של התיקייה). התקנה: "סקירה › תוספים…".

## plugin.json

```json
{
  "id": "my-plugin",
  "name": "השם שהמשתמש רואה",
  "version": "1.0",
  "api": 2,
  "permissions": ["read", "edit"],
  "main": "index.html",
  "pane": { "title": "כותרת הלשונית" },
  "commands": [{ "id": "scan", "name": "סימון מקורות", "icon": "icon.svg", "key": "Mod-Alt-F9" }]
}
```

- `id`: אותיות לטיניות קטנות, ספרות ומקף.
- `pane`: לשונית בחלונית הצד שמציגה את `main`.
- `background: true`: התוסף נטען כבר בפתיחה של כתביא, גם בלי שפותחים את החלונית שלו (למשל כדי לסמן בחיבור).
- `layouts`: רשימת קבצי תבניות עימוד (‎`.ktlayout`) בתוך התוסף, עד 20. צריך את ההרשאה `layout`. התבניות מופיעות עם "התבניות שלי" (בהגדרות העימוד, ברשימת התבניות וב"מסמך חדש"), עם שם התוסף, ולקריאה בלבד: עריכה שומרת עותק משל המשתמש. קובץ תבנית מכינים ביוצר תבניות העימוד ושומרים ב"ייצוא".
- `commands`: פקודות שמופיעות ב־F2, בלשונית "תוספים" ברצועה (`"ribbon": false` – רק ב־F2), ועם קיצור אם הוא פנוי. `icon` הוא קובץ תמונה מהתוסף או עד שלושה תווים.
- `permissions`:
  - `read`: קריאת החיבור.
  - `edit`: עריכה.
  - `mark`: סימון בטקסט.
  - `layout`: הגדרות העימוד ומערכות הביאורים.
  - `helper`: חלק מקומי (ראו בהמשך).

  המשתמש מאשר את ההרשאות בהתקנה. עדכון שמבקש הרשאה חדשה מחייב אישור נוסף.

## הספרייה

בדף של התוסף זמין `window.ktavya`. כל פעולה מחזירה Promise.

| פעולה | הרשאה |
|---|---|
| `ktavya.doc.text()`: כל הטקסט | read |
| `ktavya.doc.selection()`: `{ text, empty }` | read |
| `ktavya.doc.context(chars)`: `{ before, after }` סביב הסמן | read |
| `ktavya.doc.systems()`: מערכות הביאורים `[{ id, name }]` | read |
| `ktavya.doc.paragraphs()`: `[{ key, text }]` | read |
| `ktavya.doc.paragraph(key)`: הטקסט של פסקה | read |
| `ktavya.doc.cursor()`: `{ para, offset }` | read |
| `ktavya.doc.goto(para, offset)`: מעבר למקום | read |
| `ktavya.edit.insertText(text)` | edit |
| `ktavya.edit.replaceSelection(text)` | edit |
| `ktavya.edit.replaceRange(para, start, end, text)` | edit |
| `ktavya.edit.insertNote(systemId, text)` | edit |
| `ktavya.marks.set([{ para, start, end, id, style, title }])` | mark |
| `ktavya.marks.clear()` | mark |
| `ktavya.layout.get()`, `ktavya.layout.systems()` | read |
| `ktavya.layout.applyPreset(id)`: regular, classic, mb, sa, gemara | layout |
| `ktavya.layout.set(where, field, value)`: where – `page`, `body` או מזהה מדור | layout |
| `ktavya.layout.addSystem(name, color)`, `ktavya.layout.setSystem(id, field, value)` | layout |
| `ktavya.on('selection' \| 'change', fn)` | read |
| `ktavya.on('mark', fn)`: לחיצה על סימון, `{ id }` | mark |
| `ktavya.on('command', fn)`: הפעלת פקודה, `{ id }` | – |
| `ktavya.ui.openPane()`: פתיחת החלונית של התוסף | – |
| `ktavya.helper.call(method, params)`: בקשה לחלק המקומי | helper |
| `ktavya.ui.toast(text)` | – |
| `ktavya.settings.get(key)` / `set(key, value)`: הגדרות התוסף | – |
| `ktavya.info()`: גרסת ה־API וההרשאות שאושרו | – |

כל עריכה היא צעד ביטול אחד.

**פסקאות ומיקומים:** `key` הוא מפתח קבוע של פסקה. ב־`text` כל רכיב שאינו טקסט (ציון ביאור, תמונה) הוא התו U+FFFC, ולכן מיקום שמחושב בטקסט מדויק גם בחיבור. אירוע `change` מוסר אילו פסקאות השתנו (`{ paragraphs }`), או `{ all: true }` כשהשינוי גדול.

**סימונים** (`style`: `underline`, `dotted`, `highlight`) מוצגים רק על המסך. הם לא נשמרים בקובץ, לא מודפסים, וזזים עם הטקסט כשעורכים.

**עימוד:** `layout.set` ו־`setSystem` משנים רק שדה שכבר קיים, ורק לערך מאותו סוג. שינויי עימוד לא נכנסים לביטול (Ctrl+Z), כמו בחלון ההגדרות.

הדף רץ מבודד: אין לו גישה לכתביא או לאינטרנט אלא דרך הספרייה. קבצי JS, CSS ותמונות שהדף מפנה אליהם בנתיב יחסי נטענים מתוך התוסף.

## דוגמה

`sample/`: מציג את הבחירה, מכניס טקסט וביאור. בשביל לפתח, טוענים אותו ב"טעינה מתיקייה…". טעינה חוזרת של אותה תיקייה מעדכנת את התוסף.

## חלק מקומי ומתקין משלו

תוסף שצריך גישה לקבצים או למאגרים במחשב מביא איתו תוכנה קטנה, `"helper": "helper.exe"` בקובץ התיאור. תוסף כזה מותקן במתקין משלו לתיקייה:

```
%LOCALAPPDATA%\Ktavya\plugins\<id>\
```

התיקייה מכילה את `plugin.json`, את קבצי הדף ואת `helper.exe`.

- **בפתיחה של כתביא:** תוסף חדש או מעודכן בתיקייה מוצג למשתמש עם ההרשאות, והמשתמש מאשר. אם המשתמש דוחה, או מסיר את התוסף ב"תוספים", כתביא לא שואלת שוב על אותה גרסה. כשמסירים את התיקייה (הסרת ההתקנה), התוסף יורד מכתביא.
- **הרצה:** המפעיל מריץ את `helper.exe` מוסתר, בבקשה הראשונה, וסוגר אותו אחרי זמן בלי שימוש או כשכתביא נסגרת.
- **התקשורת:** JSON, שורה אחת לכל הודעה.
  - בקשה (stdin): `{"id": 1, "method": "...", "params": ...}`
  - תשובה (stdout): `{"id": 1, "result": ...}` או `{"id": 1, "error": "..."}`
- **סביבה:** `KTAVYA_PLUGIN` הוא מזהה התוסף, ו־`KTAVYA_DATA` היא תיקייה לנתונים שלו.
- **מגבלות:**
  - החלק המקומי פועל רק בכתביא המותקנת, ולא בדפדפן.
  - אי אפשר להתקין תוסף עם חלק מקומי מקובץ `.ktplugin`.

דוגמה: `helper-sample/`. החלק המקומי כתוב ב־Go (`helper/main.go`, בנייה: `go build -o ..\helper.exe`).
