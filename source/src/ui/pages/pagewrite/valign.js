// @ts-check
// יישור הטקסט לגובה העמוד ("באמצע" ו"למטה", layout.body.vAlign) בדפי הכתיבה: המקום הריק שבסוף העמוד עובר, כולו או חציו,
// אל מעל הטקסט. גובה העמוד לא משתנה, ולכן גם החלוקה לעמודים לא. "לשני הצדדים" מותח רווחים, ונעשה רק בעימוד הספר
import { docState } from '../../../ctx/doc.js'
import { printLayoutOn } from '../printlayout.js'

/** @type {Record<string, number>} */
const PART = { center: 0.5, bottom: 1 }

/** @param {any} pw PageWrite @param {any[]} pages @param {any} g pw.geom() @param {boolean} [plain] בלי יישור, לפני מדידה */
export function alignHeights(pw, pages, g, plain = false) {
  const part = (!plain && printLayoutOn() && PART[docState.meta.layout.body.vAlign]) || 0
  if (!part && !pw.raised) return
  pw.raised = !!part
  const shifts = pages.map(pg => (pg.brk?.blank ? 0 : Math.round((pg.fill || 0) * part)))
  if (part) pw.paper.style.setProperty('--pw-top0', g.top + shifts[0] + 'px')
  else pw.paper.style.removeProperty('--pw-top0')
  pages.forEach((pg, k) => {
    const p = pw.pageEls.get(pg.uid)
    if (!p) return
    p.fill.style.height = (pg.fill || 0) - shifts[k] + 'px'
    p.top.style.height = shifts[k + 1] ? g.top + shifts[k + 1] + 'px' : ''
  })
}
