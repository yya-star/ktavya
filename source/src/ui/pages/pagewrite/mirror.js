// שוליים מראה בפריסת הדפסה (layout.page.mirror, כמו בעימוד הספר: layout/engine/measure.js geometry).
// בעורך יש זרימה אחת ברוחב קבוע, ורוחב הטקסט בשוליים מראה זהה בכל העמודים – רק הצד מתחלף. לכן בעמוד זוגי
// הגיליון עצמו זז (על המסך: רקע לכל עמוד, .pw-sheet), ובהדפסה כל התוכן של הגיליון זז בהתאם (standardprint.js).
import { docState } from '../../../ctx/doc.js'
import { el } from '../../../util.js'
import { printLayoutOn } from '../printlayout.js'

const MM = 96 / 25.4

// השדרה מימין (עמוד אי־זוגי בספר עברי) – כמו geometry ב־layout/engine/measure.js
export const spineRight = (meta, k) => (k + (meta.layout.page.firstPage || 1)) % 2 === 1

/** כמה פיקסלים התוכן זז ימינה בגיליון של עמוד k (0 בעמוד שהשוליים הפנימיים שלו מימין, או בלי שוליים מראה) */
export function mirrorShift(meta, k) {
  const P = meta.layout.page
  if (!P.mirror || !printLayoutOn(meta) || spineRight(meta, k)) return 0
  return (P.inner + (P.gutter || 0) - P.outer) * MM
}

/** רקע לכל עמוד על המסך, מוזז בעמודים הזוגיים. pw = PageWrite */
export function drawSheets(pw, pages, g, ratio) {
  const meta = docState.meta
  const on = printLayoutOn() && !!meta.layout.page.mirror && pages.length > 0
  pw.paper.classList.toggle('pw-mirror', on)
  if (!on) {
    pw.sheets?.remove()
    pw.sheets = null
    return
  }
  if (!pw.sheets || !pw.sheets.isConnected) {
    pw.sheets = el('div', { class: 'pw-sheets', 'aria-hidden': 'true' })
    pw.paper.prepend(pw.sheets)
  }
  const top0 = pw.paper.getBoundingClientRect().top
  const kids = []
  pages.forEach((pg, k) => {
    const t = pw.pageTop(k)
    if (t == null) return
    const dx = mirrorShift(meta, k)
    kids.push(
      el('div', {
        class: 'pw-sheet',
        style: { top: (t - top0) / ratio + 'px', height: g.H + 'px', left: -dx + 'px', width: g.W + 'px' }
      })
    )
    const p = pw.pageEls.get(pg.uid)
    p?.num.classList.toggle('even', dx !== 0)
  })
  pw.sheets.replaceChildren(...kids)
}

/** 3.39: הזחות מראה לפסקה (data-mirror) בדפי הכתיבה – בעמוד זוגי ההזחה מההתחלה ומהסוף מתחלפות (כמו PageFinish.mirrorIndents
 *  בעימוד). רוחב השורה לא משתנה, ולכן שבירת השורות והעימוד לא משתנים. פסקה שעוברת עמוד – לפי העמוד שבו היא מתחילה */
export function mirrorIndents(pw) {
  const pm = docState.view?.dom
  if (!pw.mirEl) {
    pw.mirEl = el('style', { id: 'pw-mirror-ind' })
    document.head.append(pw.mirEl)
  }
  if (pw.mirEl.textContent) pw.mirEl.textContent = ''
  const items = pm && printLayoutOn() ? pm.querySelectorAll('[data-mirror][data-bid]') : []
  if (!items.length) return
  const tops = []
  for (let k = 0; k < (pw.pages?.length || 0); k++) {
    const t = pw.pageTop(k)
    if (t == null) break
    tops.push(t)
  }
  const rules = []
  for (const e of items) {
    const y = e.getBoundingClientRect().top + 1
    let k = 0
    while (k + 1 < tops.length && tops[k + 1] <= y) k++
    if (spineRight(docState.meta, k)) continue
    const cs = getComputedStyle(e),
      s = cs.marginInlineStart,
      t = cs.marginInlineEnd
    if (s !== t)
      rules.push(
        `.ProseMirror [data-bid="${CSS.escape(e.dataset.bid)}"]{margin-inline-start:${t} !important;margin-inline-end:${s} !important}`
      )
  }
  pw.mirEl.textContent = rules.join('\n')
}
