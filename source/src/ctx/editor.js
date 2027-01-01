// פונקציות של העורך שנקבעות ב־editor/document.js וב־editor/paste.js ונקראות מכל מקום
export const editorHooks = {
  makeState: null,
  refreshNodeViews: null,
  applyDocCSS: null,
  metaChanged: null, // שינוי בהגדרות החיבור: שמירה, עימוד מחדש ואירוע meta
  handlePaste: null,
  transformPasted: null,
  transformPastedHTML: null, // הדבקה מבחוץ: עיצוב ה־style בטקסט – לסימון של רושם
  transformCopied: null,
  triggerInput: null,
  // תיבת כתיבה שפתוחה מעל הדף, ומה שנכתב בה עוד לא נכנס לחיבור: write מכניסה אותו והתיבה נשארת, close גם סוגרת.
  // מי ששומר את החיבור, עובר ממנו או סוגר אותו קורא קודם לאחת מהן
  /** @type {{ write: () => void, close: (back?: boolean) => void } | null} */
  openBox: null
}
