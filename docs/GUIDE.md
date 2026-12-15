# מפת הקוד של כתביא (GUIDE)

מעודכן לגרסה 3.61. החלק העליון כתוב ביד; הטבלה "כל הקבצים" מופקת ב־`node source/tools/code-map.js` (להריץ בכל הפצה).

## איפה מחפשים מה
| רוצים לשנות... | קובץ |
|---|---|
| פקודה, כפתור או קיצור מקלדת | `src/commands/` (format, insert, app, layout; קיצורים והרצה ב־keys). הסדר בחזית `commands.js` קובע את סדר הרישום |
| לשונית בסרגל / קבוצה / כפתור | `src/ui/shell/ribbon/tabs.js` (ההגדרה), build.js (בנייה), special.js (גופן, גודל, צבעים) |
| שורה בחלון ההגדרות | `src/ui/dialogs/settings/<לשונית>.js` (common, write, systems, styles, layout, keys, ui); המסגרת ב־`ui/dialogs/settings.js` |
| דיאלוג פסקה / גרסאות / מידע | `src/ui/dialogs/paragraph.js`, versions.js, info.js; פקדים משותפים ב־controls.js |
| עיצוב לפי סוג תוכן, הסבר דיבור המתחיל | `src/ui/dialogs/bytype.js` |
| מספור אוטומטי בהקלדה | `src/editor/autolist.js` (תוסף ProseMirror) |
| הדבקה: מסננים / כפתור האפשרויות | `src/editor/paste.js` / `src/ui/pastemenu.js` |
| בורר גופנים עם תצוגה מקדימה | `src/ui/fontpicker.js` (הרשימה עצמה ב־`src/doc/fonts.js`) |
| חזרה למקום הקודם | `src/editor/navhistory.js` |
| מקטעים וטורים (מודל, חלון, עימוד) | `src/doc/sections.js`, `src/ui/dialogs/section.js`; עימוד: `layout/engine/api.js` (chapterSegments), `layout/flow/records.js` (colsFor), `layout/flow/footlayout.js` (mixed/hostFor); DOCX: `io/export/docx.js` (closeRun), `io/docx/read.js` (sectionAfter) |
| קבצים אחרונים | `src/io/fileops/recent.js` (נתונים) + `src/ui/dialogs/recent.js` (חלון) |
| קישורים, הפניות, מפתח ותוכן עניינים (3.18) | יעדים: `src/doc/targets.js`; נתוני מפתח: `src/doc/indexdata.js`; עורך: `src/editor/xref.js`; חלונות: `src/ui/dialogs/refs.js`; פקודות: `src/commands/refs.js`; עמודים אחרי העימוד: `src/layout/refpages.js`; DOCX: `io/export/docxrefs.js` (כתיבה), `io/docx/refs.js` (קריאה) |
| כותרת עליונה זוגי/אי־זוגי/ראשון, מסגרת פסקה וטאבים (3.19) | `src/doc/headers.js` + `ui/dialogs/headers.js`; `src/doc/paraframe.js` + `ui/dialogs/paraframe.js` + `editor/tabstops.js`; עימוד: `layout/flow/pagefinish.js` (runningHeads), `layout/engine/serialize.js` (TabSerializer); DOCX: `io/export/docxframe.js`, `io/docx/frame.js` |
| הערות מגיה ושמירה כתבנית (3.20) | `src/doc/comments.js` + `ui/dialogs/comments.js` + `editor/comments.js` + `commands/comments.js`; DOCX: `io/export/docxcomments.js`, `io/docx/comments.js`; תבניות: `io/fileops/templates.js` (+ "התבניות שלי" ב־`ui/leaflet/newdoc.js`, ‎.dotx ב־`io/export/docx.js` opts.template) |
| העדפות: ברירות מחדל, בדיקות, הגירות | `src/io/storage.js` (PREF_DEFAULTS / PREF_CHECKS / PREF_MIGRATIONS) |
| מנוע העימוד (הדפסה, תצוגת עמודים) | `src/layout/engine/` (serialize → measure → paginate → pages; lines; api) ו־`src/layout/flow/` |
| תצוגת דפים בכתיבה | `src/ui/pages/pagewrite.js` (ליבה) + `pagewrite/` (measure, render, live, margin, notesacc, shared) |
| פריסת הדפסה (3.27) | `src/ui/pages/printlayout.js` (printLayoutOn, applyNewDocLayout, setPrintLayout, bottomOrder); בדפי הכתיבה: `pagewrite/heads.js` (כותרת רצה ומספר עמוד), `pagewrite/measure.js` (leaves עם שורות טבלה), `pagewrite/render.js` (splitIndents, wrap 'row'); הדפסה: `ui/pages/standardprint.js`; עיצוב `styles/16-3.27.css` |
| טורים ופריסת הדפסה מלאה (3.28) | חלון הטורים `ui/dialogs/columns.js` (applyColumns, colsBefore); `doc/sections.js` (MAX_COLS, colsActive); טורים בדפי הכתיבה `pagewrite/cols.js` (plColumns, makeEffY, colRows) + `measure.js` (onePage, colPen, capCut) + `render.js` (pw-cin, colFix); שולי מראה `pagewrite/mirror.js`; מספרי עמודים בתוכן/מפתח/הפניות `pagewrite/refs.js`; הערות סיום – `onePage` (endPage) ו־`render.js` (renderEnd); Word: `io/export/docx.js` (closeRun, _ktcols/_ktcolb), `io/docx/sections.js` (bodyAttrs); עימוד לפי תבנית בפריסת הדפסה: `printlayout.js` (PRINT_TPL, plPrintPages); עיצוב `styles/17-3.28.css` |
| כתיבה על הדף | `src/ui/pages/onpage.js` |
| שמירה, פתיחה, לשוניות, טיוטות | `src/io/fileops/` (tabs, drafts, save, open, export) |
| ייבוא Word / ייצוא Word | `src/io/docx/` (parts, read) / `src/io/export/` (text, docx); מצב תאימות Word ב־`src/word/wordmode/` |
| העלון | `src/ui/leaflet/leafview.js` + `view/` (view, input, actions, bar, shared); מודול כבוי כברירת מחדל (`app/modules.js`) |
| עיצוב (CSS) | `src/styles/NN-*.css` – לפי נושא (מ־3.32), הסדר חשוב, ראו `src/styles/README.md` |
| השרת המקומי והמפעיל | `windows-exe-go/` (launch.go, server.go, maximize_windows.go); בצד הדף `src/io/disk.js` |
| חלון הכתיבה: איפה הביאורים נפתחים, התצוגה לכל חיבור (3.40) | `src/ui/shell/docview.js` (noteOpenPref, switchNoteOpen, saveDocView); הבורר בשורת המצב `ui/shell/statusbar.js`; צורת העריכה `editor/notes/view.js` (editMode) |
| קבוצות ביאורים (Office / כותרת צד / תורני), פתיחה וסגירה בזרימה (3.40) | `src/editor/notes/groups.js`, `src/editor/notes/fold.js`; שינוי שם מכותרת התיבה `editor/notes/rename.js` (3.41) |
| טורים לפסקה (3.41) | מודל: `doc/sections.js` (colsFor); פקודות: `commands/paracols.js`; פריסת הדפסה: `ui/pages/pagewrite/cols.js` (pw-own, colsAt, colRows); תווית בשוליים `editor/colstag.js`; Word: `io/export/docx.js`. תוכנית: `docs/COLUMNS-PLAN.md` |
| הדפסה דרך PDF ותצוגה מקדימה (3.41) | בדף: `src/ui/pages/pdfprint.js` (printRoot, showPdf); במפעיל: `windows-exe-go/pdf.go` (Edge נסתר), `hide_windows.go` |
| חלון צר: ברירת מחדל בפתיחה, לשוניות "עוד ▾" (3.42) | `src/ui/shell/narrow.js` (narrowStart, fitTabs) |
| כותרת שמתחילה עמוד (חדש/אי־זוגי/זוגי), לפחות N שורות אחריה; חריגות עימוד ידניות (3.43) | `src/doc/pagerules.js`; פריסת הדפסה `ui/pages/pagewrite/measure.js` (onePage); עימוד הספר `layout/flow/records.js` (groups); בכרטיס הסגנון `ui/styles/stylecard.js` |
| הדפסת חוברת (3.43) | `src/ui/pages/booklet.js` (bookletOrder, imposeBooklet); חיבור להדפסה – `beforeNextPrint` ב־`ui/pages/pdfprint.js` |
| טורים לפי סגנון/רמת כותרת; בדיקה הלוך־חזור ל־Word (3.43) | `src/ui/dialogs/columns.js` (applyStyleCols); `src/io/export/roundtrip.js` |
| Enter ממשיך את עיצוב הפסקה; שורה אחרונה במרכז רק אחרי ההקלדה (3.42) | `src/editor/paracarry.js` (carryEnter, typingAlignPlugin); השרשרת ב־`commands/keys.js` |
| בודק עקביות; מה עלול להשתנות ב־Word (3.42) | `src/doc/consistency.js` (מוצג ב־`ui/pages/preflight.js`); `src/io/export/docxwarn.js` (בחלון ב־`io/fileops/export.js`) |
| כותרות צד: צד, רוחב, מראה (3.42) | `src/doc/notelook.js` (sideConf, sideMarginKeys); חלון `src/ui/notes/sideheads.js`; עימוד `layout/flow/pageflow.js`, `layout/engine/pages.js`, בדפי הכתיבה `ui/pages/pagewrite/sides.js` |
| נגישות: כפתורים 24×24, ניגודיות גבוהה, פחות תנועה (3.41) | `src/styles/10-a11y.css` (כלל התנועה – רק מעברים בממשק; כלל גורף שינה עימוד) |
| איפוס העדפות מהמתקין (3.41) | `source/installer/ktavya.nsi` (SecReset) → `windows-exe-go/resetprefs.go` |

## איך פורקו הקבצים ב־3.12 (בלי שינוי התנהגות)
- **קובץ פונקציות** פורק ב־`tools/split-module.js` לפי טווחי שורות: הקוד עצמו לא נגע, כל חלק מקבל את ה־import שהוא צריך, והקובץ המקורי נשאר **חזית** (`export * from ...`) – כך שאף קובץ אחר ואף בדיקה לא השתנו.
- **מחלקה גדולה** מחולקת לקבצים לפי נושא. PageWrite: כל קובץ ב־`ui/pages/pagewrite/` מגדיר מחלקה עם קבוצת שיטות, ו־`pagewrite.js` מצרף אותן למחלקה אחת (`composeParts` ב־`util.js`, שם כפול – שגיאה). כך גם LeafletView: החלקים ב־`ui/leaflet/view/` (`LVView`, `LVInput`, `LVActions`, `LVBar`) מצטרפים ב־`leafview.js`.
- `tools/check-free.js` מוודא שאין בשום חלק שם שלא הוגדר או יובא.
- `tools/rename-local.js` משנה שם של משתנה מקומי לפי TypeScript (`findRenameLocations`) – רק המופעים שלו, בתחום שלו; מסרב כשהשם החדש כבר תפוס. אחרי שינוי שמות במנוע העימוד – להריץ exh ו־exhg (העימוד לא אמור להשתנות).
- `tools/release/` – בניית הפצה: `bump.py` (מספרי הגרסה), `release.ps1` (HTML, exe, מתקין, zip-ים), `handoff.py` (HANDOFF חדש מהקודם).
- הוכחה: כל 83 הבדיקות (כולל גיאומטריית כל חלק בתשע הדוגמאות), סדר 310 הפקודות והקיצורים זהה, וה־CSS הבנוי זהה בייט לבייט.

## כללי עבודה
- קובץ לא עולה על 40KB (בעיצוב האחיד, `npm run format`); תכונה חדשה נכנסת לקובץ של הנושא שלה, לא לחזית.
- חזית (`commands.js`, `dialogs.js`, `layout.js`, `fileops.js`, `export.js`, `docx.js`, `wordmode.js`, `ribbon.js`) רק מייצאת – לא כותבים בה קוד.
- 3.29: אין קבצים חדשים (תיקונים ב־io/fileops/save.js, drafts.js, open.js, ui/dialogs/section.js, commands/insert.js). בדיקה חדשה `tests/chrome/v329.js`.
- 3.30: קובץ עיצוב חדש `styles/18-3.30.css` (שורת כותרת חוזרת בטבלה) ו־`ui/pages/pagewrite/headrep.js` (העותק של שורות הכותרת). שינויים ב־ui/pages/pagewrite/(shared, render, measure).js, layout/typography.js, doc/notelook.js, layout/flow/pageflow.js, layout/engine/pages.js, io/export/docx.js, io/docx/read.js, ui/dialogs/settings/layout.js. בדיקה חדשה `tests/chrome/v330.js`.
- 3.36: קובץ חדש `editor/styleselect.js` (בחירה לפי סגנון). שינויים ב־commands/format.js (spansOf, select_style, סמל indent2), editor/document.js, ui/styles/stylespane.js, styles/03-editor.css. בדיקה חדשה `tests/chrome/v336.js`.
- 3.37: קובץ חדש `ui/pages/pagewrite/colbal.js` (טורים שנגמרים באותו גובה). שינויים ב־pagewrite/render.js, ui/pages/pagewrite.js, ui/dialogs/columns.js (הגדרה), ui/styles/stylecard.js ("בתוך הטור"), io/export/docx.js (בלי מעבר איזון בסוף). בדיקה חדשה `tests/chrome/v337.js`.
- 3.38: קובץ חדש `io/export/xmlesc.js` (`X`, `cleanXmlText` – עותק אחד לכל כותבי ה־XML). שינויים ב־layout/flow/footlayout.js ו־bandlayout.js (שרשרת כותרות), footlanes.js (ביאור מתחיל בעמוד הציון), editor/paste.js (ניקוי תווי בקרה), io/disk.js (`pruneAuto`), ribbon/build.js, ribbon/custom.js, shell/titlebar.js (שם/סמל אישי כטקסט), windows-exe-go/server.go (CSP, fonts.js, allowed.json לפי זמן). בדיקות חדשות `v338`, `v338n`, `v338s`, `v338x`, `v338v`; כלים לבדיקות ב־Windows: `tests/tools/oo.js`, `tests/tools/wordtext.ps1`, `tests/chrome/expected/win32/`.
- 3.39: קבצים חדשים `doc/runfx.js` (אפקטי גופן: סימנים, Word), `doc/ctxspace.js` (בלי רווח בין פסקאות באותו סגנון), `doc/outlinelevel.js` (רמת חלוקה), `io/export/docxpara.js`, `io/docx/paraextras.js`, `ui/dialogs/fontdlg.js` (חלון גופן עם אפקטים). שינויים ב־doc/schema.js (מאפייני פסקה), docstyles.js, layout/flow/records.js, footlayout.js, pagefinish.js (הזחות מראה), engine/measure.js, adaptive.js, ui/shell/outline.js, io/export/docx.js, docxrefs.js, word/wordmode/write.js, io/docx/read.js, wordpara.js, word/wordimport.js, ui/dialogs/paragraph.js. בדיקה `v339`.
- 3.40: קבצים חדשים `ui/shell/docview.js` (התצוגה לכל חיבור, noteOpen), `editor/notes/groups.js` (שלוש קבוצות ביאורים), `editor/notes/fold.js` (פתיחה/סגירה בזרימה), `styles/09-writeview.css`. שינויים ב־statusbar.js (בורר שני), editor/notes/view.js (editMode, קבוצות, סגור), io/fileops/tabs.js, io/storage.js (מיגרציה 3, editStd), doc/model.js, commands/insert.js, commands/keys.js (officeKeyOf), ui/dialogs/settings/write.js, systemform.js, ui/contextmenu.js, ui/notes/notepanel.js, quicknotes.js, ui/shell/palette.js, ui/dialogs/info.js, io/archive.js; ui/styles/stylecard.js ו־pagewrite/mirror.js (מאחרי 3.39). בדיקה `v340w`. התוכנית: `docs/WRITEVIEW-PLAN.md`.
- 3.57: כל קובץ מייבא את האזור שלו מ־`ctx/` (`app` כולו רק ב־`main.js` ובבדיקות); `editor/pastehtml.js` (עיצוב בהדבקה מבחוץ), `editor/paste.js` `targetSys` (ביאורים מחיבור אחר); `editor/notes/keys.js` `noteDelete`; `ui/shell/ribbon/rows.js` (לשעבר `office-rows.js`, בשני המראות); `prefs.pageFit`, `prefs.onPageUI` (`ui/pages/pageview.js`).
- 3.58: `doc/model.js` `TORANI_TEMPLATES` (מאפיינים משותפים לעימודים התורניים; `doc/notelook.js` `toraniRuleStyle`); `layout/flow/footlayout.js` `placeMargin` (כותרת צד מול שורת הציון, `sideHead.at`); בורר הסמלים – `fl:`/`cmd:` (`ribbon/custom.js` `isLibIcon`, `ui/dialogs/uicust.js`); `ui/styles/texttools.js` `edges`, `emptyparas`; `ui/shell/ribbon/stylegallery.js` `paraToggles`.
- 3.59: `ui/pages/pagewrite/render.js` `colFix` (מודד את כל העמודים ואז כותב); `colbal.js` `BIG_DOC_PAGES`, `segOf` בינארי; `io/fileops/tabs.js` `HUGE_DOC_SIZE`, `guardHugeDoc`; שורת המצב – מחלקות `st-*` (`statusbar.js`) ו־`nowrap` (`02-shell.css`).
- 3.60: `ui/shell/findspecial.js` (סימנים מיוחדים, `textRuns`, `selectHits`) ו־`findformat.js` (חיפוש והחלפה בעיצוב); `editor/plugins.js` `leadOf` (דיבור המתחיל בסגנון, `st.leadEnd`); `editor/bracketlive.js` (סוגריים בהקלדה) ו־`prefs.brackets.per`; `pagewrite.js` `styleFonts` (גופנים לפני העימוד הראשון); `ui/dialogs/settings/look.js` ו־`styles/11-office-lab.css` (מראה ניסיוני, `build.py` `LOOKS`); `source/windows-wails` (מפעיל ניסיוני); מתקין – דף "התקנות קודמות", הסרה עם מחיקת הגדרות או כל הנתונים (`--reset-prefs` ב־`launch.go`).
- 3.61: `source/windows-wails` – המפעיל הראשי (`release.ps1`; Edge – `Ktavya-X.Y-Edge.exe` נייד); `io/fileops/tabs.js` `exitApp` (בחירת המסמכים לשמירה ביציאה); `w15:footnoteColumns` ↔ `settings.footCols` (`io/docx/read.js`, `io/export/docx.js`); `ui/dialogs/margins.js` (שוליים ברצועה וחלון שוליים מותאמים); `editor/fixedformat.js` (עיצוב קבוע בהקלדה); `editor/plugins.js` `leadLook`/`leadCss` (`st.leadFmt` – עיצוב הדיבור המתחיל לכל סגנון); `doc/model.js` `noteColsOf` ו־`pagewrite/notesacc.js` `cols`/`realH` (ביאורים בטורים בפריסת הדפסה, `s.pwCols`).
- 3.56: `ctx/` – האזורים של `app` (`doc.js`, `prefs.js`, `services.js`, `editor.js`, `runtime.js`, `events.js`), ו־`ctx.js` מרכיב אותם; `ui/pages/pagewrite/colbal.js` (סוף הטורים בסוף עמוד: `compare`/`pullRule`, `data-pw-uid` על גבול העמוד ב־`render.js`); `layout/typography.js` (`firstLineBox`); `ui/pages/pagewrite/sides.js` `sideLeftAt`; `docs/ENGINES-COMPARE.md`.
- 3.55: `composeParts` ב־`util.js` (גם ל־LeafletView – `ui/leaflet/leafview.js` ו־`ui/leaflet/view/`); כלים `tools/rename-local.js`, `tools/release/` (bump.py, release.ps1, handoff.py); `docs/MANUAL-CHECKS.md`. הוסר `windows-exe/` (המפעיל הישן ב־C).
- 3.54: מראה אופיס קטן – `styles/11-office.css`, `ui/shell/ribbon/office-rows.js`; "קובץ" כחלון מלא רק בהגדרה (`app.prefs.fileWindow`).
- 3.53: מראה אופיס – `src/ui/fluentset*.js` (מ־`tools/gen-fluent.py`), `src/ui/icons.js` (`officeLook`, `uiIcon`), `styles/11-office.css`, `ui/shell/ribbon/office-rows.js`, `ui/shell/ribbon/stylegallery.js`, `ui/shell/backstage.js`.
- 3.52: `ui/styles/notestyles.js` (סגנונות הביאורים בחלונית הסגנונות); הזחת שורה שנייה בביאורים בפריסת הדפסה (`pagewrite/measure.js` `measureNotes`, `indentCache`).
- 3.51: `ui/pages/pagewrite/measure.js` (`trySplit` עם `whole`, עצירה אחרי חיתוך ביאור); `ui/styles/stylecard.js` (הזחה מיוחדת, שורה אחרונה במרכז); מדור: `indent2`/`lastCenter` ב־`layout/flow/records.js`.
- 3.50: `layout/flow/footlanes.js` `completeNotes` (ביאורי העמוד נשלמים בו כשאפשר), `placeNotes` (בלי רווח לפני ההתרחבות); `styles/04-pages.css` (בלי קו כש"בלי מפריד").
- 3.49: `ui/dialogs/settings.js` (נושאים בצד, חיפוש שמוביל לבקרה); `ui/shell/palette.js` (כוכב = סרגל הגישה המהירה); `doc/wordhints.js` (רמזי עיצוב בקובץ Word); `io/fileops/stylemap.js` (מיפוי סגנונות בפתיחת Word); `word/wordmode/ids.js`, `word/wordmode/parts.js` (מתוך `writeWordDocx`).
- 3.48: `ui/shell/feedbackpane.js` (משוב לבודקים, זמני); `ui/dom.js` `menu` עם תפריטי משנה (`sub`); `editor/colstag.js` `colsMenuItems`; `word/wordmode/write.js` `freeRel`/`freeDrawing`; `server.go` `lockPath`.
- 3.47: בטיחות השמירה – `io/fileops/choice.js`, `content.js` (SHA-256), `picker.js`, `restore.js`, `target.js`, `ui/shell/docview-state.js`, `quick-access.js`, `ribbon/notes-side.js`; `windows-exe-go/launch.go` `profileArgs` (פרופיל דפדפן נפרד), `server.go` `Expected` בכתיבה; `ui/pages/pdfprint.js` – חלון הדפדפן כברירת מחדל.
- 3.46: `ui/pages/pagewrite.js` – מחלקה אחת, השיטות מצטרפות מקובצי pagewrite/ (`composeParts`); `ctx.js` – כל שדות `app` מוצהרים, `app.once`; `ui/dom.js` `dialog({ focus })`; `tests/types/pagewrite-parts.d.ts`.
- 3.45: `editor/paracarry.js` `carryInList` (Enter ברשימה), `doc/hfedges.js` `FOOT_NEW`/`NUM_H`, `util.js` `NUMBER_REORDER`, `ui/shell/ribbon/special.js` `blockLook` (גופן וגודל נוכחיים); בדיקות `v345*`; `tests/fixtures/wordmode/cols2.docx`.
- 3.44: עיצוב החלונות לפי נושא – `styles/07a-settings.css`, `07b-pages.css`, `07c-files.css`, `07d-format.css`, `07e-dialogs.css` (במקום `07-dialogs.css` ו־`07b-dialogs-2.css`); כלים `tools/css-check.js` (השוואת עיצוב מחושב בין שתי בניות), `tools/test.js` (`npm test`); בדיקה `tests/chrome/v344.js`. כל הקוד בעיצוב אחיד (`.prettierrc.json`).
- 3.43: חדשים `doc/pagerules.js` (כללי עימוד לכותרות, חריגות ידניות), `ui/pages/booklet.js` (הדפסת חוברת), `io/export/roundtrip.js` (בדיקה הלוך־חזור). שינויים: `ui/pages/pagewrite/measure.js` (עמוד חדש/ריק, keepLines), `layout/flow/records.js`, `ui/styles/stylecard.js`, `ui/dialogs/columns.js` (טורים לפי סגנון), `ui/pages/pdfprint.js` (beforeNextPrint), `layout/flow/stream.js`.
- 3.42: חדשים `editor/paracarry.js` (Enter ממשיך עיצוב, מרכוז אחרי ההקלדה), `doc/consistency.js` (בודק עקביות), `io/export/docxwarn.js` (מה עלול להשתנות ב־Word), `ui/shell/narrow.js` (חלון צר), `ui/shell/whatsnew-data.js` + `whatsnew-old.js` (פוצלו מ־whatsnew.js), `windows-exe-go/migrate.go` (פוצל מ־server.go). שינויים: `doc/notelook.js` (כותרות צד בימין, `sideMarginKeys`), `ui/notes/sideheads.js` (רוחב השוליים), `layout/engine/pages.js`, `ui/pages/preflight.js`, `io/fileops/export.js`.
- 3.41: חדשים `commands/paracols.js` (טורים לפסקה), `editor/colstag.js` (תווית טורים), `editor/notes/rename.js`, `ui/pages/pdfprint.js` (הדפסה דרך PDF), `styles/10-a11y.css`, `windows-exe-go/pdf.go`, `hide_*.go`, `resetprefs.go`. שינויים: `pagewrite/cols.js` (pw-own, colsAt), measure.js, render.js, sections.js, columns.js, paragraph.js, contextmenu.js, docx.js, standardprint.js, pageview.js, leaflet/view/bar.js, workspace.js (fitBoth), maximize_windows.go, ktavya.nsi. תוכנית: `docs/COLUMNS-PLAN.md`.
- 3.35: קובץ חדש `doc/hfedges.js` (מרחקי כותרות כמו Word ודחיפת הגוף). שינויים ב־ui/pages/pagewrite.js (geom, hfHeight), pagewrite/render.js (setHead), pagewrite/margin.js, ui/pages/printlayout.js, io/export/docx.js, io/docx/parts.js, doc/model.js (renameSystem), ui/dialogs/settings/(layout, systemform).js, styles/05-pagewrite.css. בדיקה חדשה `tests/chrome/v335.js`.
- 3.34: תיקונים ב־editor/plugins.js (קישוטי פסקה בהקלדה) וב־styles/07b-dialogs-2.css (שולי דף בתצוגה מפוצלת). בדיקה חדשה `tests/chrome/v334.js`.
- 3.33: תיקון ב־ui/pages/pagewrite/render.js (setHead). בדיקה חדשה `tests/chrome/v333.js`.
- 3.32: קבצי העיצוב לפי נושא (`styles/01-base` … `08-word-leaflet`, הכלי `tools/css-topics.py`); פיצולים: `io/docx/drawings.js` (מ־read.js), `ui/pages/pagewrite/sides.js` (מ־render.js), `layout/flow/footlanes.js` (מ־footlayout.js). שינויים ב־layout/typography.js, word/wordlists.js, editor/autolist.js, util.js, io/fileops/(drafts, save, tabs).js, app/startup.js, io/export/docxpackage.js. בדיקה חדשה `tests/chrome/v332.js`.
- 3.31: קבצים חדשים `ui/shell/ribbon/custom.js` (מודל ההתאמות והסרגל המחושב), `ui/dialogs/uicust.js` (שם וסמל, העברה, בחירת פקודה), `ui/dialogs/settings/ribbonsets.js` (ערכות עיצוב), `styles/19-3.31.css`. שינויים ב־ui/shell/ribbon/build.js, ui/shell/titlebar.js, ui/dialogs/settings/ribboncust.js (נכתב מחדש), ui/sortable.js (makeShared), io/storage.js, ui/dialogs/settings.js. בדיקה חדשה `tests/chrome/v331.js`.
- 3.28: `ui/dialogs/columns.js` (חלון טורים), `ui/pages/pagewrite/cols.js` (טורים בפריסת הדפסה), `pagewrite/mirror.js` (שולי מראה), `pagewrite/refs.js` (מספרי עמודים בתוכן העניינים, במפתח ובהפניות), `styles/17-3.28.css`. בדיקה חדשה `tests/chrome/v328.js`.
- 3.27: `ui/pages/printlayout.js` (מצב פריסת הדפסה), `ui/pages/pagewrite/heads.js` (כותרת רצה ומספר עמוד בדפי הכתיבה), `styles/16-3.27.css`. בדיקה חדשה `tests/chrome/v327.js`.
- 3.26: `ui/icons.js` + `ui/iconset.js` (אייקוני Lucide; להוספת אייקון: מוסיפים פקודה→שם ב־`tools/gen-icons.py` ומריצים אותו), `styles/15-3.26.css`.
- 3.25: `ui/shell/commentspane.js` (הערות מגיה בחלונית הצד), `ui/shell/alertbar.js` (פס התראה: `app.alert` / `app.clearAlert`), `ui/dialogs/innertabs.js` (לשוניות פנימיות בחלון), `styles/14-3.25.css`.
- 3.24: `ui/dialogs/settings/systemform.js` (טופס מערכת הערות), `settings/ribboncust.js` (התאמת הסרגל), `styles/13-3.24.css`.
- 3.23: עיצוב חדש ב־`styles/12-3.23.css` (משתני `--field` ו־`--pop` לשדות ולמשטחים צפים, תיקוני מצב כהה).
- 3.22: אין קבצים חדשים בקוד האפליקציה; בדיקת Go חדשה `windows-exe-go/server_test.go` (`go test` עם KtavYad.html ריק בתיקייה).
- 3.21: `io/export/docx.js`, `io/docx/read.js` ו־`editor/notes.js` פוצלו (ראו STATUS). נשאר מעל 25KB: `layout/flow/footlayout.js` (ליבת העימוד).

## כל הקבצים

| קובץ | KB | מה יש בו |
|---|---|---|
| app\globalevents.js | 3.4 | אירועים ברמת החלון: מקשים מחוץ לעורך, הודעה על ביאורים שנמחקו, שמירת טיוטה ביציאה, גרירת קובץ |
| app\modules.js | 2.2 | מודולים עם מתג הפעלה. מודול כבוי = אין כפתורים, פקודות (F2), קיצורים, שורות הגדרה או סוג במסמך חדש. |
| app\startup.js | 16.3 | טעינה בפתיחת התוכנה: שחזור הלשוניות מהטיוטות, מיקוד בחיבור האחרון (או חיבור חדש לפי העדפה), ושמירה אוטומטית לקובץ |
| commands\app.js | 13.0 | עריכה, יישום (קובץ, תצוגה) ועלון |
| commands\comments.js | 1.0 | הערות מגיה (ui/dialogs/comments.js, בטעינה עצלה) |
| commands\format.js | 25.7 | עיצוב: תווים, מאפייני פסקה, עיצוב בסיסי כמו ב־Word, הזחה, מכחול, סגנונות וכותרות |
| commands\insert.js | 22.2 | רשימות, הוספה (טבלה, תמונה, מפריד, דף שער...) והערות |
| commands\keys.js | 13.3 | קיצורי מקלדת והרצת פקודות (runCommand, handleKey, editingKeys) |
| commands\layout.js | 23.2 | תצוגת דפים, מפרידים, כותרות צד, אותיות מיוחדות, סולם יישור, מספור סעיפים |
| commands\paracols.js | 2.6 | טורים לפסקה (docs/COLUMNS-PLAN.md). המאפיין attrs.cols של פסקה/כותרת עליונה גובר על הסגנון ועל החיבור. |
| commands\refs.js | 1.7 | קישורים, הפניות צולבות, מפתח עניינים ותוכן עניינים (החלונות – ui/dialogs/refs.js, בטעינה עצלה) |
| commands\registry.js | 1.4 | רישום הפקודות: מפת הפקודות (מסננת מודולים כבויים), def ועזרים משותפים |
| commands.js | 0.7 | הפקודות של כתביא – חזית. |
| ctx\doc.js | 1.8 | המסמך והעורך: העורך של הגוף, החיבורים הפתוחים, הביאור הפתוח ומצב העריכה |
| ctx\editor.js | 0.5 | פונקציות של העורך שנקבעות ב־editor/document.js וב־editor/paste.js ונקראות מכל מקום |
| ctx\events.js | 1.1 | אירועים בין חלקי היישום (meta, pagewrite וכו') |
| ctx\prefs.js | 0.3 | העדפות אישיות (נטענות ונשמרות ב־main.js) |
| ctx\runtime.js | 0.3 | מצב ההפעלה של החלון (app/startup.js, io/fileops/tabs.js) |
| ctx\services.js | 1.3 | שירותים שנקבעים באתחול (main.js), הודעות ויומן התקלות |
| ctx.js | 1.4 | הקשר משותף של היישום. כל אזור מוצהר בקובץ משלו ב־ctx/, עם הערה ליד כל שדה; הערכים נקבעים באתחול |
| doc\comments.js | 2.1 | הערות מגיה כמו ב־Word. הטקסט המוערך מסומן ב־mark comment {id}; גוף ההערה ב־meta.settings.comments: |
| doc\consistency.js | 4.3 | בודק עקביות – הפניות וקישורים שהיעד שלהם נמחק, גרשיים/גרש בשתי צורות באותו חיבור, רווח כפול ורווח לפני סימן פיסוק. |
| doc\ctxspace.js | 2.5 | "אל תוסיף רווח בין פסקאות באותו סגנון" (Word: contextualSpacing) – לפסקה (ctxSpace) או לסגנון (styles.para[x].ctxSpace). |
| doc\dividers.js | 2.2 | מפרידים – מראות, וכיתוב אופציונלי במרכז ("סימן ראשון", "סוף הפרק"). |
| doc\docstyles.js | 4.8 | יצירת CSS של החיבור מתוך הגדרות הסגנונות – משותף לעורך ולעימוד |
| doc\examples.js | 5.1 | קטלוג הדוגמאות (תשע דוגמאות עימוד לפתיחה מהירה ולבדיקות) |
| doc\fonts.js | 5.9 | רשימת הגופנים – המוטמעים למעלה, אחריהם גופנים שתומכים בעברית, ואחריהם כל הגופנים המותקנים במחשב. |
| doc\headers.js | 2.0 | כותרת עליונה כמו ב־Word – שונה בעמודים זוגיים ואי־זוגיים, ועמוד ראשון שונה (בלי כותרת ומספר עמוד |
| doc\hfedges.js | 1.9 | כותרת עליונה ותחתונה בפריסת הדפסה כמו ב־Word (w:pgMar w:header / w:footer): |
| doc\indexdata.js | 1.8 | נתוני מפתח העניינים – מכל ערך מסומן (index_entry) בגוף ובביאורים. |
| doc\model.js | 21.4 | הגדרות חיבור: מערכות הערות, סגנונות, עימוד ותבניות |
| doc\notelook.js | 8.8 | מראה כותרות הצד והמפריד שמעל ההערות. |
| doc\outlinelevel.js | 0.5 | רמת חלוקה – כותרת לפי הרמה שלה, ופסקה רגילה עם outline (1–4) כמו כותרת באותה רמה: |
| doc\pagerules.js | 2.6 | כללי עימוד לפי כוונה (docs/NEXT-PLANS.md, סעיף 1) – כלל אחד לשני המנועים: |
| doc\paraframe.js | 4.6 | מסגרת הפסקה כמו ב־Word – הזחה מהסוף (w:ind end), גבול (w:pBdr), רקע (w:shd) ותחנות טאב עם מוליך (w:tabs). |
| doc\runfx.js | 6.6 | אפקטים של גופן כמו ב־Word – סוג וצבע קו תחתון, קו חוצה כפול, טקסט מוסתר, הגבהה/הנמכה בנקודות, |
| doc\sample.js | 12.3 | חיבור לדוגמה – מדגים את יכולות התוכנה (התוכן מתאר את התוכנה עצמה) |
| doc\schema.js | 27.2 | סכמת המסמך של ״כתביא״ |
| doc\sections.js | 3.7 | מקטעים כמו ב־Word. צומת section_break פותח מקטע חדש; המאפיינים שלו חלים על המקטע שאחריו |
| doc\targets.js | 3.0 | יעדים בתוך החיבור – למה אפשר לקשר ולהפנות: כותרת, סעיף ממוספר, ביאור, סימנייה. |
| doc\wordhints.js | 4.6 | רמזי עיצוב של כתביא בקובץ Word. עיצוב פסקה ש־Word לא מכיר נשמר בחלק נסתר של הקובץ, ובמסמך עצמו |
| editor\autolist.js | 3.8 | מספור אוטומטי כמו ב־Word: בתחילת פסקה רגילה מקלידים "1." / "א." / "(ב)" ואחריהם רווח – הפסקה הופכת לרשימה |
| editor\bidi.js | 5.2 | כיווניות: אנגלית ומספרים בתוך עברית בלי בלבול, וכיוון פסקה כמו ב־Office. |
| editor\bracketlive.js | 2.5 | עיצוב סוגריים בזמן ההקלדה: כשמקלידים סוגר שיש לו פותח באותה פסקה, הזוג מעוצב לפי ההגדרה של אותו סוג |
| editor\colstag.js | 2.9 | תווית בשוליים לפסקה עם טורים משלה ("2 טורים ▾"), כדי לראות ולנהל טורים לפסקה (docs/COLUMNS-PLAN.md). |
| editor\comments.js | 1.0 | הערות מגיה בעורך – ריחוף מציג את ההערה (title), Ctrl+לחיצה פותחת את רשימת ההערות. doc/comments.js |
| editor\document.js | 8.4 | העורך הראשי: מצב ProseMirror, תוספים, טיפול בעסקאות ועדכון כל הרכיבים אחרי שינוי |
| editor\figure.js | 5.5 | תמונה בחיבור: צורת התצוגה המשותפת לעורך, לעמודים ולייצוא HTML, |
| editor\fixedformat.js | 2.0 | "כתיבה בעיצוב קבוע": כשהמתג דלוק, הטקסט שמקלידים מקבל עיצוב קבוע ולא את העיצוב של הטקסט שלידו – |
| editor\hebletters.js | 3.8 | אותיות מיוחדות (גדולה, קטנה, תלויה, נו"ן הפוכה) ודיבור המתחיל אוטומטי. |
| editor\imageview.js | 8.6 | תמונה בעורך: ידיות לשינוי גודל, סרגל קטן כשהתמונה מסומנת, הכנסה מהדבקה ומגרירה |
| editor\linebox.js | 4.4 | A view decoration reserves the space for the editor, which stays outside |
| editor\markermove.js | 7.5 | הזזת ציון ידנית – הציון עובר למקום אחר, ותוכן הביאור עובר איתו (לא נמחק ולא מתנתק) |
| editor\metastep.js | 0.5 | Metadata shares the same undo stack as writing. Its position map is empty: |
| editor\navhistory.js | 2.2 | "חזרה למקום הקודם" כמו ב־Word (Ctrl+Alt+Z / Shift+F5 ב־Word): כל קפיצה רחוקה של הסמן בלי שינוי טקסט |
| editor\notes\create.js | 5.7 | ביאורים: מיקום הציון (לא באמצע מילה), יצירת ביאור, החלפת מערכת, ביאור מקונן |
| editor\notes\find.js | 3.8 | ביאורים: איתור, פתיחה לפי מזהה, מעבר לביאור הבא/הקודם ולעוגן, מחיקה מפורשת |
| editor\notes\fold.js | 3.9 | פתיחה וסגירה של ביאורים בתצוגה "בזרימה" (docs/WRITEVIEW-PLAN.md, שלב 4). סגור = הציון בלבד; פתוח = התוכן בתוך הטקסט. |
| editor\notes\groups.js | 1.4 | שלוש קבוצות ביאורים, מובחנות בכל המצבים (docs/WRITEVIEW-PLAN.md, החלטה 8): |
| editor\notes\keys.js | 3.8 | ביאורים: Backspace ליד ציון, ו־Delete של אות שלמה עם ניקוד |
| editor\notes\rename.js | 2.2 | עריכת שם ההערות (שם המערכת) ישירות מכותרת תיבת הכתיבה – לחיצה על השם, Enter לשמירה, Esc לביטול. |
| editor\notes\view.js | 18.6 | ביאורים: העורך הפנימי (NoteView – חלונית, בשורה, בלוח), סגירה, צורת העריכה של מערכת, מקשים |
| editor\notes.js | 0.4 | ביאורים והערות: תצוגת ציון, עורך פנימי, פתיחה וסגירה – חזית. |
| editor\paracarry.js | 4.2 | כתיבה ברצף. |
| editor\paste.js | 8.3 | הדבקה, העתקה וקיצורי פתיחת ביאור בהקלדה. |
| editor\pastehtml.js | 3.2 | הדבקה מבחוץ (Word, אתרים): העיצוב שבתוך הטקסט מגיע ב־style, ומנתח הסכמה מכיר רק את הסימון של כתביא |
| editor\place.js | 1.5 | Remember a writing position separately from the book and its undo history. |
| editor\plugins.js | 16.9 | תוספי עורך: מזהים יציבים, מספור, דיבור המתחיל, סל הערות יתומות |
| editor\seifnum.js | 7.7 | מספור סעיפים אוטומטי (לפי סגנון הפסקה) והמרת מספרים שהוקלדו ביד למספור אוטומטי. |
| editor\styleselect.js | 5.0 | בחירת כל הטקסט בסגנון מסוים (כמו "בחר את כל המופעים" ב־Word), כדי להחיל עליו עיצוב בבת אחת. |
| editor\tabstops.js | 1.2 | תחנות טאב בעורך – בפסקה עם תחנה בסוף השורה כל תו טאב עטוף ב־span.tabch (והאחרון .last), כמו בעימוד, |
| editor\textops.js | 6.3 | פעולות על טקסט בכל החיבור: מציאת זוגות סוגריים, והחלת סגנון על מילה שנמצאה בחיפוש. |
| editor\workbench.js | 3.8 | שולחן עבודה לביאורים: העברת ביאור פתוח למערכת או למקום אחר |
| editor\xref.js | 3.8 | קישורים והפניות צולבות בעורך. |
| extensions\tools.js | 4.2 | Declarative extensions. Files contain data only. They never run scripts. |
| io\archive.js | 11.3 | מציאת רצפי מילים זהים באמצע שנערך. בפסקאות ארוכות מאוד גודל הטבלה מוגבל. |
| io\disk.js | 12.4 | גשר לשרת המקומי של המפעיל (windows-exe-go/server.go). |
| io\docx\comments.js | 2.7 | קריאת הערות מ־Word (comments.xml + commentRangeStart/End) להערות מגיה של כתביא (doc/comments.js). |
| io\docx\drawings.js | 5.7 | תמונות, תיבות טקסט ואובייקטים בקריאת Word (הוצא מ־read.js כדי שיישאר קטן; בלי שינוי בהתנהגות). |
| io\docx\frame.js | 2.2 | קריאת מסגרת הפסקה מ־Word – w:ind end, w:pBdr, w:shd, w:tabs → indentEnd / border / borderColor / shade / tabs (doc/paraframe.js) |
| io\docx\lists.js | 4.9 | רשימות ממוספרות מ־Word – numId → abstractNum → סוג המספור לכל רמה, |
| io\docx\paraextras.js | 1.0 | מאפייני פסקה מ־Word שנוספו בכתביא (קריאה): ריווח "לפחות", בלי רווח בין פסקאות באותו סגנון, |
| io\docx\parts.js | 9.3 | קריאת חבילת docx: zip, גיאומטריית עמוד, תמונות, מטא־נתונים של כתביא, כותרת |
| io\docx\read.js | 26.6 | readDocx – המרת מסמך Word למסמך כתביא |
| io\docx\refs.js | 9.4 | קריאת קישורים, סימניות, הפניות, מפתח ותוכן עניינים מ־Word (הכתיבה – io/export/docx.js + docxrefs.js). |
| io\docx\sections.js | 3.2 | מקטעים ב־Word → מעברי מקטע של כתביא (doc/sections.js). |
| io\docx\wordpara.js | 8.3 | מצב תאימות Word בקריאה – סגנונות, עיצוב ריצות ופסקאות של המסמך עצמו, |
| io\docx.js | 0.2 | קריאת קובצי Word – חזית. |
| io\export\docx.js | 29.1 | ייצוא DOCX (exportDOCX ומאפייני ריצה): גוף המסמך – ריצות, פסקאות, בלוקים, מקטעים, הערות שוליים/סיום. |
| io\export\docxcomments.js | 3.0 | הערות מגיה ל־Word – comments.xml אמיתי: commentRangeStart לפני הטקסט המוערך, commentRangeEnd אחריו |
| io\export\docxframe.js | 1.5 | מסגרת הפסקה ב־Word – w:pBdr, w:shd, w:tabs (doc/paraframe.js). נקרא מ־pPr ב־io/export/docx.js; הקריאה – io/docx/frame.js. |
| io\export\docxhf.js | 4.2 | כותרות עליונות ותחתונות ב־Word – header/footer 1 (אי־זוגי), 2 (זוגי), 3 (עמוד ראשון), |
| io\export\docximages.js | 5.5 | תמונות ב־Word – בשורה, עטופות (floatRun נכנס לפסקה הבאה), מעוגנות לראש/תחתית העמוד, חיתוך. |
| io\export\docxnumbering.js | 2.0 | רשימות ממוספרות ב־Word – numbering.xml (abstractNum לכל סוג, num לכל רשימה). |
| io\export\docxpackage.js | 10.1 | אריזת קובץ ה־DOCX – Content_Types, קשרים, settings, core, customXml (הגדרות כתביא), zip. |
| io\export\docxpara.js | 0.8 | מאפייני פסקה של Word שנוספו בכתביא – משותף ל־io/export/docx.js ול־word/wordmode/write.js (לפי הסדר של CT_PPr) |
| io\export\docxrefs.js | 7.8 | מבני Word אמיתיים לקישורים ולהפניות (ייצוא DOCX): |
| io\export\docxstyles.js | 4.8 | styles.xml – ברירות מחדל, כותרות 1–4, סגנון לכל מערכת ביאורים ("כתביא – <שם>"), הערות, תוכן ומפתח. |
| io\export\docxwarn.js | 4.2 | "מה עלול להשתנות ב־Word" – רשימה קצרה בחלון הייצוא (io/fileops/export.js), לפי החיבור ולפי הבחירות בחלון. |
| io\export\roundtrip.js | 5.2 | בדיקה הלוך־חזור ל־Word – מייצאים את החיבור ל־DOCX, קוראים את הקובץ בחזרה (אותו קורא של "פתיחה"), |
| io\export\text.js | 7.8 | ייצוא HTML וטקסט/Markdown |
| io\export\xmlesc.js | 1.0 | בריחת XML לכל כותבי ה־DOCX (io/export/docx*.js) |
| io\export.js | 0.2 | ייצוא: HTML, טקסט, Markdown, Word (DOCX) – חזית. |
| io\fileops\choice.js | 0.7 | חלון בחירה עם כמה כפתורים (null = ביטול) |
| io\fileops\content.js | 1.5 | @param {ArrayBuffer\|Uint8Array} bytes @returns {Promise<string\|null>} |
| io\fileops\drafts.js | 3.9 | טיוטות ויומן עריכות (שחזור אחרי סגירה) |
| io\fileops\export.js | 8.7 | ייצוא ומטפל בהערות יתומות |
| io\fileops\open.js | 22.9 | פתיחה: Word, קבצי ktav/טקסט, מסמך חדש, טיוטות וגרסאות |
| io\fileops\picker.js | 0.5 | @typedef {{name:string, getFile:()=>Promise<File>, createWritable:()=>Promise<FileSystemWritableFileStream>,isSameEntry?:(other:object)=>Pro |
| io\fileops\recent.js | 1.8 | רשימת הקבצים האחרונים (prefs.recentFiles): כל קובץ שנפתח או נשמר דרך המפעיל (נתיב אמיתי בדיסק). |
| io\fileops\restore.js | 1.2 | @typedef {{lastModified:number, size:number}} FileStamp |
| io\fileops\save.js | 11.3 | שמירה: שמירה, שמירה בשם, שמירה אוטומטית, שמירה ל־docx |
| io\fileops\stylemap.js | 5.2 | מיפוי סגנונות בהמרת קובץ Word לעותק כתביא: לכל סגנון פסקה שבקובץ – סגנון של כתביא, או "כמו שהוא" (גוף, עם העיצוב |
| io\fileops\tabs.js | 11.7 | לשוניות: יצירה, מעבר, סגירה, יציאה מהיישום, כותרת החלון |
| io\fileops\target.js | 1.4 | @typedef {{name:string, disk?:boolean,path?:string,isSameEntry?:(other:object)=>Promise<boolean>}} TargetIdentity |
| io\fileops\templates.js | 5.1 | "שמירה כתבנית" – ההגדרות של החיבור (סגנונות, עימוד, מערכות ביאורים, פרופילים) ואם רוצים גם התוכן, |
| io\fileops.js | 0.6 | ניהול חיבורים פתוחים, שמירה, פתיחה, טיוטות וגרסאות – חזית. |
| io\mergedocx.js | 6.8 | איחוד כמה מסמכי Word לחיבור אחד. הסדר הראשוני לפי המספר שבשם הקובץ – ספרות או אותיות (סימן יב, סימן יג...), |
| io\storage.js | 19.3 | שמירה: פורמט קובץ, IndexedDB (טיוטות, גרסאות), העדפות אישיות |
| layout\adaptive.js | 9.9 | עימוד מסתגל: המסמך הופך לרשומות זרימה (flow/records.js), והן נשפכות לעמודים (flow/pageflow.js) |
| layout\engine\api.js | 4.5 | ממשק פשוט: layoutDocument ומקטעי פרקים |
| layout\engine\lines.js | 6.0 | מיקומי שורות בזרם, תחילת שורה בחלון, שכפול לחלון |
| layout\engine\measure.js | 13.9 | מבנה הפריסה (geometry) ובניית הזרמים ומדידתם |
| layout\engine\pages.js | 11.0 | בניית העמודים, מספרי עמוד וכותרות עליונות |
| layout\engine\paginate.js | 5.5 | חלוקה לעמודים (paginate) |
| layout\engine\serialize.js | 8.9 | סידור המסמך ל־DOM של מנוע העימוד (makeSerializer) |
| layout\flow\bandlayout.js | 18.6 | ---- עימוד דף גמרא, שולחן ערוך וטקסט מקביל, עם הביאורים בתחתית העמוד ---- |
| layout\flow\footlanes.js | 12.8 | חלק מ־FootLayout (פוצל מ־footlayout.js בלי שינוי): טורים בגוף, הנחת הביאורים באזור התחתון ובדיקת המסלולים. |
| layout\flow\footlayout.js | 23.3 | ---- עימוד "גוף למעלה, ביאורים למטה" (משנה ברורה ותבנית רגילה) ---- |
| layout\flow\grouplayout.js | 4.9 | עימוד לפי קבוצות (דף גמרא, שולחן ערוך, טקסט מקביל, עמודות): כל פסקה עם הביאורים שלה, ברצף |
| layout\flow\pagefinish.js | 3.5 | גימור העמודים אחרי העימוד: כותרת רצה לפי הפרק, דף שער על עמוד שלם |
| layout\flow\pageflow.js | 5.1 | העמודים והעמודות שהעימוד ממלא: יצירת עמוד חדש (כותרת רצה, מספר עמוד, שוליים), מקום פנוי ורצועות |
| layout\flow\records.js | 10.4 | הפיכת המסמך לקבוצות של רשומות זרימה: גוף כל פסקה וביאוריה לפי נתיב (ימין, שמאל, תחתון, שוליים, סוף) |
| layout\flow\stream.js | 11.6 | יחידות הזרימה בעימוד: כל קטע מחזיק טווח חצי־פתוח בצומת המקור שלו, |
| layout\justify.js | 6.2 | סולם יישור ומפת שורות מרווחות. |
| layout\layout.js | 0.9 | מנוע העימוד של ״כתביא״ – חזית. |
| layout\refpages.js | 1.7 | מספרי עמודים שידועים רק אחרי העימוד – תוכן העניינים (.tocp), הפניה לעמוד (.xref[data-show=page]) |
| layout\typography.js | 12.3 | A float with a rectangular exclusion on line two only. |
| leaflet\flow.js | 3.4 | שפיכת טקסט של סיפור לשרשרת מסגרות (וטורים בתוך מסגרת), עם עטיפה סביב אובייקטים. |
| leaflet\model.js | 8.9 | עלון בעימוד חופשי – מבנה הנתונים, קטגוריות ותבניות. |
| leaflet\plugin.js | 2.6 | עריכת סיפור אחד של עלון בתוך המסגרת: שאר הסיפורים מוסתרים, הסמן נשאר בתוך הסיפור, |
| main.js | 12.1 | ״כתביא״ – נקודת הכניסה. מרכיבה את הממשק מתוך המחלקות שבתיקיות ui/, editor/ ו־app/. |
| styles\01-base.css | 3.0 | בסיס: משתנים, גופן, כפתורים ושדות, אייקונים (סודר לפי נושא – tools/css-topics.py) |
| styles\02-shell.css | 23.1 | מעטפת: שורת כותרת, לשוניות מסמכים, סרגל, שורת מצב, חלוניות צד (סודר לפי נושא – tools/css-topics.py) |
| styles\03-editor.css | 26.2 | העורך: פסקאות, ביאורים, הערות מגיה, קישורים, טאבים, הזחות, אות פתיחה (סודר לפי נושא – tools/css-topics.py) |
| styles\04-pages.css | 17.8 | עמודי הספר: העימוד התורני, דף שער, תצוגה מקדימה (סודר לפי נושא – tools/css-topics.py) |
| styles\05-pagewrite.css | 12.4 | דפים בכתיבה ופריסת הדפסה (סודר לפי נושא – tools/css-topics.py) |
| styles\06-print.css | 3.9 | הדפסה (סודר לפי נושא – tools/css-topics.py) |
| styles\07a-settings.css | 11.0 | הגדרות והתאמת הממשק: הגדרות, מערכות ביאורים, קיצורים, סרגל וגישה מהירה, ערכות (לפי נושא – tools/css-topics.py --split07) |
| styles\07b-pages.css | 3.7 | עמודים ועימוד: תצוגת העמודים, ניסוי עימוד, התאמה לעמודים, הכנה להדפסה, מפת עמודים (לפי נושא – tools/css-topics.py --split07) |
| styles\07c-files.css | 2.9 | קבצים: מסמך חדש ותבניות, דוגמאות, גרסאות, איחוד וייבוא Word, חלונית עבודה (לפי נושא – tools/css-topics.py --split07) |
| styles\07d-format.css | 10.4 | עיצוב ותוכן: סגנונות, גופנים, צורת ביאורים, טורים, מקטעים, טבלאות, תמונות, מפרידים, הפניות, הערות מגיה, כותרות (לפי נושא – tools/css-topics. |
| styles\07e-dialogs.css | 23.7 | חלונות: מסגרת, טפסים, לשוניות פנימיות, תפריטים, הודעות, פלטת פקודות, חיפוש, סיור (לפי נושא – tools/css-topics.py --split07) |
| styles\08-word-leaflet.css | 7.5 | מצב Word ועלונים (סודר לפי נושא – tools/css-topics.py) |
| styles\09-writeview.css | 5.9 | שני בוררים לחלון הכתיבה והבחנה בין קבוצות הביאורים (docs/WRITEVIEW-PLAN.md) |
| styles\10-a11y.css | 2.8 | נגישות – פועל רק כשהמשתמש ביקש זאת ב־Windows; במצב רגיל אין שום שינוי |
| styles\11-office-lab.css | 34.1 | מעטפת כתביא: מבנה אופיס ומבנה קלאסי, עם שפת עיצוב משותפת. |
| styles\11-office.css | 8.7 | מראה אופיס (app.prefs.look = 'office'; body.look-office): חיפוש פקודה באמצע שורת הכותרת, לשוניות עם קו כחול, |
| ui\bookmarks.js | 3.0 | Bookmarks point at stable blocks or notes, so paragraph reordering needs no remapping. |
| ui\contextmenu.js | 8.5 | תפריטי לחיצה ימנית (בעורך, בעמוד ובביאור) |
| ui\dialogs\bytype.js | 7.8 | עיצוב לפי סוג תוכן – יישור, שורה אחרונה במרכז, גופן, גודל וריווח לכל הטקסט הראשי או לכל ביאורי מדור מסוים בבת אחת. |
| ui\dialogs\columns.js | 10.5 | חלון "טורים" כמו "טורים נוספים" ב־Word: דגמים, מספר טורים (עד 6), רווח, קו בין הטורים, ו"חל על": |
| ui\dialogs\comments.js | 4.0 | הערות מגיה – הוספה על טקסט מסומן, מחיקה, עדכון הרשימה. הרשימה עצמה – בחלונית הצד (ui/shell/commentspane.js). doc/comments.js |
| ui\dialogs\controls.js | 3.7 | פקדים משותפים לחלונות: בורר, מספר, טקסט, תיבת סימון, שורה, טווחי שוליים |
| ui\dialogs\fontdlg.js | 8.9 | חלון גופן (Ctrl+D). עבר לכאן מ־paragraph.js, ונוסף חלק "אפקטים" כמו ב־Word – סוג וצבע קו תחתון, |
| ui\dialogs\headers.js | 3.5 | חלון "כותרת עליונה" כמו ב־Word: טקסט לעמוד אי־זוגי ולזוגי, "שונה בזוגי ובאי־זוגי", "עמוד ראשון שונה". |
| ui\dialogs\info.js | 4.9 | ספירת מילים ועזרה |
| ui\dialogs\innertabs.js | 1.2 | לשוניות פנימיות בחלון ארוך (למשל חלון הפסקה) – כל לשונית היא טופס .frm; כולן בתוך ה־DOM (מוסתרות), כך שכל השדות נשמרים יחד. |
| ui\dialogs\margins.js | 4.3 | "שוליים ▾" ברצועה (כמו ב־Word): שוליים מוכנים, ו"שוליים מותאמים…" – חלון קטן עם תצוגה מקדימה של עמוד. |
| ui\dialogs\paraframe.js | 4.3 | חלק "מסגרת וטאבים" בחלון הפסקה (שתי לשוניות – "גבול ורקע" ו"טאבים") – הזחה מהסוף, גבול, צבע גבול, רקע, תחנות טאב עם מוליך (doc/paraframe.js) |
| ui\dialogs\paragraph.js | 16.1 | חלון פסקה: ריווח, הזחה מיוחדת, עדכון סגנון מהפסקה; חלון גופן |
| ui\dialogs\recent.js | 4.7 | חלון "קבצים אחרונים" – הקבצים שנפתחו או נשמרו לאחרונה (נעוצים למעלה), עם תיקייה וזמן. |
| ui\dialogs\refs.js | 13.7 | חלונות ההפניות – קישור (Ctrl+K), הפניה צולבת, סימון ערך למפתח, מפתח עניינים, תוכן עניינים. |
| ui\dialogs\section.js | 4.5 | חלון מעבר מקטע – איפה המקטע מתחיל, כמה טורים, רווח בין טורים ושוליים משלו (ריק = כמו בחיבור). |
| ui\dialogs\settings\common.js | 8.3 | הגדרות › נפוץ: גוף החיבור, עמוד ושוליים, פתיחה ושמירה |
| ui\dialogs\settings\keys.js | 2.0 | הגדרות › קיצורי מקלדת |
| ui\dialogs\settings\layout.js | 22.8 | הגדרות › עימוד ומדורים |
| ui\dialogs\settings\look.js | 1.6 | הגדרות › עיצוב הממשק: המראה הרגיל או המראה הניסיוני (11-office-lab.css, מהצוות שעובד על מראה הממשק). |
| ui\dialogs\settings\ribboncust.js | 19.6 | הגדרות › ממשק וסרגל › התאמת הסרגל (הוצא מ־ui.js ועוצב מחדש) |
| ui\dialogs\settings\ribbonsets.js | 3.3 | ערכות עיצוב לממשק – שמירת הסידור הנוכחי (סרגל, הסתרות, סדר, גישה מהירה) בשם, ומעבר בין ערכות. |
| ui\dialogs\settings\styles.js | 6.9 | הגדרות › סגנונות וטיפוגרפיה |
| ui\dialogs\settings\systemform.js | 9.0 | הגדרות › מערכות הערות: הטופס של המערכת הנבחרת (במקום טבלה של 13 עמודות וכרטיסי מפריד נפרדים) |
| ui\dialogs\settings\systems.js | 4.9 | הגדרות › מערכות הערות |
| ui\dialogs\settings\ui.js | 9.9 | הגדרות › ממשק וסרגל, ומודולים |
| ui\dialogs\settings\write.js | 10.5 | הגדרות › כתיבה |
| ui\dialogs\settings.js | 11.7 | חלון ההגדרות (כל הלשוניות) והקלטת קיצור מקלדת |
| ui\dialogs\uicust.js | 9.4 | חלונות קטנים לעיצוב הממשק – שם וסמל, העברה לקבוצה אחרת, בחירת פקודה עם חיפוש |
| ui\dialogs\versions.js | 6.7 | היסטוריית גרסאות וספריית הטיוטות |
| ui\dialogs.js | 0.4 | החלונות של כתביא – חזית. |
| ui\dividerdlg.js | 3.3 | חלון מפריד – כיתוב אופציונלי במרכז + בחירת מראה, עם תצוגה מקדימה. |
| ui\dom.js | 8.3 | רכיבי ממשק בסיסיים: דיאלוג, תפריט, הודעה |
| ui\float.js | 1.3 | מיקום תפריטים וחלוניות צפים עם Floating UI (MIT): מתהפכים ונדחפים כך שלא ייחתכו בקצה המסך, |
| ui\fluentset-1.js | 30.2 | Fluent System Icons (@fluentui/svg-icons 1.1.348), Copyright (c) 2020 Microsoft Corporation, MIT License – |
| ui\fluentset-2.js | 18.2 | Fluent System Icons (@fluentui/svg-icons 1.1.348), Copyright (c) 2020 Microsoft Corporation, MIT License – |
| ui\fluentset.js | 5.4 | Fluent System Icons (@fluentui/svg-icons 1.1.348), Copyright (c) 2020 Microsoft Corporation, MIT License – |
| ui\fontpicker.js | 3.9 | בורר גופנים עם תצוגה מקדימה – כל גופן מוצג בשמו ובדוגמה עברית באותו גופן (המוטמעים וגם המותקנים במחשב). |
| ui\icons.js | 2.2 | אייקונים אחידים (SVG מונוכרומי מ־Lucide) במקום אמוג'ים צבעוניים של Windows. הנתונים – iconset.js (נוצר ב־tools/gen-icons.py). |
| ui\iconset.js | 18.1 | ערכת אייקונים אחידה (Lucide, רישיון ISC – ראו vendor/lucide-LICENSE.txt). נוצר ב־tools/gen-icons.py; לא לערוך ביד. |
| ui\imagedlg.js | 7.6 | מאפייני תמונה וחיתוך |
| ui\leaflet\leafview.js | 3.3 | חלון העלון – עמודים עם מסגרות חופשיות. |
| ui\leaflet\newdoc.js | 6.2 | "מסמך חדש" לפי קטגוריות: ספר תורני, עלון, מודעה/הזמנה – לכל אחת תבניות מוכנות |
| ui\leaflet\view\actions.js | 12.7 | חלק מהמחלקה LeafletView – השיטות מצטרפות אליה ב־leafview.js (composeParts). |
| ui\leaflet\view\bar.js | 13.4 | חלק מהמחלקה LeafletView – השיטות מצטרפות אליה ב־leafview.js (composeParts). |
| ui\leaflet\view\input.js | 6.1 | חלק מהמחלקה LeafletView – השיטות מצטרפות אליה ב־leafview.js (composeParts). |
| ui\leaflet\view\shared.js | 4.3 | עזרים משותפים לחלון העלון. הועברו כמות שהם מ־leafview.js |
| ui\leaflet\view\view.js | 12.4 | חלק מהמחלקה LeafletView – השיטות מצטרפות אליה ב־leafview.js (composeParts). |
| ui\notes\footarea.js | 2.2 | הערות שוליים בתחתית דף הכתיבה, כמו ב־Word: כל ביאור במערכת מסוג "הערות שוליים" (role: foot) |
| ui\notes\notepanel.js | 2.0 | חלונית הערה תחתונה (מצב עריכה "panel"): עורך הביאור נפתח בתחתית חלון הכתיבה |
| ui\notes\notesdesk.js | 24.1 | שולחן הביאורים: עריכת כל הביאורים ברצף, כל אחד עם ההקשר שלו בגוף. |
| ui\notes\notesform.js | 9.2 | "צורת המפרשים" – מקום אחד וברור לבחירת צורת כל מדור ביאורים: |
| ui\notes\quicknotes.js | 4.7 | מקום הסרגל (למעלה / למטה / בצד) וקיפול בחץ |
| ui\notes\sideheads.js | 13.7 | עיצוב כותרות הצד ומפריד ההערות, עם תצוגה מקדימה חיה. |
| ui\pages\booklet.js | 7.3 | הדפסת חוברת (docs/NEXT-PLANS.md, סעיף 5) – סידור העמודים המוכנים להדפסה (#print-root) לגיליונות לקיפול: |
| ui\pages\fitpages.js | 5.2 | התאמה למספר עמודים – מחפש מקדם גודל כתב (ומעט ריווח שורות) שבו החיבור נכנס ב־N עמודים |
| ui\pages\fragmentedit.js | 2.1 | Each input corresponds to one marked run in the visible fragment. Preserve |
| ui\pages\layoutTrial.js | 8.1 | ניסיון עימוד – שינוי הגדרות על עותק והשוואה לפני אישור |
| ui\pages\layoutprofiles.js | 4.3 | Keep existing system IDs and content. Presets apply properties to matching |
| ui\pages\loosemap.js | 2.8 | מפת שורות מרווחות – סימון צבעוני בעמודים על שורות שהרווחים בהן רחבים מדי. |
| ui\pages\onpage.js | 12.3 | כתיבה על הדף – עורכים ישירות בעמודי הספר המעומדים (עימוד אמיתי, כמו שיודפס). |
| ui\pages\pagecheck.js | 2.4 | בדיקת דף – אובייקטים שחורגים או חופפים בתצוגת דפים בכתיבה |
| ui\pages\pageview.js | 23.7 | תצוגת העמודים: עימוד מתעדכן, ניווט, הדפסה |
| ui\pages\pagewrite\colbal.js | 11.0 | טורים שנגמרים בדיוק באותו גובה (פריסת הדפסה). הדפדפן מאזן טורים עד כדי שורה (או יותר, בגלל רווחים בין פסקאות), |
| ui\pages\pagewrite\cols.js | 8.7 | טורים בדפי הכתיבה (פריסת הדפסה, ובעימוד התורני בתבנית "רגיל" – כמו בחלונית העימוד). כל העורך (.ProseMirror) הוא מיכל CSS columns מאוזן; בלוק |
| ui\pages\pagewrite\headrep.js | 1.3 | שורת כותרת של טבלה שחוזרת בראש כל עמוד בפריסת הדפסה – עותק של שורות הכותרת בתוך גבול העמוד (tr.pw-w.pw-row) |
| ui\pages\pagewrite\heads.js | 2.8 | כותרת רצה ומספר עמוד בדפי הכתיבה בפריסת הדפסה – לפי אותן הגדרות עמוד שהעימוד התורני משתמש בהן |
| ui\pages\pagewrite\live.js | 10.4 | שיטות של PageWrite (דפי הכתיבה), לפי נושא. המחלקה עצמה ב־pagewrite.js מצרפת את כל החלקים (composeParts). |
| ui\pages\pagewrite\margin.js | 9.3 | שיטות של PageWrite (דפי הכתיבה), לפי נושא. המחלקה עצמה ב־pagewrite.js מצרפת את כל החלקים (composeParts). |
| ui\pages\pagewrite\measure.js | 25.6 | שיטות של PageWrite (דפי הכתיבה), לפי נושא. המחלקה עצמה ב־pagewrite.js מצרפת את כל החלקים (composeParts). |
| ui\pages\pagewrite\mirror.js | 3.6 | שוליים מראה בפריסת הדפסה (layout.page.mirror, כמו בעימוד הספר: layout/engine/measure.js geometry). |
| ui\pages\pagewrite\notesacc.js | 6.6 | הועבר כמות שהוא מ־pagewrite.js |
| ui\pages\pagewrite\refs.js | 5.2 | בפריסת הדפסה מספרי העמודים באים מדפי הכתיבה: תוכן העניינים, מפתח העניינים (לפי עמודים) והפניה לעמוד |
| ui\pages\pagewrite\render.js | 26.1 | שיטות של PageWrite (דפי הכתיבה), לפי נושא. המחלקה עצמה ב־pagewrite.js מצרפת את כל החלקים (composeParts). |
| ui\pages\pagewrite\shared.js | 3.9 | חלקים משותפים לתצוגת הדפים לכתיבה (תוסף ProseMirror, קבועים ועזרים). הועבר כמות שהוא מ־pagewrite.js |
| ui\pages\pagewrite\sides.js | 4.7 | שיטות של PageWrite (דפי הכתיבה), לפי נושא. המחלקה עצמה ב־pagewrite.js מצרפת את כל החלקים (composeParts). |
| ui\pages\pagewrite.js | 20.6 | תצוגת דפים לכתיבה. התכנון המלא: docs/PAGEWRITE.md |
| ui\pages\pdfprint.js | 7.4 | הדפסה דרך PDF. כל נקודות ההדפסה (עמודי הכתיבה, עמודי הספר וההפקה לדפוס, העלון) בונות את #print-root כמו קודם |
| ui\pages\polish.js | 7.8 | ליטוש עמוד: כלים ידניים להתאמת העימוד, שנשמרים כמאפייני פסקה ולכן לא נשברים כשממשיכים לכתוב. |
| ui\pages\preflight.js | 22.3 | בדיקה לפני הדפסה – רשימת ממצאים חיה, עם תיקון בלחיצה כשאפשר. |
| ui\pages\press.js | 3.2 | הפקה לדפוס: PDF בגודל העמוד המדויק, עם גלישה וסימני חיתוך לבית הדפוס. |
| ui\pages\printlayout.js | 3.9 | פריסת הדפסה – מצב עימוד לחיבור, כמו "פריסת הדפסה" ב־Office. |
| ui\pages\printmode.js | 1.4 | בחירת הדפסה – הדפסת דפי הכתיבה כפי שהם או העימוד המלא |
| ui\pages\printpreview.js | 7.0 | תצוגה מקדימה להדפסה / PDF – הגיליונות בדיוק כפי שיישלחו להדפסה (אותו בונה כמו ההדפסה עצמה), |
| ui\pages\printready.js | 3.3 | אשף "מוכן להדפסה" – בוחרים למה מדפיסים, כתביא בודקת ומתקנת, ואז פותחת את ההפקה המתאימה |
| ui\pages\proofReview.js | 4.3 | סקירת הגהה – מדורים מוסתרים, ביאורים ריקים ובעיות לפני הדפסה |
| ui\pages\standardpage.js | 3.1 | הגדרת עמוד – מידות, שוליים וכריכה |
| ui\pages\standardprint.js | 13.6 | Construct printable sheets from the visible editor. Keep adjoining paragraphs |
| ui\pastemenu.js | 2.7 | אפשרויות הדבקה חד־פעמיות כמו ב־Word: אחרי הדבקה מופיע ליד הסמן כפתור קטן 📋, ובו |
| ui\shell\alertbar.js | 2.3 | פס התראה קבוע מעל המסמך (כמו סרגל "מסמך Word") – להתראות שדורשות תשומת לב ולא צריכות להיעלם אחרי כמה שניות: |
| ui\shell\backstage.js | 3.0 | "קובץ" במראה אופיס: חלון מלא במקום רצועה – רשימת הפעולות בצד, ושאר הקבוצות של לשונית "קובץ" כאריחים. |
| ui\shell\commentspane.js | 4.1 | הערות מגיה בחלונית הצד (לשונית "הערות" ליד מבנה / ביאורים / סגנונות) – במקום חלון שחוסם את המסמך ונסגר בכל מעבר להערה. |
| ui\shell\docview-state.js | 3.5 | התצוגה של חלון הכתיבה נשמרת לכל חיבור – מחוץ לקובץ (docs/WRITEVIEW-PLAN.md, החלטה 5): |
| ui\shell\docview.js | 1.2 | החלפה מהבורר/מהפקודות: שומר, סוגר ביאור פתוח, מצייר את הביאורים מחדש ומעדכן את שורת המצב |
| ui\shell\errreport.js | 2.0 | דוח תקלות – רשימת השגיאות האחרונות, להעתקה ושליחה (בלי תוכן החיבורים) |
| ui\shell\feedbackpane.js | 9.1 | משוב לבודקים: לשונית בחלונית הצד שבה הבודק כותב הערות על כתביא תוך כדי עבודה, ומדביק צילומי מסך. |
| ui\shell\find.js | 24.5 | חיפוש והחלפה בגוף ובהערות, עם התעלמות מניקוד ומפיסוק |
| ui\shell\findformat.js | 4.1 | חיפוש לפי עיצוב והחלפה בעיצוב (כמו "עיצוב" בחלון החיפוש של Word): סגנון פסקה, סגנון תו, מודגש ונטוי. |
| ui\shell\findspecial.js | 6.1 | סימנים מיוחדים בחיפוש ובהחלפה, כמו ב־Word (^p מעבר פסקה, ^l שבירת שורה, ^t טאב, ^? תו כלשהו, ^# ספרה...), |
| ui\shell\narrow.js | 2.5 | התאמה לחלון צר. |
| ui\shell\outline.js | 11.4 | חלונית מבנה: כותרות, ביאורים, הערות יתומות |
| ui\shell\palette.js | 7.5 | פלטת פקודות (F2). כוכב ליד פקודה = בסרגל הגישה המהירה (מועדפים); בלי חיפוש – המועדפים ראשונים, אחריהם האחרונות |
| ui\shell\quick-access.js | 0.3 | סרגל הגישה המהירה |
| ui\shell\ribbon\build.js | 15.7 | בניית הסרגל: לשוניות, כפתורי פקודה ותפריטים |
| ui\shell\ribbon\custom.js | 13.4 | עיצוב אישי של הסרגל – לשוניות, קבוצות, תפריטים נפתחים, שם וסמל לכל כפתור. |
| ui\shell\ribbon\notes-side.js | 0.5 |  |
| ui\shell\ribbon\rows.js | 2.1 | סידור הקבוצות בסרגל בשורות מאוזנות, כמו ב־Word (בשני המראות – הרצועה נמוכה ומסודרת יותר). |
| ui\shell\ribbon\special.js | 19.4 | פקדים מיוחדים (גופן, גודל, צבעים, סגנון...) ועדכון מצב הכפתורים |
| ui\shell\ribbon\stylegallery.js | 6.6 | גלריית סגנונות בסרגל (מראה אופיס): כרטיסים עם שם הסגנון בגופן שלו, לחיצה מחילה על הפסקה. |
| ui\shell\ribbon\tabs.js | 15.0 | הגדרת הלשוניות, הקבוצות והכפתורים של הסרגל (RIBBON) |
| ui\shell\ribbon.js | 0.3 | הסרגל: לשוניות, קבוצות, כפתורים – חזית. |
| ui\shell\statusbar.js | 9.4 | שורת המצב: ספירת מילים וביאורים, עמודים, מיקום הסמן, כפתורי תצוגה וזום הכתיבה |
| ui\shell\titlebar.js | 9.7 | שורת הכותרת: שם התוכנה, לשוניות החיבורים, כפתור "+" וסרגל הגישה המהירה עם מצב השמירה |
| ui\shell\whatsnew-data.js | 29.6 | מה חדש בכל גרסה – רשומה חדשה בראש בכל הפצה. הוצא מ־whatsnew.js כדי שהקובץ יישאר קטן. |
| ui\shell\whatsnew-old.js | 13.2 | מה חדש בגרסאות 3.25 ומטה (ההמשך של whatsnew-data.js; פוצל כדי שכל קובץ יישאר עד 25KB) |
| ui\shell\whatsnew.js | 5.2 | "מה חדש" אחרי עדכון, וסיור היכרות קצר בהפעלה הראשונה. שניהם מוצעים בהודעה קטנה (לא חלון שחוסם את העבודה). |
| ui\shell\wordbar.js | 4.1 | סרגל "מסמך Word" – מוצג מעל חלון העבודה כשהלשונית הפעילה היא מסמך Word במצב תאימות |
| ui\shell\workspace.js | 15.7 | סביבת העבודה: החלוניות (מבנה, כתיבה, שולחן ביאורים, עמודים), המחיצה ביניהן, התצוגות והזום |
| ui\sortable.js | 1.5 | גרירה לסידור רשימות עם SortableJS (MIT). כפתורי ▲/▼ נשארים לשימוש במקלדת. |
| ui\styles\brackets.js | 8.0 | דיאלוג "עיצוב סוגריים": לכל סוג סוגריים הגדרה משלו – מה לעצב (הסוגריים, התוכן או שניהם), גודל, סגנון תו, |
| ui\styles\notestyles.js | 2.7 | סגנונות הביאורים בחלונית הסגנונות: "גוף הביאורים" (גופן וגודל לכל המערכות) ושורה לכל מערכת ביאורים. |
| ui\styles\stylecard.js | 13.2 | כרטיס עריכת סגנון עם דוגמה חיה |
| ui\styles\stylelist.js | 8.9 | רשימת הסגנונות לבחירה – פשוטה וברורה: |
| ui\styles\stylespane.js | 11.2 | חלונית סגנונות (בחלונית הצד): סגנונות פסקה, כותרות וסגנונות תו בלחיצה, |
| ui\styles\texttools.js | 11.3 | כלי טקסט עברי: הסרת טעמים או ניקוד, גרשיים וגרש אמיתיים, מקף עברי, ניקוי רווחים, |
| util.js | 8.9 | כלי עזר כלליים: מזהים, גימטריה, מספור, ניקוד |
| word\wordimport.js | 13.8 | מצב תאימות Word – פענוח הסגנונות, גופני ערכת הנושא והמספור של מסמך Word, כדי שהמסמך ייפתח במראה שלו. |
| word\wordlists.js | 9.7 | רשימות ממוספרות ותבליטים במסמך Word – כמו ב־Word: |
| word\wordmode\ids.js | 1.3 | מזהים חדשים בשמירה במצב Word – רק מתוך הפנויים. קובץ שנשמר כבר מכתביא מכיל מזהים שכתביא נתנה בפעם |
| word\wordmode\parts.js | 5.2 | במצב Word, אחרי כתיבת גוף המסמך: מספור ההערות לפי הסדר, חלקי ההערות, קשרים, תמונות, רשימות וסגנונות |
| word\wordmode\styles.js | 2.8 | סגנונות חדשים/מעודכנים ל־styles.xml |
| word\wordmode\view.js | 11.4 | מצב תאימות Word: מטא־נתונים, חבילה, מספור ותוויות, CSS |
| word\wordmode\write.js | 14.7 | שמירה נאמנה ל־docx (writeWordDocx) |
| word\wordmode.js | 0.7 | מצב תאימות Word – חזית. |
| word\wordobjects.js | 5.5 | Map ordinary Word paragraphs and text runs across the modern and fallback shapes. |
