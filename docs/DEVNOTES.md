# הערות פיתוח לפי גרסה

הערות טכניות קצרות: אילו קבצים ומחלקות השתנו בכל גרסה. לרשימת השינויים למשתמש ראו [CHANGELOG](../CHANGELOG.md).

## מה נעשה ב־2.5
סבב רגרסיה (docs/REGRESSION.md). בדיקות: `tests/chrome/run-all.js` (כל הבדיקות, השוואה ל־`expected/`; `--update` אחרי שינוי מכוון, `--only=a,b`), בדיקות חדשות cmds, ribbon, notes, desk2, review, ui, editing, files, settings, compat, docxreal, docxout (+docxcheck.py), keys (node, מקלדת אמיתית). קבצים: tests/fixtures (5 קובצי Word, compat.json = קבצים שנכתבו בכל גרסה 1.0–2.4, compat-make.js יוצר אותם). תיקונים: `docx.js` (תמונה בתא → אחרי הטבלה, vMerge → תאים ריקים, mc:AlternateContent רק Choice, txbxContent כטקסט, m:t, מונה מספור לפי abstractNum), `notesdesk.js` (Mod-Enter לפני app.handleKey).
**כלל לגרסאות הבאות:** לפני כל הפצה להריץ run-all.js. כשבדיקה נכשלת בגלל שינוי מכוון – להריץ עם `--only=<שם> --update` ולכתוב ב־CHANGELOG מה השתנה. תכונה חדשה = בדיקה חדשה ב־SUITE שב־run-all.js.

## מה נעשה ב־2.4
ראו CHANGELOG.md ("מה חדש ב־2.4"). תיקון `simpleTable` ב־docx.js (widthOf). פתיחה: `Startup.run` ממקד בלשונית prefs.activeTab; prefs.startNew=true = חיבור חדש + הודעה. חיפוש: כפתור אחד, `FindBar.open`. `prefs.notesSide` (ui/ribbon.js, פקודה notes_side). `prefs.sideWidth` + `Workspace.installSideResizer` (ידית .side-resizer). מפעיל: `maximize_windows.go` (EnumWindows/ShowWindow). ktavya.nsi: .onInit שומר בחירות קודמות, taskkill למפעיל, OpenWithProgids. בדיקות חדשות: tests/chrome/docxtbl.js, ui24.js, startup.js (node).

## מה נעשה ב־2.3
ראו CHANGELOG.md ("מה חדש ב־2.3"). גמרא ושו״ע: `BandLayout.around` בונה `div.flow-wrap` עם שני טורי פירוש צפים (`.flow-side.side-a/side-b`, float) והגוף זורם ביניהם (בלי מטמון גבהים לגוף); זנבות פירוש מתחת לגוף רק מעל 4 שורות ואם נשארו 5 שורות מקום. טעינת כל הגופנים לפני המדידה (`fontsReady` ב־adaptive.js). עימוד חוזר: `Reuse` ב־adaptive.js + `pageLog`/`snapshot`/`depGi`/`restore` ב־FootLayout, `state.reuse` בחלונית העמודים, `g.bi` בכל קבוצה (records.js). דף שער: `look` ב־title_page, `TITLE_LOOKS` ו־`title_page_<look>` ב־commands.js, CSS בסוף styles.css. עריכה אחידה: `editMode()` ו־`NOTE_EDIT_MODES` ב־editor/notes.js, `settings.noteEdit`, פקודות `note_edit_<mode>`. בדיקות חדשות: tests/chrome/reuse.js, tp.js.

## מה נעשה ב־2.1
שם חדש: כתביא (Ktavya) בכל הטקסטים הגלויים; הפורמט, מפתחות האחסון והתיקייה ב־LOCALAPPDATA לא השתנו. קובץ התקנה NSIS (source/installer/ktavya.nsi), סמל (windows-exe-go/ktavya.ico + rsrc_windows_amd64.syso), פתיחת קובץ מהמפעיל (main.go › prepareOpen, app/startup.js › openFromLauncher). קבצים: Ktavya-Setup-2.1.exe, Ktavya-2.1.exe, Ktavya-source-2.1.zip, Ktavya-STATUS-2.1.md.

## מה נעשה ב־2.0
ראו CHANGELOG.md ("מה חדש ב־2.0"). קבצים חדשים: layout/flow/bandlayout.js (BandLayout), ui/texttools.js. שינויים: stream.js (מטמון מדידות, אלמנה בביאור, top0/wkey/tail), footlayout.js (run אסינכרוני, lanesOk, commitBody, טורים מאוזנים בשדה cols), adaptive.js (בחירת המנוע, Stream.cache, yieldTo), docx.js (תמונות, מעברי עמוד, צבע, גופן, גודל, כיוון, gridSpan, שם). הגדרות חדשות: layout.body.notesPlace ('page' ברירת מחדל / 'group'), settings.gershayim, prefs.spellcheck. בדיקות חדשות: tests/chrome/band.js (משתני סביבה TPL, NPARA, SHORT), texttools.js, docx2.js.

## מה נעשה ב־1.9
ראו CHANGELOG.md ("מה חדש ב־1.9"). קבצים חדשים: editor/textops.js, editor/bidi.js, ui/brackets.js, ui/stylespane.js. הגדרות חדשות בחיבור: settings.bidi, settings.dirKeys, page.gutter/headerGap/footerGap, ובמערכת markPos/markGap/markBold/markColor; מאפיין פסקה dir; סימון scale.

## מה נעשה ב־1.8
סידור הקוד למחלקות, בלי שינוי התנהגות (פירוט ב־ARCHITECTURE.md, "סדר הקוד"):
1. `main.js` (475 שורות) פוצל: `KtavYadApp` ב־main.js, `TitleBar`, `StatusBar`, `Workspace`, `NotePanel` ב־ui/, `DocumentEditor` ו־`PasteFilters` ב־editor/, `Startup` ו־`GlobalEvents` ב־app/.
2. מנוע העימוד: `adaptive.js` הוא עכשיו מנהל קצר; העבודה ב־`layout/flow/`: `Stream`, `FlowRecords`, `PageFlow`, `FootLayout` (הסגירה footLayout הקודמת), `GroupLayout`.
3. `FindBar` (ui/find.js) ו־`NotesDesk` + `Card` (ui/notesdesk.js) כמחלקות.
4. תוקן באג רדום: בפתיחה בתצוגת "ביאורים" (F8) הקוד קרא למשתנה `desk` שלא היה מוגדר שם.
אימות: כל בדיקות Chrome נותנות פלט זהה ל־1.7, ובכל 9 הדוגמאות המיקום, הגובה והטקסט של כל קטע בכל עמוד זהים (tests/chrome/exh.js).

## מה נעשה ב־1.5
1. **עימוד משנה ברורה ותבנית רגילה:** הגוף תמיד בראש העמוד והביאורים בתחתית. מנוע חדש `footLayout` בתוך `src/layout/adaptive.js`.
2. **יתומות ואלמנות, כותרת לא לבד בתחתית, חיתוך בסוף שורה** (באותו מנוע).
3. **פיצול טבלה אוטומטי** בין שורות עם שורת כותרת חוזרת (`boundaries` ו־`render` ב־adaptive.js).
4. **תבנית לכל פרק:** מאפיין `tpl` בכותרת, פקודה `chapter_tpl`, חלוקה לקטעים ב־`layoutDocument` (layout.js).
5. **התנגשות מרכוז והזחה** בשתי שורות: `measureIndent` ב־`src/layout/typography.js`.
6. **שולחן הביאורים:** הגוף לצד ושינוי סדר תוכן (`src/ui/notesdesk.js`).
7. **ייצוא Word:** תמונות, כותרות עליונות ומספרי עמודים, טבלאות (`exportDOCX` ב־`src/export.js`).
8. **הוחזרו מ־1.0 לסרגל:** מצבי תצוגה, השוואת גרסאות, החלפה, כפתורי רמות כותרת (`src/ui/ribbon.js`).

השוואת 1.0 מול 1.4 הראתה שמלבד כפתורי הסרגל לא אבד דבר: שאר ההבדלים הם שיפורים של 1.4.

## להמשך
- בדיקה על Windows 10 עצמו.
- גמרא: צורת וילנא משופעת – עכשיו כשהפירושים הם טורים צפים, אפשר לנסות shape-outside (מצולע) על הטורים.
- עימוד חוזר: גם "התכנסות" – כשהשינוי לא הזיז את סוף העמוד, להעתיק גם את העמודים שאחריו.
- איזון כמות ההמשך של ביאור ארוך בין עמודים במשנה ברורה.
- פיצול שורת טבלה בודדת גבוהה מעמוד.
