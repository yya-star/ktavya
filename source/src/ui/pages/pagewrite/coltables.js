// טבלה בתוך טורים. גבול עמוד הוא רצועה לרוחב הדף, והדפדפן לא יכול לפתוח רצועה כזאת בתוך טבלה שעומדת בטור: הטבלה
// הייתה ממשיכה בטור השני, והעמוד יוצא גבוה פי שניים מהמחושב. לכן טבלה בטור לא נחתכת בין עמודים (measure.js leaves),
// וטבלה שתופסת יותר מחצי עמוד עומדת לרוחב הדף, ושם היא נחתכת בין השורות כרגיל.
import { docState } from '../../../ctx/doc.js'
import { colsFor } from '../../../doc/sections.js'
import { el } from '../../../util.js'
import { MM } from './shared.js'

const SHARE = 0.5
/** @type {WeakMap<import('prosemirror-model').Node, { sig: string, wide: boolean }>} */
const measured = new WeakMap()

export const wideTable = node => node.type.name === 'table' && !!measured.get(node)?.wide

/** כתיבה בתוך טבלה: עד שהטבלה החדשה נמדדת היא עומדת כמו קודם. אחרת היא חוזרת לטור ומשם לרוחב הדף, וזה עימוד מלא בכל אות
 * @param {import('prosemirror-state').Transaction} tr */
export function keepWide(tr) {
  const back = tr.mapping.invert()
  for (const map of tr.mapping.maps)
    map.forEach((_a, _b, from) => {
      if (from > tr.doc.content.size) return
      const $at = tr.doc.resolve(from),
        node = $at.depth ? $at.node(1) : null
      if (node?.type.name !== 'table' || measured.has(node)) return
      const old = tr.before.nodeAt(back.map($at.before(1), -1)),
        was = old && measured.get(old)
      if (was) measured.set(node, { sig: '', wide: was.wide })
    })
}

/** מודדת טבלאות שעוד לא נמדדו, בעותק ברוחב של טור. true – טבלה עברה לרוחב הדף או חזרה לטור
 * @param {any} pw @param {any} doc @param {any} info הטורים של החיבור (cols.js) @param {any} g מידות העמוד */
export function measureTables(pw, doc, info, g) {
  const meta = docState.meta,
    view = docState.view,
    body = meta.layout.body
  const tables = []
  let cont = null,
    gap = null
  doc.forEach((node, pos) => {
    if (node.type.name === 'section_break') {
      cont = node.attrs.cols ?? null
      gap = node.attrs.colGap ?? null
    }
    if (node.type.name !== 'table') return
    const n = colsFor(meta, node, cont)
    if (n > 1) tables.push({ node, pos, n, gap: gap ?? (body.colGap || 4) })
  })
  if (!tables.length) return false
  const styles = JSON.stringify([meta.styles, g.W, g.inn, g.out, g.contentH, pw.fontsSeen])
  let changed = false,
    host = null
  for (const { node, pos, n, gap } of tables) {
    const sig = n + '|' + gap + '|' + styles,
      old = measured.get(node)
    if (old?.sig === sig) continue
    const dom = view.nodeDOM(pos)
    if (!(dom instanceof HTMLElement)) continue
    if (!host) {
      host = el('div', { class: pw.paper.className + ' pw-measure pw-colflow', 'aria-hidden': 'true' })
      host.classList.remove('pw-cols')
      host.style.cssText = pw.paper.style.cssText
      pw.paper.parentElement.append(host)
    }
    const column = view.dom.cloneNode(false),
      copy = dom.cloneNode(true)
    for (const a of ['contenteditable', 'id', 'style']) column.removeAttribute(a)
    for (const row of copy.querySelectorAll('.pw-w')) row.remove()
    copy.classList.remove('pw-span', 'pw-own')
    column.style.width = (g.W - g.inn - g.out - (n - 1) * gap * MM) / n + 'px'
    column.append(copy)
    host.replaceChildren(column)
    const wide = copy.getBoundingClientRect().height / pw.ratio() / n > g.contentH * SHARE
    measured.set(node, { sig, wide })
    if (wide !== !!old?.wide || (!old && wide !== isSpan(info, pos))) changed = true
  }
  host?.remove()
  return changed
}
const isSpan = (info, pos) => !!info?.span.some(([a]) => a === pos)
