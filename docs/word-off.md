# מה חסום במסמך Word פתוח, ולמה

במסמך ‎.docx פתוח כל פקודה כותבת לקובץ את מה ש־Word עצמו כותב, ומה שלא שונה נשאר כמו שהיה. פקודה שאין לה מה לכתוב בקובץ Word חסומה.
הרשימה והסיבות שהמשתמש רואה הן בקוד: `source/src/word/wordmode/off.js`. אחרי "המרה לחיבור רושם" הכול זמין.

| פקודות | למה הן חסומות | מה כן אפשר |
|---|---|---|
| תצוגות: `view_onpage` `view_pages` `view_split` `view_notes` `pages_panel` `zoom_many` `write_flow` `pw_titles` | תצוגות של העימוד התורני | "עמודים" ו"עמודי Word" |
| תבניות, הגדרות עימוד, ליטוש עמודים, כותרות צד, מילוי עמודים, הפקה לדפוס: `tpl_*` `layout_*` `pl_*` `side_*` `book_spacing_*` ועוד | בכוונה: חלק מהעימוד התורני | |
| `rule_style` `pw_sep_*` | הקו שמעל ההערות הוא של הקובץ, ונשמר | |
| עיצוב תורני: הדגשת מילים ראשונות `lead_*`, `indent2`, `last_center`, `letter_*`, `ending_goblet`, `seif_*`, `brackets`, `dropcap_look`, `heading_gallery` ועוד | בכוונה: מחושב בעימוד של רושם, ואין ל־Word מקבילה | הדגשה, הזחה תלויה, יישור, אות פתיחה, הקטנת סוגריים |
| דפי שער: `title_*` `cover_remove` | מסגרות ועיטורים שאין להם מבנה ב־Word | |
| `style_body` `style_dibur` `style_seif` `style_source` `style_summary`, `mark_dibur` `mark_source` `mark_quote` `mark_rashi` | סגנונות של רושם. במסמך Word הסגנונות הם של הקובץ | גלריית הסגנונות, סגנון חדש |
| `mark_spaced` | הדגשה של רושם | ריווח אותיות בחלון הגופן |
| `cols_1` `cols_2` `cols_3` `cols_inherit` | טורים לפסקה. ב־Word הטורים הם של מקטע | `doc_cols_*`, `columns_document` |
| `dir_auto` | ב־Word לכל פסקה כיוון קבוע | ימין לשמאל, שמאל לימין |
| `note_nested` | ב־Word אין הערה בתוך הערה | |
| `query` | סימון של רושם | הערת מגיה |
| `bib_insert` | נבנית מהמקורות של חיבור רושם | |
| `export_docx` | המסמך כבר ‎.docx | שמירה בשם |
| `pagenum_top_outer` `pagenum_bottom_outer` `pagenum_bottom_inner` | דורש כותרת נפרדת לעמודים הזוגיים | מספר במרכז, ועריכת הכותרות |
| `field_title` | הכותרת הרשומה בתוך הקובץ אינה שם הקובץ, והשדה היה מציג ב־Word דבר אחר | שם הקובץ |
| `field_hdate` | ב־Word הלוח של השדה תלוי בשפת הטקסט ובהגדרות המחשב | תאריך עברי קבוע |

## יש ל־Word מקבילה, ועוד לא נעשה

| פקודות | מה צריך |
|---|---|
| `style_set_*` `design_default` | שינוי כל הסגנונות ב־`styles.xml` |
| `theme_color_*` `theme_fonts` | החלפת הצבעים והגופנים ב־`theme1.xml`, וחישוב מחדש של מה שמוצג לפיהם |
| `doc_spacing_*` | ברירת המחדל של הפסקאות ב־`styles.xml` |
| `doc_password` | הצפנה של קובץ ‎.docx |
