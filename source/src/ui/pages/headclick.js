// לחיצה כפולה על הכותרת העליונה או התחתונה של עמוד. בדפי הכתיבה היא נפתחת לכתיבה במקומה (headedit.js), ובעמודי הספר
// נפתח חלון הכותרות באזור שנלחץ
import { TextSelection } from 'prosemirror-state'
import { runCommand } from '../../commands.js'
import { wordCommandLimit } from '../../commands/availability.js'
import { currentSection } from '../../commands/sectionscope.js'
import { sectionAt } from '../../doc/sections.js'
import { docState } from '../../ctx/doc.js'
import { zoneKind } from '../../doc/headers.js'
import { sectionPage } from '../../doc/pagenumbers.js'
import { toast } from '../dom.js'
import { headersDialog } from '../dialogs/headers.js'
import { editHead } from './headedit.js'
import { printLayoutOn } from './printlayout.js'

/** @param {{ part: 'top' | 'bottom', page: number, side: number, first: boolean, pos: number }} at side – 0 ימין, 1 מרכז,
 * 2 שמאל; pos – תחילת העמוד בחיבור */
function open({ part, page, side, first, pos }) {
  const limit = wordCommandLimit('header_footer', docState)
  if (limit) return toast(limit)
  if (docState.meta.word) return runCommand(part === 'top' ? 'header_edit' : 'footer_edit')
  const { view } = docState,
    { state } = view
  // הכותרות יכולות להיות של מקטע, ולכן הסמן עובר למקטע של העמוד
  if (sectionAt(state.doc, pos)?.pos !== currentSection()?.pos)
    view.dispatch(state.tr.setSelection(TextSelection.near(state.doc.resolve(pos))))
  const look = currentSection()?.node.attrs || null,
    P = sectionPage(docState.meta.layout.page, look),
    odd = (page + (P.firstPage || 1)) % 2 === 1,
    kind = (P.hfZones && zoneKind(P, part, { odd, first })) || (odd || !P.hdrDiffOddEven ? 'odd' : 'even')
  headersDialog(undefined, undefined, { focus: { part, kind, i: side }, scope: look?.hf ? 'section' : 'doc' })
}
const sideAt = (x, box) => Math.max(0, Math.min(2, Math.floor(((box.right - x) / box.width) * 3)))

/** בדפי הכתיבה @param {any} pw PageWrite */
export function watchWritingHeads(pw) {
  pw.paper.addEventListener('dblclick', e => {
    if (!pw.active || docState.meta?.leaflet || !(e.target instanceof Element)) return
    // לא על טקסט, ביאור או כותרת צד: רק על השוליים של הדף
    if (e.target !== pw.paper && !e.target.closest('.pw-top,.pw-foot,.pw-first-header')) return
    const ratio = pw.ratio(),
      usual = pw.geom(),
      box = pw.paper.getBoundingClientRect()
    for (let k = 0; k < pw.pages.length; k++) {
      const top = pw.pageTop(k)
      if (top == null) return
      const y = (e.clientY - top) / ratio,
        g = pw.pages[k].g || usual
      if (y < 0) return
      if (y > g.H) continue
      const part = y <= g.top ? 'top' : y >= g.H - g.bottom ? 'bottom' : null
      if (!part) return
      e.preventDefault()
      // בלי פריסת הדפסה בדפי הכתיבה יש רק כותרת אחת לכולם, והיא בהגדרת העמוד
      if (!printLayoutOn() && !docState.meta.word) return runCommand('standard_page')
      if (!docState.meta.word && editHead(pw, { part, page: k, side: sideAt(e.clientX, box) })) return
      const before = pw.pages[k - 1]?.brk
      return open({
        ...{ part, page: k, side: sideAt(e.clientX, box) },
        ...{ first: !before || !!before.forced, pos: before?.pos ?? 0 }
      })
    }
  })
}

/** בעמודי הספר. לפני הלחיצה הכפולה של החלונית, שעוברת למקום בטקסט @param {HTMLElement} pane */
export function watchBookHeads(pane) {
  const onDouble = e => {
    const row = e.target instanceof Element && e.target.closest('.phead,.pnum'),
      page = row && row.closest('.page')
    if (!(page instanceof HTMLElement)) return
    e.preventDefault()
    e.stopPropagation()
    const part = row.matches('.phead') || row.style.top ? 'top' : 'bottom'
    open({
      part,
      page: +(page.dataset.page || 0),
      side: sideAt(e.clientX, page.getBoundingClientRect()),
      first: page.dataset.sectFirst === '1',
      pos: startOf(page)
    })
  }
  pane.addEventListener('dblclick', onDouble, true)
}
/** הבלוק הראשון של עמוד מעומד, כמקום בחיבור @param {HTMLElement} page */
function startOf(page) {
  const { doc } = docState.view.state,
    id = page.querySelector('[data-bid]')?.getAttribute('data-bid')
  let at = 0
  if (id)
    doc.forEach((node, pos) => {
      if (node.attrs.id === id) at = pos + 1
    })
  return at
}
