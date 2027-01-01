// @ts-check
// שינוי של הסגנון הרגיל שחל גם על הסגנונות שנראו כמוהו, כמו סגנונות שמבוססים על "רגיל" ב־Word: שדה שהיה בהם זהה
// לזה של הסגנון הרגיל ממשיך להיות זהה. משמש את ברירת המחדל של הגופן, ערכות הסגנון, גופני הערכה וריווח הפסקאות
const same = (a, b) => (a || '') === (b || '')

/** @param {any} meta */
export const normalStyle = meta => meta.styles.para[meta.settings.defaultStyle || 'body'] || meta.styles.para.body

/** סגנון הגוף. בחיבור שהומר ממסמך Word הוא הסגנון הרגיל של המסמך, ואין סגנון "גוף" נוסף @param {any} meta */
export const bodyStyle = meta => meta.styles.para.body || normalStyle(meta)

/** @param {any} meta @param {Record<string, any>} look שדה ← הערך החדש; null – בלי ערך */
export function setBodyLook(meta, look) {
  const before = { ...normalStyle(meta) }
  for (const [key, value] of Object.entries(look))
    for (const st of Object.values(meta.styles.para)) if (same(st[key], before[key])) st[key] = value ?? null
  // בעימוד התורני הגופן של ההערות נקבע במדורים שלהן
  if (look.font)
    for (const L of [meta.layout, ...Object.values(meta.layouts || {})])
      for (const section of L?.sections || []) if (section.font === before.font) section.font = look.font
}
