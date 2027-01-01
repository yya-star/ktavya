# מנוע העמודים של "עמודי Word"

מחלק מסמך ‎.docx לעמודים ומצייר אותם. המקור: [WordCraft](https://github.com/storytold/wordcraft) (רישיון MIT או Apache-2.0), ב־commit שב־`commit.txt`.

| קובץ | מה יש בו |
|---|---|
| `commit.txt` | הגרסה הנעולה של WordCraft |
| `engine.patch` | השינויים שלנו במנוע: עברית, סדר הקטעים כמו ב־Word, ומהירות |
| `src/lib.rs` | מה שרושם מבקש מהמנוע: פתיחה, עימוד, ציור, מקום של לחיצה ושל הסמן |
| `build.sh` | בונה את המנוע ומניח אותו ליד המפעיל |
| `licenses.py`, `licenses.txt` | הרישיונות של כל מה שנכנס למנוע. נכתב בכל בנייה |

`build.sh` כותב ב־`../windows-exe-go` את `word-pages.wasm.gz` ואת `word-pages-glue.js`. שניהם מופקים ולא עורכים אותם ביד. `word-pages-worker.js` שם נכתב ביד.

המנוע מופץ עם המפעיל ולא בתוך קובץ ה־HTML, כדי שהפתיחה של רושם לא תתארך. הוא נטען רק כשעוברים ל"עמודי Word".

מעבר לגרסה חדשה של WordCraft: מחליפים את `commit.txt`, מתקנים את `engine.patch` אם אינו מתאים, בונים, ומריצים את הבדיקות של "עמודי Word".
