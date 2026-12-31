// @ts-check
// סימן מותאם להערות ב־Word. Word ממספר את כל הערות השוליים ברצף אחד (וכך גם את הערות הסיום), ולכן כשבמסמך
// יותר מסדרה אחת באותו מקום, כל הערה נכתבת עם הסימן שרושם נותן לה (customMarkFollows): ב־Word רואים
// א, ב… של סדרה אחת ו־1, 2… של אחרת, כמו ברושם, וכל סדרה בסגנון שלה. סדרה יחידה נשארת במספור של Word,
// שמתעדכן מעצמו כשמוסיפים הערה ב־Word.
import { X } from './xmlesc.js'

/**
 * הסדרות שנכתבות עם סימן מותאם
 * @param {{ sys: { id: string }, ids: string[] }[]} groups
 * @param {(sid: string) => string} modeOf
 * @returns {Set<string>}
 */
export function customMarkSystems(groups, modeOf) {
  const out = new Set()
  for (const kind of ['footnote', 'endnote']) {
    const used = groups.filter(g => g.ids.length && modeOf(g.sys.id) === kind).map(g => g.sys.id)
    if (used.length > 1) used.forEach(id => out.add(id))
  }
  return out
}

/**
 * ציון ההערה בטקסט, עם הסימן אחריו באותה ריצה (כך Word שומר אותו)
 * @param {'footnote' | 'endnote'} kind
 * @param {number} id
 * @param {string} style
 * @param {string} mark
 */
export function markedReference(kind, id, style, mark) {
  return `<w:r><w:rPr><w:rStyle w:val="${X(style)}"/><w:rtl/></w:rPr><w:${kind}Reference w:customMarkFollows="1" w:id="${id}"/><w:t xml:space="preserve">${X(mark)}</w:t></w:r>`
}

/**
 * הסימן בתחילת ההערה עצמה, במקום המספר האוטומטי של Word
 * @param {string} style
 * @param {string} mark
 */
export function markInNote(style, mark) {
  return `<w:r><w:rPr><w:rStyle w:val="${X(style)}"/><w:rtl/></w:rPr><w:t xml:space="preserve">${X(mark)}</w:t></w:r>`
}
