// Independent, personal A/B switches. No document or layout state.
export const VISUAL_FLAGS = [
  ['visualSurfaces', 'visual-surfaces', 'צבעים וקריאות', 'משטחי הממשק, ניגודיות ומצבי פעולה'],
  ['visualWorkspace', 'visual-workspace', 'סביבת הכתיבה', 'רצועה, חלוניות ושורת מצב'],
  ['visualSettings', 'visual-settings', 'מראה ההגדרות', 'ריווח, ארגון ופקדים'],
  ['visualStyles', 'visual-styles', 'מראה הסגנונות', 'רשימה, עורך ותצוגה מקדימה'],
  ['visualCommands', 'visual-commands', 'מראה מרכז הפקודות', 'פריסת התוצאות ופרטי הפקודה'],
  ['visualRibbon', 'visual-ribbon', 'מראה רצועת הכלים', 'לשוניות, קבוצות, פקדים ומצבי בחירה'],
  ['visualDialogs', 'visual-dialogs', 'מסגרת החלונות', 'כותרות, כפתורי פעולה וטפסים משותפים'],
  ['visualForms', 'visual-forms', 'סידור הטפסים', 'תיבות סימון צמודות לטקסט, שדות צמודים לשמם והגדרות לפי מקום השמירה'],
  ['visualTop', 'visual-top', 'סידור ראש המסך', 'חיפוש אחד, גלגל שיניים אחד ומפת הכלים בתוך החיפוש'],
  ['visualPlaces', 'visual-places', 'סידור הסרגלים', 'לכל פקודה מקום קבוע אחד, קבוצות מאוחדות ושם גלוי לכפתורים'],
  ['visualStatus', 'visual-status', 'סידור שורת המצב', 'בשורה רק מה שצריך בזמן הכתיבה, והשאר תחת "עוד"'],
  ['visualLayoutDialogs', 'visual-layout-dialogs', 'חלונות פריסה ועיצוב', 'טורים, עמוד, פסקאות והכנה להדפסה'],
  ['visualNoteDialogs', 'visual-note-dialogs', 'חלונות ביאורים והפניות', 'מערכות ביאורים, מגיה, סימניות וקישורים'],
  ['visualFileDialogs', 'visual-file-dialogs', 'חלונות קבצים ותבניות', 'פתיחה, תבניות, תוספים והודעות'],
  ['visualPopups', 'visual-popups', 'תפריטים ובוררים', 'תפריטי הקשר, גופנים, סגנונות, חיפוש והחלפה']
]

export function syncVisualFlags(body, prefs) {
  for (const [key, cls] of VISUAL_FLAGS) body.classList.toggle(cls, prefs[key] !== false)
}
