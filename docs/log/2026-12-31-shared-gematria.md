# 2026-12-31 – הספרייה המשותפת לקריאת מספר עברי (א1)

**מה:** `source/src/shared/gematria.js`: כתיבה, קריאה מקילה (`parseGematria`, כמו קודם) וקריאה מחמירה (`readGematria`). `sortkeys.js` ו־`autolist.js` מייבאים ממנה ישירות, ו־`util.js` נשען עליה.

**למה:** בסיס לספריות המשותפות לשלוש התוכנות. אין שינוי בהתנהגות.

**בדיקה:** `tests/chrome/shared-gematria.js`, ב־Node בלבד (נדרש Node 22.12 ומעלה).
