// @ts-check
// הערות שהסוג שלהן אינו ברשימת הסוגים של החיבור. העימוד וההדפסה עוברים לפי הרשימה, ולכן הן נראו בעורך ולא הודפסו.
// כך נשמרו מסמכי Word עם סגנונות "רושם – …", וגם חיבורים שהומרו מהם
const FOOT = 's4'

/** מעביר אותן להערות השוליים @param {any} data תוכן הקובץ, כפי שנקרא */
export function rescueNotes(data) {
  const systems = data.meta?.systems
  if (!Array.isArray(systems) || !systems.length) return
  const known = new Set(systems.map(s => s?.id)),
    to = known.has(FOOT) ? FOOT : systems[0]?.id
  /** @param {any} node */
  const walk = node => {
    // סוג שלא כתוב בקובץ הוא הראשון (ברירת המחדל שב־doc/schema.js)
    if (node?.type === 'note' && !known.has(node.attrs?.sys ?? 's1')) node.attrs = { ...node.attrs, sys: to }
    if (Array.isArray(node?.content)) node.content.forEach(walk)
  }
  walk(data.doc)
}
