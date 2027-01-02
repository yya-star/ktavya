// @ts-check
// גבול עמוד בתוך טבלה הוא שורת טבלה (render.js wrap), והדפדפן סופר גם אותה בתוך תא שממזג שורות. בלי תיקון התא נגמר
// שורה אחת מוקדם מדי בכל עמוד שהוא עובר, והתאים שלידו זזים לעמודה שלו. כאן התא מקבל בתצוגה גם את שורות הגבול
import { Decoration } from 'prosemirror-view'
import { docState } from '../../../ctx/doc.js'
import { decorOf, hasBackdrop } from '../../../doc/pagedecor.js'
import { el } from '../../../util.js'

/** @param {any[]} decos @param {import('prosemirror-model').Node} doc @param {any[]} pages
 * @returns {{ page: any, cell: number }[]} לכל גבול – התאים שהוא עובר בתוכם */
export function spanBreaks(decos, doc, pages) {
  /** @type {Map<number, { page: any, row: number }[]>} טבלה ← השורות שלפניהן יש גבול */
  const tables = new Map(),
    crossed = []
  for (const page of pages) {
    const { brk } = page
    if (!brk?.row) continue
    const $pos = doc.resolve(brk.pos)
    if ($pos.parent.type.spec.tableRole !== 'table') continue
    const at = $pos.before()
    tables.set(at, [...(tables.get(at) || []), { page, row: $pos.index() }])
  }
  for (const [at, breaks] of tables)
    doc.nodeAt(at).forEach((row, rowOffset, r) =>
      row.forEach((cell, offset) => {
        const { rowspan } = cell.attrs,
          inside = rowspan > 1 ? breaks.filter(b => b.row > r && b.row < r + rowspan) : [],
          from = at + 2 + rowOffset + offset
        if (!inside.length) return
        decos.push(Decoration.node(from, from + cell.nodeSize, { rowspan: String(rowspan + inside.length) }))
        for (const { page } of inside) crossed.push({ page, cell: from })
      })
    )
  return crossed
}

/** תא שעובר גבול עמוד נסגר בסוף העמוד ונפתח בראש הבא, כמו ב־Word: כיסוי על הקווים ועל הרקע שלו שבשוליים. תא שהטקסט
 * שלו עצמו ממשיך דרך הגבול נשאר פתוח @param {any} pw @param {{ page: any, cell: number }[]} crossed @param {number} ratio */
export function closeSpans(pw, crossed, ratio) {
  // על רקע של עמוד (צבע, תמונה) הכיסוי היה נראה ככתם
  const shown = hasBackdrop(decorOf(docState.meta)) ? [] : crossed
  const masks = shown.flatMap(({ page, cell }) => {
    const box = pw.pageEls.get(page.uid)?.el.parentElement,
      dom = docState.view.nodeDOM(cell)
    if (!box?.matches('.pw-rowbox') || !(dom instanceof HTMLElement)) return []
    const b = box.getBoundingClientRect(),
      c = dom.getBoundingClientRect(),
      text = [...dom.children].map(e => e.getBoundingClientRect()),
      { borderTop, borderBottom } = getComputedStyle(dom)
    return [
      {
        box,
        open: text.some(r => r.bottom > b.top + 1 && r.top < b.bottom - 1),
        style: {
          left: (c.left - b.left) / ratio - 1 + 'px',
          width: c.width / ratio + 2 + 'px',
          borderTop: borderBottom,
          borderBottom: borderTop
        }
      }
    ]
  })
  for (const old of docState.view.dom.querySelectorAll('.pw-spanend')) old.remove()
  for (const { box, open, style } of masks) if (!open) box.prepend(el('div', { class: 'pw-spanend', style }))
}
