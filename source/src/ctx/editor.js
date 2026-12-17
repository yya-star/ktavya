// פונקציות של העורך שנקבעות ב־editor/document.js וב־editor/paste.js ונקראות מכל מקום
export const editorHooks = {
  makeState: null,
  refreshNodeViews: null,
  applyDocCSS: null,
  metaChanged: null, // שינוי בהגדרות החיבור: שמירה, עימוד מחדש ואירוע meta
  handlePaste: null,
  transformPasted: null,
  transformPastedHTML: null, // הדבקה מבחוץ: עיצוב ה־style בטקסט – לסימון של כתביא
  transformCopied: null,
  triggerInput: null
}
