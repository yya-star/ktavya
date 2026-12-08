# מבנה המערכת והחלטות פיתוח
## מקור ואחריות
הפרויקט המודולרי המצורף סיפק את סכמת המסמך, עורך ProseMirror, עריכת הערה מקוננת, מנגנוני קובץ, לוח פקודות ומנוע מדורי זרם. מתוך Composition Studio נלקחו הנכסים המקומיים לבניית ספריות העריכה והגופנים. מתוך Manuscript V18 נבחנו במיוחד ההזחה של שורה שנייה, פתיחה באזור הכתיבה ומדורים המתרחבים מתחת למדור שהסתיים. מימוש העימוד הגמיש, מדידות הגאומטריה, שמורת המקום לעורך, כלי המחבר, הגיבוי הנייד, מתכוני התוספים ודוגמאות ההשוואה נמצאים בקוד המקור של מהדורה זו.

| מודול בתיקיית source/src | אחריות |
|---|---|
| schema, model, docstyles | חוזה מסמך, הגדרות וסגנונות ברירת מחדל |
| editor/notes, editor/plugins | עורך פנימי, מיפוי עסקאות למקור, מספור, עוגנים, ביאורים מנותקים ועיצוב מקומי |
| editor/linebox, layout/typography | שמירת מקום בתצוגה לשדה ביאור ומדידת השורה השנייה עם Range על גליפים אמיתיים |
| editor/metastep | שמירת שינויים בהגדרות החיבור בתוך היסטוריית Undo/Redo |
| layout/adaptive | מנהל ההפקה: בונה את הרשומות, בוחר אסטרטגיה ובודק כיסוי מלא (ledger) |
| layout/flow/stream | Stream (התקדמות בתוך רשומות עם stop ו־fork), נקודות חיתוך (boundaries), ספירת שורות |
| layout/flow/records | FlowRecords: הפיכת המסמך לרשומות זרימה וקבוצות לפי פסקה, וציור קטע (גוף או ביאור) |
| layout/flow/pageflow | PageFlow: עמודים ועמודות, כותרת רצה, מספר עמוד, שוליים, מקום פנוי ורצועות |
| layout/flow/footlayout | FootLayout: "גוף למעלה, ביאורים למטה" (משנה ברורה ורגיל בטור אחד) |
| layout/flow/bandlayout | BandLayout (מ־2.0): גמרא, שולחן ערוך ומקביל עם הביאורים התחתונים בתחתית העמוד; יורש מ־FootLayout |
| layout/flow/grouplayout | GroupLayout: העימוד הישן לפי קבוצות (ביאורים אחרי כל פסקה), רק כש־body.notesPlace='group' |
| ui/texttools | TextTools (כלי טקסט עברי, גרשיים בהקלדה) ו־openSpecialChars (מ־2.0) |
| layout/layout | המרה מהעץ לרכיבי דפוס, גאומטריית עמוד והמנוע החלופי המבוסס על זרמים |
| ui/pageview | תצוגת עמודים, זום שאינו משנה את חלוקת השורות, ניווט והדפסת העמודים שנמדדו |
| fileops, storage, archive | לשוניות, שמירה לקובץ וטיוטה, שחזור, השוואת גרסאות וגיבוי נייד |
| commands, extensions/tools, workbench | פקודות עריכה, תוספי JSON, העברת מערכת ובירורים |
| main.js | KtavYadApp: מרכיב את הממשק מהמחלקות וחושף את app.ui ו־app.file |
| app/startup, app/globalevents | Startup: שחזור לשוניות, חיבור חדש ושמירה אוטומטית; GlobalEvents: מקשים, יציאה, גרירת קובץ |
| editor/document, editor/paste | DocumentEditor: העורך הראשי ועסקאותיו; PasteFilters: הדבקה, העתקה ופתיחת ביאור בהקלדה |
| ui/titlebar, ui/statusbar, ui/workspace, ui/notepanel | TitleBar (לשוניות, גישה מהירה, מצב שמירה), StatusBar, Workspace (חלוניות, תצוגות, זום וצביטה), NotePanel |
| ui/ribbon, ui/dialogs, ui/outline, ui/find | רצועה, הגדרות, ניווט, וחיפוש (FindBar) בגוף ובביאורים |
| editor/textops, ui/brackets, ui/stylespane | TextScanner (זוגות סוגריים, החלת סגנון לפי חיפוש), BracketsDialog, StylesPane (מ־1.9) |
| editor/bidi | Bidi: בידוד רצפים לועזיים בעורך (קישוטים) ובעמודים (isolateDOM), מקשי כיוון כמו ב־Word (מ־1.9) |
| ui/notesdesk | NotesDesk ו־Card: שולחן הביאורים, הגוף לצד, שינוי סדר תוכן בין ביאורים |
| docx, export | ייבוא DOCX; ייצוא DOCX (תמונות, כותרות עליונות, מספרי עמודים), HTML, TXT, Markdown |
| ui/bookmarks, ui/layoutTrial, ui/proofReview | סימניות, ניסיון עימוד, בדיקת חיבור לפני הפקה (מ־1.4) |
| editor/figure, editor/imageview, ui/imagedlg | ImageFigure (צורת התמונה המשותפת לעורך, לעמודים ול־HTML; קריאת קובץ והקטנה), ImageView (NodeView עם ידיות וסרגל, הדבקה וגרירה), ImageDialog (מאפיינים וחיתוך) – מ־2.2 |
| ui/polish, ui/press, layout/flow/pagefinish | Polish (לשונית ליטוש עמוד: מאפייני פסקה breakBefore/keepTogether/nudge/track, נעילה, התאמה בעימוד אמיתי), PressDialog (PDF לדפוס עם גלישה וסימני חיתוך דרך pv.print), PageFinish (כותרת רצה לפי פרק, דף שער) – מ־2.2 |
| ui/pagewrite | PageWrite ו־pageWritePlugin (מ־2.8): תצוגת דפים בחלון הכתיבה – גבולות עמוד כ־widget, בלוק ביאורים עריך בתחתית כל עמוד, כותרות צד בשוליים, עימוד חוזר חלקי. ראו docs/PAGEWRITE.md |
| wordimport, wordmode, ui/wordbar | מצב תאימות Word (מ־2.10): פענוח סגנונות/מספור/ערכת נושא, תוויות מספור, CSS, שמירה נאמנה ל־‎.docx, סרגל "מסמך Word". ראו docs/WORDMODE.md |

## איך נבנה עמוד
המנוע (src/layout/adaptive.js והמחלקות ב־src/layout/flow/) מגדיר לכל יחידת תוכן טווח חצי־פתוח, מייצר קטע ממשי מאותו עץ ומנסה אותו באזור המדידה עם הגופן והרוחב הפעילים. נקודות חיתוך אפשריות: גבולות מילה בפסקה, ובטבלה גבולות שורה.

**משנה ברורה ותבנית רגילה בטור אחד (FootLayout, מ־1.5; מחלקה מ־1.8):** כל עמוד בנוי משני אזורים: גוף בראש העמוד (flow-bodybox) וביאורים בתחתית (flow-notesbox, נצמד לתחתית). המנוע מוסיף פסקאות שלמות לגוף כל עוד הבדיקה עוברת, ובפסקה הראשונה שלא נכנסת מחפש בחיפוש בינארי את נקודת החיתוך הגדולה ביותר. בדיקה עוברת אם: הגוף נכנס; כל ביאור שעוגנו בטווח הגוף התחיל באזור הביאורים (שתי שורות לפחות או כולו); וביאור שנמשך מעמוד קודם התקדם. לכל נתיב ביאורים (ימין, שמאל, תחתון, שוליים) יש Stream עם stop, כך שביאור שעוגנו אחרי החיתוך לא נכנס לעמוד. אחרי מציאת החיתוך: חזרה לסוף שורה שלמה, כלל אלמנות (Layout.widows) ויתומות (Layout.orphans), וכותרת לא נשארת אחרונה בעמוד. במשנה ברורה אזור הביאורים בונה כותרות מדורים, זוג טורים מאוזן, והמשך ברוחב מלא לטור הארוך.

**2–3 טורים (מ־2.0):** אותו FootLayout, כשתיבת הגוף בטורי CSS מאוזנים (column-fill: balance) ותיבת הביאורים לרוחב מלא מתחתיה. כותרת מקבלת flow-span (column-span: all).

**גמרא, שולחן ערוך ומקביל (BandLayout, מ־2.0):** יורש מ־FootLayout את חיפוש החיתוך, הכללים על התחלת ביאור בעמוד העוגן והביאורים התחתונים בתחתית, ומחליף את ציור הגוף. הגוף של העמוד הוא Stream אחד (bodyStream) מהמיקום הנוכחי עד החיתוך. בגמרא ובשו״ע: כתר (שורות פתיחה, רק כשיש שני פירושים), ואז רצועות צד־גוף־צד; כל רצועה נגמרת בגובה הזרם הקצר שהסתיים, ובאה אחריה רצועה ברוחבים החדשים (הגוף מתרחב). אחרי הגוף: הביאורים התחתונים, ובמקום שנשאר ביניהם הפירושים שנותרו (זוג מאוזן ואז רוחב מלא). במקביל: רצועה לכל פסקה עם הביאורים הימניים שלה. findCut מחפש את הבלוק השלם האחרון בגלישה (צעדים כפולים) ואחר כך בתוך הבלוק מהמקום שבו הגוף נעצר (reach). adjustCut מחזיר חיתוך שנפל באמצע שורה לסוף השורה השלמה (מדידה ברוחב הנתיב של הקטע האחרון). vTail שומר את תחתית הגוף לפי הגבהים הידועים, בלי מדידה חוזרת.

**מטמון מדידות (Stream.cache, מ־2.0):** לעימוד אחד. המפתח: רשומה, נקודת התחלה ורוחב הנתיב (wkey). נשמרים הגובה המלא לכל סוף, ולכל טווח של מקום פנוי [גובה החיתוך, גובה החיתוך הבא) נקודת החיתוך שנמצאה. כשיש התאמה הקטע מצויר בלי מדידה. שורות פתיחה (lineLimit) נשמרות כרישום שמשוחזר. התוצאה זהה לחיפוש המלא (נבדק ב־exh.js).

**עימוד שלא תוקע (מ־2.0):** layoutDocument מקבל opts.stale ו־opts.progress. FootLayout.run ו־BandLayout אסינכרוניים ומפנים את הדפדפן כל ~30 אלפיות שנייה; אם stale() מחזיר אמת נזרקת שגיאה עם stale, וחלונית העמודים מתחילה מחדש.

**תמונות בעימוד (מ־2.2):** תמונה בעטיפה (wrap='around') אינה רשומה משלה: FlowRecords מצמיד אותה לפסקה שאחריה, והיא מצוירת בתחילת הקטע הראשון כ־float (הקטע גבוה לפחות כמוה; countLines סופר רק שורות טקסט בפסקה כזו). תמונה בראש/תחתית עמוד (anchor) היא פריט float ב־FootLayout: findCut מנסה להכניס אותה לתיבות flow-floats של העמוד; לא נכנסת – היא נדחית (deferred) לראש העמוד הבא (carry) והטקסט ממשיך. keepFloats משאיר רק תמונות שהחיתוך הסופי עבר אותן. יחס הממדים (natW/natH, או ImageFigure.sizes מ־loadImages) נקבע ב־CSS כדי שהגובה יהיה נכון כבר במדידה הראשונה.

**מילוי עמודים (מ־2.2):** אחרי בחירת החיתוך, אם נשאר בעמוד מקום ריק של יותר מ־0.8 שורה (freeSpace), FootLayout.run מריץ שוב את findCut במצב relaxed: ביאור אחרון שעוגן רשאי להתחיל בשורה אחת או לא להתחיל (ימשיך בעמוד הבא), גם אחרי ביאור שנמשך. התוצאה נבחרת רק אם היא ממלאת יותר. כבוי ב־layout.fillPage=false.

**ליטוש עמוד (מ־2.2):** breakBefore מוסיף מעבר עמוד ב־FlowRecords.groups (בכל התבניות); keepTogether עוצר את findCut לפני חיפוש בתוך הפסקה; nudgeCut מחזיר את החיתוך nudge שורות; keepNext מצטרף לכלל הכותרת ב־adjustCut; track הוא letter-spacing/word-spacing בסגנון הפסקה.

**GroupLayout** (גמרא, שו״ע, מקבילים וטורים כש־notesPlace='group') עובד כמו עד 1.9: קבוצה לכל פסקה, גוף ואחריו הביאורים שלה.

**תבנית לפרק:** layoutDocument ב־layout.js מחלק את החיבור לקטעים לפי כותרות שיש להן המאפיין tpl, מעמד כל קטע עם meta שהתבנית שלו הוחלפה (segmentMeta) ומספור העמודים ממשיך (pageOffset). תוכן העניינים מתמלא אחרי חיבור כל הקטעים.

בסוף ההפקה המנוע בודק שלכל יחידה גלויה יש כיסוי מלא ורציף (ledger). תצוגת הדפסה נוצרת מאותם עמודים.

## מבנה התיקיות (מ־2.13)
הקבצים מסודרים בתיקיות לפי נושא. שמות המחלקות והממשקים לא השתנו, רק המיקום (בדיקות ותוספים מייבאים `ky/src/<תיקייה>/<קובץ>.js`).
| תיקייה ב־source/src | מה יש בה |
|---|---|
| (שורש) | main.js (KtavYadApp), ctx.js (app, אירועים, logError), commands.js (כל הפקודות והמקשים), util.js, styles.css |
| app/ | startup (שחזור לשוניות, פתיחה מבחוץ, מיקוד), globalevents |
| doc/ | המסמך עצמו: schema, model (הגדרות, מערכות, סגנונות ברירת מחדל), docstyles (CSS מהסגנונות), fonts (רשימת הגופנים), examples, sample, notelook (2.15: מראה כותרות צד ומפריד ההערות), dividers (3.1: מראות המפרידים וכיתוב במרכז) |
| io/ | קבצים: fileops (לשוניות, פתיחה ושמירה), storage (פורמט ‎.ktav, טיוטות, העדפות), archive (היסטוריה והשוואה), docx (ייבוא Word), export (ייצוא Word/HTML/TXT/Markdown) |
| word/ | מצב תאימות Word: wordimport (סגנונות, ערכת נושא, מספור), wordmode (תוויות, CSS, שמירה נאמנה), wordlists (רשימות חדשות) |
| editor/ | העורך: document, notes, plugins, paste, bidi, textops, figure, imageview, linebox, metastep, place, workbench |
| layout/ | מנוע העימוד: adaptive, layout, typography, flow/ |
| ui/ | רכיבי בסיס: dom (dialog, toast, menu), dialogs (הגדרות ודיאלוגים), imagedlg, bookmarks |
| ui/shell/ | מסגרת החלון: titlebar, statusbar, ribbon, workspace, outline, palette, find, wordbar, errreport |
| leaflet/ | 3.0: עלון בעימוד חופשי – model, plugin, flow (ראו docs/LEAFLET.md) |
| ui/leaflet/ | 3.0: leafview (חלון העלון), newdoc (מסמך חדש לפי קטגוריות) |
| ui/pages/pagecheck, fragmentedit, standardprint, standardpage | 3.2: בדיקת דף, תיקון טקסט מתצוגת העמודים, הדפסת דפי הכתיבה, מידות עמוד |
| ui/pages/preflight, printready, fitpages | 3.3: בדיקה לפני הדפסה + תג, אשף "מוכן להדפסה", התאמה למספר עמודים |
| ui/notes/quicknotes, ui/styles/stylecard, word/wordobjects | 3.2: סרגל הביאורים, עריכת סגנון עם דוגמה, תיבות ותמונות של Word (word_object) |
| ui/dividerdlg | 3.1: חלון מפריד – כיתוב ומראה עם תצוגה מקדימה (לחיצה כפולה על מפריד) |
| ui/float.js, ui/sortable.js | 3.0: מיקום צפים (Floating UI), גרירה לסידור (SortableJS) |
| ui/notes/ | ביאורים: notepanel, notesdesk, notesform, footarea, sideheads (2.15: עיצוב כותרות צד ומפריד) |
| ui/pages/ | עמודים: pageview, pagewrite (תצוגת דפים), polish, press, layoutTrial, proofReview |
| ui/styles/ | סגנונות וטקסט: stylelist, stylespane, brackets, texttools |

## סדר הקוד (מ־1.8)
כל רכיב ממשק הוא מחלקה עם שדה el (הצומת שלו) ומתודות ברורות. רכיב שצריך רכיב אחר מקבל אותו בבנאי או ב־attach, ולא דרך משתנים משותפים. הממשקים הישנים על app (app.ui, app.file, app.pv, app.desk, app.notePanel, app.makeState, app.applyDocCSS ועוד) נשמרו בדיוק, כך שהפקודות, הרצועה והדיאלוגים לא השתנו. createFind, createNotesDesk ו־createPageView נשארו כשמות נוחים.

## שחזור הבנייה
בתיקיית source הריצו python build.py. הסקריפט אורז מודולי ES, קוד ספריות מקומי ו־CSS עם גופנים לתוך HTML אחד. אין שלב npm ואין שרת. קבצי package ו־lock משמרים את רשימת התלויות מהמקור. רכיבי צד שלישי נמצאים ב־vendor כקלט ארוז. כל הקוד היישומי זמין כקבצים נפרדים. אפשר למסור ל־build.py נתיב פלט כארגומנט ראשון. מימוש המפעיל נמצא ב־windows-exe/launcher.c. הכלי build_launcher.py בונה עבור Windows x64 מתוך Linux עם GCC, binutils וספריית LLVM. הוא פותח את ה־HTML הסמוך בלבד. הרצת העורך אינה דורשת את כלי הפיתוח האלה.

## מה נלמד בסבבי הבדיקה
ברוחב משתנה נדרש עימוד מחדש, והגדלת רכיב העמוד עצמו בתצוגת זום שינתה את מעברי השורה. כעת העמוד נמדד בגודל טבעי והזום מוחל על התצוגה. תיקון נוסף החליף אומדן גובה בספירת שורות ממשיות לכתר הגמרא. בהפקת PDF ראשונה הופיע דף ריק בגלל עיגול מ״מ בדפוס. שטח העטיפה הותאם והטקסט נשאר במקומו. סבב השמירה הוסיף אימות קריאה אחרי כתיבה, הודעה נפרדת עבור הורדה, יומן חירום ועסקה מלאה בעת שחזור גיבוי. ראו את דוח הקבלה לתוצאות ולמקרים שחסרים.
