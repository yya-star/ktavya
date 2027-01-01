import { el } from '../../../util.js'
import { plBasic, plPrintPages } from '../../pages/printlayout.js'
import { itemLock } from './layoutitems.js'

// מסמך בפריסת הדפסה עומד בדף רגיל, גם כששמורה בו צורת דף אחרת
const shownLayout = meta =>
  plPrintPages(meta) || plBasic(meta)
    ? { ...meta.layout, template: 'regular', body: { ...meta.layout.body, engine: 'adaptive' } }
    : meta.layout

/** שורה שלא פועלת בצורת הדף הנוכחית: נעולה, עם הערך השמור ועם הסבר
 * @param {any[]} rows @param {any} meta
 * @returns {() => void} עדכון, כשהשתנתה הגדרה שהשורות האחרות תלויות בה */
export function lockRows(rows, meta) {
  const marks = rows.map(r => {
    const why = el('div', { class: 'lm-why' })
    r.nodes = [...r.nodes, why]
    return { r, why }
  })
  const update = () => {
    const L = shownLayout(meta)
    for (const { r, why } of marks) {
      const reason = itemLock(r.id, L)
      why.textContent = reason
      why.hidden = !reason
      for (const n of r.nodes)
        if (n !== why) {
          n.classList.toggle('lm-off', !!reason)
          n.inert = !!reason
        }
    }
  }
  update()
  return update
}

export function appendLayoutRows(body, rows, template, organized) {
  const form = rows => el('div', { class: 'frm' }, ...rows.flatMap(r => r.nodes))
  if (!organized) {
    body.append(form(rows))
    return
  }
  const current = rows.filter(r => !r.only || r.only.includes(template))
  const others = rows.filter(r => r.only && !r.only.includes(template))
  if (current.length) body.append(form(current))
  if (others.length)
    body.append(el('details', { class: 'ly-more' }, el('summary', {}, 'הגדרות של צורות דף אחרות'), form(others)))
}
