# בדיקות Chrome (מ־1.5)
**מ־2.5: הרצה אחת של הכול:** `node run-all.js /tmp/ky.html` (אפשר `--jobs=4`, `--only=notes,files`). כל תוצאה מושווית ל־`expected/<שם>.json`; PASS/FAIL/NEW לכל בדיקה, ובכישלון השורות שהשתנו ונתיב לתוצאה המלאה. אחרי שינוי מכוון: `--only=<שם> --update` (ולכתוב ב־STATUS מה השתנה). יציאה 0 = הכול עבר. Chrome אחר: `CHROME=<נתיב>`. docxout צריך python3 עם python-docx ו־LibreOffice (אחרת SKIP בתוצאה).

דרושים Node.js ו־Chrome. בתיקייה זו: `npm i puppeteer-core@23`, ואז:

    python ../../source/build.py /tmp/ky.html
    node harness.js /tmp/ky.html mb1.js /tmp/shot     # צילומי עמודים: /tmp/shot-0.png ...

בקובץ harness.js נתיב Chrome הוא /usr/bin/google-chrome; שנו לפי הצורך. משתני סביבה: KEEP=<דוגמה> משאיר את הדוגמה מעומדת לצילום (ex.js), NPARA=<מספר> קובע מספר סעיפים ב־mb1.js.

## מ־2.0
- `band.js`: גמרא, שו״ע, מקביל וטורים עם ביאורים בתחתית. משתני סביבה: `TPL=gemara|sa|parallel|columns`, `NPARA=<מספר סעיפים>`, `SHORT=1` לסעיפים קצרים. לדוגמה: `TPL=sa NPARA=20 node harness.js /tmp/ky.html band.js /tmp/sa`.
- `texttools.js`: כלי טקסט עברי והקלדת גרשיים. `docx2.js`: ייצוא וייבוא Word הלוך ושוב.

## מ־2.2
- `img.js`: תמונות בעמודים (עטיפה, ראש/תחתית עמוד, חיתוך, כיתוב), דף שער וכותרת רצה. `TPL=mb` לתבנית אחרת, `HEAD=book` לכותרת "שם הספר / הפרק".
- `imgdocx.js`: תמונות וליטוש ב־Word הלוך ושוב. `imgui.js`: התמונה והליטוש בתוכנה עצמה, והפקה לדפוס.
- `polish.js`: ליטוש עמוד בעימוד. `fuzz22.js`: חיבורים אקראיים (`SEED=<מספר>`, `NPARA=<כמה חיבורים>`).
- `exhg.js`: כמו exh.js בלי טקסט הכותרת הרצה (להשוואת גאומטריה בלבד).
- `pdf.js` (לא תרחיש; מריצים ישירות): `node pdf.js /tmp/ky.html /tmp/press` יוצר press.docx ו־press.pdf (בדקו ב־`pdffonts`). `shotapp.js`: צילום של כל חלון התוכנה אחרי תרחיש.
- משתני סביבה נוספים ב־harness.js: `SEED`, `HEAD`, `V` (JSON שמתמזג להגדרות העימוד), `DROP`.

## מ־2.3
- `reuse.js`: עימוד חוזר בזמן הכתיבה. משנה פסקה אחת (ב־3 מקומות) בכל 6 התבניות ומשווה לעימוד מלא מאפס: same = זהה בדיוק. העמודה החמישית: כמה עמודים שוכפלו.
- `tp.js`: ארבע צורות דף שער, החלפת צורה לשער קיים, עימוד, ועריכה אחידה של הביאורים (note_edit_*). צילום: `node harness.js /tmp/ky.html tp.js /tmp/tp`.
- `harness.js`: משתנה סביבה `NERR` (כמה שגיאות/LOG להציג, ברירת מחדל 10).

## מ־2.4
- `docxtbl.js`: ייבוא Word עם טבלה רגילה וטבלה עם תאים ממוזגים לרוחב, דרך התצוגה המקדימה ועד העורך (`ok: true`). ב־2.3 נכשל בשגיאת widthOf.
- `ui24.js`: שינוי רוחב חלונית הצד (גרירה, מינימום, חצים, לחיצה כפולה), כפתורי ביאורים בצד ימין, חיפוש והחלפה בכפתור אחד.
- `startup.js` (לא תרחיש; מריצים ישירות): `node startup.js /tmp/ky.html` – פותח, יוצר 3 חיבורים, טוען מחדש ובודק שהחיבור האחרון פעיל; אחר כך startNew=true ובודק חיבור חדש + כפתור החזרה.

## מ־2.5 (סבב רגרסיה, ראו docs/REGRESSION.md)
- `run-all.js`: מריץ את כל הבדיקות (56) ומשווה לתוצאות הצפויות ב־`expected/`.
- `cmds.js` כל פקודה רשומה; `ribbon.js` מלאי הסרגל ופריטים שמפנים לפקודה חסרה; `notes.js` ביאורים בכל 5 צורות העריכה; `desk2.js` שולחן הביאורים; `review.js` סימניות, גרסאות, בדיקת חיבור, ניסיון עימוד, חיפוש והחלפה; `ui.js` ממשק בלחיצות; `editing.js` עריכה, טבלאות, רשימות, תוכן עניינים, תווים מיוחדים; `files.js` שמירה ופתיחה (File System Access מדומה), טיוטות, גיבוי, ייצוא; `settings.js` כל הגדרה; `compat.js` קבצים מכל גרסה (`../fixtures/compat.json`, נוצר ב־`compat-make.js` בכל גרסה ישנה).
- `docxreal.js` קובצי Word אמיתיים מ־`../fixtures/` (window.FIX); `docxout.js` + `docxcheck.py` ייצוא Word נבדק ב־python-docx וב־LibreOffice.
- `keys.js` (סקריפט node): כל קיצור במקלדת אמיתית מול הפקודה עצמה.
