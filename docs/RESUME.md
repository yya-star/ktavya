# כתביא • נקודת חזרה – גרסה 3.2 (8 בדצמבר 2026)
## איפה הכול
- `Ktavya-source-X.Y.zip`: קוד המקור (source), המסמכים (docs), דוגמאות ובדיקות. בנייה: `python build.py` בתיקייה source (פלט: KtavYad.html).
- `Ktavya-X.Y.exe`: מפעיל Windows שמכיל את ה־HTML (נבנה מ־`source/windows-exe-go`).
- `Ktavya-Setup-X.Y.exe`: קובץ ההתקנה (`source/installer/ktavya.nsi`).
- כל הגרסאות הקודמות ב־`versions/<מספר>/` בתיקיית הפרויקט.

## מה נעשה ב־3.4
- editor/markermove.js: moveNoteNode (מחיקה+הכנסה בצעד אחד, explicitDelete, closeHistory$), moveMarkerBy (פקודות marker_fwd/back, Alt+Shift+חצים), startMarkerDrag (NoteView: הלחיצה פותחת רק ב־mouseup אם לא הייתה גרירה; אירוע לא אמיתי – מיד).
- paste.regenIds(slice, doc): מזהה ביאור שאינו במסמך נשמר (גזירה).
- note.attrs.look; notelook.sideConf(meta,{parity,look}), settings.sideHeadOdd/Even, sideHead.mirror; adaptive מעצב מחדש כותרות צד (.side-note) לפי זוגיות; sideheads.js: "על מה להחיל".
- system.sepLabel ('name' | טקסט) → decorateRule; sec.align; model.BOOK_PRESETS/applyBookPreset/setBottomColumns (colsManual); FootLayout.fillCols – טורים מאוזנים לביאורי התחתית בעימוד רגיל.
- בדיקה v34.

## מה נעשה ב־3.3
- ui/pages/preflight.js (collect → issues עם fix.run; ensureFonts לפני בדיקת גופנים; fontHasMark בציור קנבס), תג בשורת המצב (installPreflightBadge מ־main.js).
- ui/pages/printready.js (אשף), ui/pages/fitpages.js (חיפוש בינארי על מקדם גודל, layoutDocument על עותק; פקודה fit_n_pages – fit_pages הוא התאמת רוחב ישנה).
- layout.chapterStart {mode none/page/odd/even, level}: records.groups מסמן parity על break; footlayout/grouplayout מוסיפים עמוד blank-page.
- leafview: group (Shift/Ctrl+לחיצה), align/distribute/matchSize, autoContinue.
- בדיקה v33.

## מה נעשה ב־3.2
- נלקח מענף מקביל (בנוי על 3.0): notesdesk (סינון פרק/ביאור פנימי), notelook (ruleStyle/setRuleStyle לפי מערכת, decorateRule), records/layout/pageflow/docstyles (series-rule רק כשיש הגדרה למערכת – exh זהה), pagewrite (מפריד ותפריט לכל מערכת, pw-lab כפתור חזרה), stylespane + ui/styles/stylecard, notepanel, editor/notes.js (nestedOnly, addNestedNote Shift+F4, gotoAnchor, returnOnOtherSeries), ui/pages/pagecheck, fragmentedit, standardprint, standardpage, ui/notes/quicknotes, word/wordobjects + docx.js + wordmode (word_object), convertWord ממיר word_object. לא נלקחו: header ראשון בדפי הכתיבה (firstHeader), המפעיל.
- prefs.writeLayout ברירת מחדל 'pages'. quicknotes: prefs.noteStrip top/bottom/side/off, noteStripClosed, אירוע 'notestrip'.
- run-all: כל בדיקה ישנה מקבלת writeLayout='flow' ו־noteStrip='off' (אם לא הוגדרו), חוץ מבדיקה עם defaults:true (v32). fixture tests/fixtures/v32/boxes.docx (סינתטי, מהענף המקביל).

## מה נעשה ב־3.1
- leafview: מעטפת .ly-sizer בגודל אחרי הזום (הקנבס absolute + scale מ־0,0), ResizeObserver על הגלילה והמעטפת → refreshHandles (updateRect, החלפת target שנותק). busy בזמן גרירה/שינוי גודל/סיבוב – schedule דוחה ציור. commit סוגר קבוצת היסטוריה (tr.setMeta('closeHistory$') – closeHistory לא מיוצא ב־runtime).
- deleteFrame/deletePage אסינכרוניים עם confirmDlg כשנמחק טקסט (storyWords), pruneAssets מוציא תמונות שאין להן מסגרת (באותה עסקה). overflowList/goToFrame, print(force) עם חלון גלישה; exitEdit מודיע על גלישה. print_press בעלון → app.ui.print.
- src/doc/dividers.js (DIVIDER_LOOKS, dividerDOM, dividerText): divider.caption; מפריד ישן בלי כיתוב נשאר <hr> (exh זהה), אחרת div.dvc. ui/dividerdlg.js; handleDoubleClickOn ב־editor/document.js; פקודות divider_caption/divider_edit/divider_<look>.
- fileops: saveCurrent/saveCopy/saveWord מחזירים 'file' / 'download' / null. closeTab(tab,{force}) עם askChoice; saveForClose; exitApp + dirtyTabs; פקודות close_tab (Mod-w), exit_app. globalevents: beforeunload עם preventDefault כשיש tab.dirty (app.exiting / prefs.confirmExit=false מבטלים). המפעיל (Edge/Chrome ‎--app) לא יכול ליירט WM_CLOSE – לכן beforeunload + "יציאה" בתוך התוכנה.
- saveWord: tab.fileStamp {lastModified,size} מ־openWord/אחרי כתיבה; שינוי → עותק/דריסה/ביטול. archive.restore מעביר wordPkg/wordFile. בדיקה v31.

## מה נעשה ב־3.0
- עלון בעימוד חופשי: src/leaflet/ ו־src/ui/leaflet/ (פירוט ב־docs/LEAFLET.md). schema: page_break קיבל story/name. workspace: חלון העלון (app.leaflet) מחליף את חלון הכתיבה והעמודים כש־meta.leaflet. storage.normalizeMeta שומר leaflet. pagewrite/pageview כבויים בעלון.
- ספריות ב־vendor (נבנות במפת הייבוא ב־build.py): moveable, floating-ui, sortablejs, fuse. רישיונות ב־vendor/NOTICES.md.
- ui/float.js (placeFloating) ב־menu(), חלון ביאור צף, תפריט המפריד בתצוגת דפים. ui/sortable.js במדורים, בקבוצות הסרגל ובגישה המהירה (prefs.qa, titlebar.renderQA). palette: Fuse אחרי ההתאמות המדויקות.
- פקודה new = חלון "מסמך חדש" (Alt+N); כפתור + בלשוניות נשאר חיבור תורני ישיר. בדיקות leaflet30, libs30.

## מה נעשה ב־2.15
- src/doc/notelook.js: RULE_STYLES/ruleStyle/setRuleStyle (meta.settings.noteRule; נופל ל־pwSep הישן; ברירת מחדל 'torah'), SIDE_PLACES/LOOKS/ALIGN/COLORS, sideConf/setSideConf (meta.settings.sideHead, נשמר בין תבניות), sideIsLeft, styleSide (מחלקות sh, sh-<look>, sha-<align>).
- layout/flow/pageflow.js: data-rule ו־‎--rw על העמוד, צד ה־flow-margin לפי sideConf (data-side=l|r). flow/records.renderNote מעצב ביאור שוליים. layout.js (classic): notes-rule[data-k] ו־margin-note.
- המפריד מצויר ב־‎::before של הרצועה הראשונה ב־flow-notesbox (מיקום מוחלט, בלי שינוי במידות; exh זהה).
- ui/pages/pagewrite.js: PW_SEPS = RULE_STYLES, placeMargin/lookSide, אזור הלחיצה בשוליים לפי הצד. ui/notes/sideheads.js: sideHeadsDialog עם תצוגה מקדימה. פקודות side_style, rule_style, side_place_*, pw_sep_* (כולל torah/center/thickthin). בדיקה v215.

## מה נעשה ב־2.14
- word/wordimport.js pProps: ind left/right נשמרים כ־ind_start/ind_end (באג מ־2.10: נשמרו כ־ind_left).
- ui/dialogs.js: specialIndentCtl (מחליף את firstLineCtl ואת שורת indent2), tCommon (לשונית "נפוץ", ברירת המחדל של settingsDialog), כותרות frm-sec בלשונית הכתיבה. פקודה indent_none; first_indent/hanging_indent/indent2 שוללות זו את זו. בדיקה v214.

## מה נעשה ב־2.13
- תיקיות חדשות (ראו docs/ARCHITECTURE.md › מבנה התיקיות). מחרוזות הגרסה: src/ui/shell/titlebar.js APP_VERSION, src/io/storage.js GENERATOR, package.json, word-addin/build.sh.
- startup.restoreTabs מעביר wordPkg/wordFile; checkStorageKept (‎?run=N מהמפעיל, runs.txt); בלי שחזור: תצוגה 'write' במקום 'pages'/'notes'. בדיקה restore213.

## מה נעשה ב־2.12
- src/wordlists.js: wordToggleList/wordLevel/wordRestart/wordListKey, numberingAdditions/patchNumbering (abstractNum חדשים מ־1000, meta.wnum.added). WORD_OFF כבר לא כולל list_*. wordimport.bulletChar לפי גופן (SYMBOL_FONT / WINGDINGS).
- src/fonts.js (fontSelect/fillFontSelect בקבוצות, loadSystemFonts מ־fonts.js, queryLocal, hasHebrew בבדיקת canvas). windows-exe-go/fonts.go: writeFontList (תיקיות הגופנים, טבלאות name ו־OS/2, fonts.sig למטמון).
- src/ui/stylelist.js: displayName, usedStyles, describe, fillStyleSelect, newStyleFromPara, wordHeadingStyle; פקודה style_new. wordmode.patchWordStyles (wordNew / wordDirty).
- installer: ProgID Ktavya.Docx, ‎.docx\OpenWithProgids, Applications\Ktavya.exe\SupportedTypes, RegisteredApplications/Capabilities. בדיקה v212.

## מה נעשה ב־2.11
- ctx.logError/app.errors + ui/errreport.js (installErrorLog, errorReport, פקודה error_report); runCommand מציג את הודעת השגיאה. pagewrite apply/handleKeyDown ו־wordNumPlugin עטופים ב־try. activeView מתעלם מעורך הערה שנהרס. document.js dispatch: תופעות לוואי אחרי updateState ב־try.
- startup.ensureFocus; makeTab(opts.atEnd) לחיבור חדש. פתיחה מבחוץ: fileops.setDocTitle/ackOpen (‎·<id> בכותרת ל־3 שניות), watchInbox מקבל גם פריט מ־8 השניות האחרונות; במפעיל: isAppTitle, waitAck (7 שניות), removeInbox ופתיחת חלון חדש עם ‎?open=<id>. בדיקה startup211.

## מה נעשה ב־2.10
- מצב תאימות Word: src/wordimport.js (סגנונות, ערכת נושא, מספור, חתימות), docx.js readDocx(buf,{word:true}) (wordParagraph, wordRunMarks, שמירת XML מקורי לכל פסקה/טבלה/הערה), src/wordmode.js (wordMeta, computeLabels/wordNumPlugin, wordCSS, writeWordDocx, WORD_OFF), ui/wordbar.js, fileops openWord/saveWord/convertWord. סכמה: wnum, wl, סימן wchar. תכנון: docs/WORDMODE.md. בדיקה wordmode.

## מה נעשה ב־2.9
- ui/pagewrite.js: NotesAcc מחלק ביאור ארוך (חלקים {from,count}, carry לעמוד הבא, חלונות .pw-clip, relocateLive). בדיקה pagewrite2.
- פתיחה יחידה: windows-exe-go/main.go (findAppWindow, focusWindow, inbox.json/inbox.js ב־open/), app/startup.js watchInbox (בדיקה כל 1.5 שניות ובחזרה לחלון). בדיקה inbox. לא נבדק עדיין ב־Windows אמיתי.
- installer/ktavya.nsi: DirPre מדלג על בחירת תיקייה בשדרוג.

## מה נעשה ב־2.8
תצוגת דפים בכתיבה (docs/PAGEWRITE.md). קובץ חדש `ui/pagewrite.js`: `PageWrite` (מעבר עימוד מלא או חלקי עם התכנסות, מדידה במצב `.pw-measure`/`.pw-m`, ציור גבולות `.pw-w` כ־Decoration.widget עם מפתח לפי זהות העמוד, עורך ביאור חי אחד, כותרות צד בשכבה `.pw-margin`) ו־`pageWritePlugin` (קישוטים + טווח שהשתנה). חיבורים: `NoteView.selectNode/render` (editor/notes.js) מפנים ל־`app.pageWrite`; `installLineBox` מדלג על `nv.isPage`; `Workspace.setWriteLayout/togglePages` ולשונית `.pages-handle`; פקודות write_pages (Shift+F5), write_flow, pages_panel, side_heading, pw_sep_*, pw_titles. בדיקה: tests/chrome/pagewrite.js.

## מה נעשה ב־2.5
סבב רגרסיה (docs/REGRESSION.md). בדיקות: `tests/chrome/run-all.js` (כל הבדיקות, השוואה ל־`expected/`; `--update` אחרי שינוי מכוון, `--only=a,b`), בדיקות חדשות cmds, ribbon, notes, desk2, review, ui, editing, files, settings, compat, docxreal, docxout (+docxcheck.py), keys (node, מקלדת אמיתית). קבצים: tests/fixtures (5 קובצי Word, compat.json = קבצים שנכתבו בכל גרסה 1.0–2.4, compat-make.js יוצר אותם). תיקונים: `docx.js` (תמונה בתא → אחרי הטבלה, vMerge → תאים ריקים, mc:AlternateContent רק Choice, txbxContent כטקסט, m:t, מונה מספור לפי abstractNum), `notesdesk.js` (Mod-Enter לפני app.handleKey).
**כלל לגרסאות הבאות:** לפני כל הפצה להריץ run-all.js. כשבדיקה נכשלת בגלל שינוי מכוון – להריץ עם `--only=<שם> --update` ולכתוב ב־STATUS מה השתנה. תכונה חדשה = בדיקה חדשה ב־SUITE שב־run-all.js.

## מה נעשה ב־2.4
ראו STATUS.md ("מה חדש ב־2.4"). תיקון `simpleTable` ב־docx.js (widthOf). פתיחה: `Startup.run` ממקד בלשונית prefs.activeTab; prefs.startNew=true = חיבור חדש + הודעה. חיפוש: כפתור אחד, `FindBar.open`. `prefs.notesSide` (ui/ribbon.js, פקודה notes_side). `prefs.sideWidth` + `Workspace.installSideResizer` (ידית .side-resizer). מפעיל: `maximize_windows.go` (EnumWindows/ShowWindow). ktavya.nsi: .onInit שומר בחירות קודמות, taskkill למפעיל, OpenWithProgids. בדיקות חדשות: tests/chrome/docxtbl.js, ui24.js, startup.js (node).

## מה נעשה ב־2.3
ראו STATUS.md ("מה חדש ב־2.3"). גמרא ושו״ע: `BandLayout.around` בונה `div.flow-wrap` עם שני טורי פירוש צפים (`.flow-side.side-a/side-b`, float) והגוף זורם ביניהם (בלי מטמון גבהים לגוף); זנבות פירוש מתחת לגוף רק מעל 4 שורות ואם נשארו 5 שורות מקום. טעינת כל הגופנים לפני המדידה (`fontsReady` ב־adaptive.js). עימוד חוזר: `Reuse` ב־adaptive.js + `pageLog`/`snapshot`/`depGi`/`restore` ב־FootLayout, `state.reuse` בחלונית העמודים, `g.bi` בכל קבוצה (records.js). דף שער: `look` ב־title_page, `TITLE_LOOKS` ו־`title_page_<look>` ב־commands.js, CSS בסוף styles.css. עריכה אחידה: `editMode()` ו־`NOTE_EDIT_MODES` ב־editor/notes.js, `settings.noteEdit`, פקודות `note_edit_<mode>`. בדיקות חדשות: tests/chrome/reuse.js, tp.js.

## מה נעשה ב־2.1
שם חדש: כתביא (Ktavya) בכל הטקסטים הגלויים; הפורמט, מפתחות האחסון והתיקייה ב־LOCALAPPDATA לא השתנו. קובץ התקנה NSIS (source/installer/ktavya.nsi), סמל (windows-exe-go/ktavya.ico + rsrc_windows_amd64.syso), פתיחת קובץ מהמפעיל (main.go › prepareOpen, app/startup.js › openFromLauncher). קבצים: Ktavya-Setup-2.1.exe, Ktavya-2.1.exe, Ktavya-source-2.1.zip, Ktavya-STATUS-2.1.md.

## מה נעשה ב־2.0
ראו STATUS.md ("מה חדש ב־2.0"). קבצים חדשים: layout/flow/bandlayout.js (BandLayout), ui/texttools.js. שינויים: stream.js (מטמון מדידות, אלמנה בביאור, top0/wkey/tail), footlayout.js (run אסינכרוני, lanesOk, commitBody, טורים מאוזנים בשדה cols), adaptive.js (בחירת המנוע, Stream.cache, yieldTo), docx.js (תמונות, מעברי עמוד, צבע, גופן, גודל, כיוון, gridSpan, שם). הגדרות חדשות: layout.body.notesPlace ('page' ברירת מחדל / 'group'), settings.gershayim, prefs.spellcheck. בדיקות חדשות: tests/chrome/band.js (משתני סביבה TPL, NPARA, SHORT), texttools.js, docx2.js.

## מה נעשה ב־1.9
ראו STATUS.md ("מה חדש ב־1.9"). קבצים חדשים: editor/textops.js, editor/bidi.js, ui/brackets.js, ui/stylespane.js. הגדרות חדשות בחיבור: settings.bidi, settings.dirKeys, page.gutter/headerGap/footerGap, ובמערכת markPos/markGap/markBold/markColor; מאפיין פסקה dir; סימון scale.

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
