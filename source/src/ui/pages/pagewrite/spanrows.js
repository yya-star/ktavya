// @ts-check
// גבול עמוד בתוך טבלה הוא שורת טבלה (render.js wrap), והדפדפן סופר גם אותה בתוך תא שממזג שורות. בלי תיקון התא נגמר
// שורה אחת מוקדם מדי בכל עמוד שהוא עובר, והתאים שלידו זזים לעמודה שלו. כאן התא מקבל בתצוגה גם את שורות הגבול
import { Decoration } from 'prosemirror-view'

/** @param {any[]} decos @param {import('prosemirror-model').Node} doc @param {any[]} pages */
export function spanBreaks(decos, doc, pages) {
  /** @type {Map<number, number[]>} טבלה ← השורות שלפניהן יש גבול */
  const tables = new Map()
  for (const { brk } of pages) {
    if (!brk?.row) continue
    const $pos = doc.resolve(brk.pos)
    if ($pos.parent.type.spec.tableRole !== 'table') continue
    const at = $pos.before()
    tables.set(at, [...(tables.get(at) || []), $pos.index()])
  }
  for (const [at, breaks] of tables)
    doc.nodeAt(at).forEach((row, rowOffset, r) =>
      row.forEach((cell, offset) => {
        const { rowspan } = cell.attrs,
          more = rowspan > 1 ? breaks.filter(b => b > r && b < r + rowspan).length : 0,
          from = at + 2 + rowOffset + offset
        if (more) decos.push(Decoration.node(from, from + cell.nodeSize, { rowspan: String(rowspan + more) }))
      })
    )
}
