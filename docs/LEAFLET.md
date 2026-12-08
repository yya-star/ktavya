# עלון בעימוד חופשי (מ־3.0)

## הרעיון
מסמך עלון הוא חיבור רגיל של כתביא (doc + meta). `meta.leaflet` מתאר את העמודים ואת המסגרות. הטקסט עצמו נמצא בעורך:
כל "סיפור" (הטקסט של שרשרת מסגרות מקושרות) מתחיל בסמן `page_break` עם `attrs.story` (מזהה) ו־`attrs.name`.
כך כל העורך – גופנים, ניקוד, סגנונות, ביאורים, ביטול, חיפוש, שמירה וטיוטות – עובד גם בעלון בלי שינוי.
תמונות נשמרות כצמתי `image` בסיפור מיוחד `__assets` (כדי שהיסטוריית הביטול לא תשכפל אותן בכל שינוי).

## meta.leaflet
- `template, cat, size, w, h` (מ״מ)
- `pages: [{id, bg, border?}]` – border: line | double | orn
- `frames: [...]` – לכל מסגרת `id, type, page, x, y, w, h, rot, z, lock?`
  - text: `story, seq` (סדר בשרשרת), `cols, gap, pad, valign, bg, border, color`
  - image: `img` (מזהה צומת התמונה בסיפור `__assets`), `fit` (cover/contain/fill), `wrap, wrapGap, wrapSide`
  - shape: `shape` (rect/roundrect/ellipse/line), `fill, stroke, strokeW, wrap, wrapGap, wrapSide`

## קבצים
| קובץ | תפקיד |
|---|---|
| src/leaflet/model.js | קטגוריות, תבניות, newLeaflet, storyRanges/storyDoc, chainOf |
| src/leaflet/plugin.js | leafletPlugin: בזמן עריכה במסגרת – רק הסיפור גלוי, הבחירה נשארת בתוכו, Ctrl+A בוחר אותו |
| src/leaflet/flow.js | storyRecords (FlowRecords של הסיפור + ביאורי סוף), pourStory (Stream על מאגרי המסגרות), addExclusions (עטיפה בעזרת floats) |
| src/ui/leaflet/leafview.js | LeafletView: ציור, Moveable (גרירה, שינוי גודל, סיבוב, הצמדה), בחירה, עריכה בתוך המסגרת (app.view.dom עובר למסגרת), שכבות, קישור, עמודים, סרגל מאפיינים, הדפסה |
| src/ui/leaflet/newdoc.js | חלון "מסמך חדש" לפי קטגוריות |

כל שינוי בעלון עובר דרך `LeafletView.commit(change, docChange)`: שינוי ה־meta (MetadataStep) ושינוי המסמך באותה עסקה, ולכן ביטול אחד מחזיר הכול. מ־3.1 כל commit הוא גם צעד ביטול נפרד.

## ידיות וזום (3.1)
הקנבס מוקטן/מוגדל ב־transform:scale מ־0,0 בתוך `.ly-sizer` שגודלו האמיתי W×zoom, ולכן הגלילה מגיעה לכל העמוד. Moveable יושב בתוך `.ly-scroll`; ResizeObserver על הגלילה ועל המעטפת קורא ל־refreshHandles. בזמן גרירה (busy) לא מציירים מחדש.

## מחיקה והדפסה (3.1)
מחיקת מסגרת עם המשך בשרשרת משאירה את הטקסט. מחיקת המסגרת האחרונה של סיפור, או של עמוד, שואלת קודם אם יש טקסט שיימחק. pruneAssets מוציא תמונות יתומות באותה עסקה. print() בודק overflowList (‎.ly-overflow / ‎.ly-missing) ומציע "מעבר למסגרת" / "הדפס בכל זאת".

## יישור והמשך (3.3)
- `group` (Set) – בחירה מרובה ב־Shift/Ctrl+לחיצה (מסומנת ly-gsel). `align(how)` – מסגרת אחת לעמוד, כמה מסגרות לתיבה המשותפת; `distribute('x'|'y')` (3 ומעלה); `matchSize('w'|'h')`.
- `autoContinue(id)` – מעתיקה את המסגרת האחרונה בשרשרת לעמוד הבא (מוסיפה עמוד אם אין), seq הבא, renumber, בצעד ביטול אחד.

## עטיפה
העטיפה חלה על מסגרות טקסט שנמצאות מתחת לאובייקט (שכבה נמוכה יותר). אובייקט שמאחורי הטקסט, כמו תיבת רקע, לא דוחף אותו.

## מה עוד לא
- עטיפה סביב אובייקט מסובב מתייחסת למלבן שלו בלי סיבוב; מסגרת טקסט מסובבת לא נעטפת.
- ביאורים בעלון מוצגים כביאורי סוף של הסיפור (בסוף השרשרת).
- אין ייצוא ל־Word לעלון (הדפסה ו־PDF כן).
