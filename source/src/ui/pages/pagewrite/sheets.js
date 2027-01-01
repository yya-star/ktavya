// @ts-check
// הגיליונות שמאחורי דפי הכתיבה: אלמנט לכל עמוד, רק כשיש מה לצייר לפי עמוד – שוליים מראה (mirror.js), רקע העמוד
// ומספרי שורות (layout/decor). אותו רקע נכנס גם לגיליונות ההדפסה והחלונית (printsheet.js, printpane.js)
import { docState } from '../../../ctx/doc.js'
import { events } from '../../../ctx/events.js'
import { decorOf, hasBackdrop } from '../../../doc/pagedecor.js'
import { pageDecor, putDecor } from '../../../layout/decor/draw.js'
import { labelsLayer, putLabels } from '../../../layout/decor/labels.js'
import { el } from '../../../util.js'
import { printLayoutOn } from '../printlayout.js'
import { lineLabels } from './linenums.js'
import { mirrorShift } from './mirror.js'

/** @param {any} g pw.geom() @param {number} shift mirrorShift @returns {import('../../../layout/decor/draw.js').PageBox} */
function boxOf(g, shift) {
  const P = docState.meta.layout.page,
    shown = printLayoutOn(),
    num = (shown && P.pageNum) || ''
  return {
    ...{ w: g.W, h: g.H, top: g.top, bottom: g.bottom },
    right: shift ? g.out : g.inn,
    left: shift ? g.inn : g.out,
    headTop: shown && (P.header || num.startsWith('top')) ? Math.min(g.top, g.head) : g.top,
    footBottom: num.startsWith('bottom') ? Math.min(g.bottom, g.foot) : g.bottom
  }
}

/** הרקע והמספרים של העמוד k, בתוך הגיליון שלו @param {any} pw @param {number} k @param {HTMLElement} sheet */
export function dressSheet(pw, k, sheet) {
  const { meta } = docState,
    labels = pw.lineLabels?.[k]
  putDecor(sheet, pageDecor(meta, k, boxOf(pw.pages?.[k]?.g || pw.geom(), mirrorShift(meta, k))))
  putLabels(sheet, labels ? labelsLayer(labels, decorOf(meta).lines, meta) : null)
}

/** רקע לכל עמוד על המסך, מוזז בעמודים הזוגיים של שוליים מראה
 * @param {any} pw PageWrite @param {any[]} pages @param {any} g @param {number} ratio */
export function drawSheets(pw, pages, g, ratio) {
  const { meta } = docState,
    d = decorOf(meta),
    mirror = printLayoutOn() && !!meta.layout.page.mirror && pages.length > 0,
    sized = pages.some(pg => pg.g),
    on = mirror || sized || (pages.length > 0 && (hasBackdrop(d) || !!d.lines))
  pw.paper.classList.toggle('pw-mirror', mirror)
  pw.paper.classList.toggle('pw-sheeted', on)
  pw.paper.classList.toggle('pw-sized', sized)
  pw.lineLabels = on ? lineLabels(pw, g, ratio) : null
  if (!on) {
    pw.sheets?.remove()
    pw.sheets = null
    return
  }
  if (!pw.sheets || !pw.sheets.isConnected) {
    pw.sheets = el('div', { class: 'pw-sheets', 'aria-hidden': 'true' })
    pw.paper.prepend(pw.sheets)
  }
  const top0 = pw.paper.getBoundingClientRect().top,
    old = [...pw.sheets.children],
    tops = pages.map((_, k) => pw.pageTop(k))
  const kids = pages.flatMap((pg, k) => {
    if (tops[k] == null) return []
    const dx = mirrorShift(meta, k),
      size = pg.g || g,
      sheet = old[k] || el('div', { class: 'pw-sheet' })
    Object.assign(sheet.style, {
      top: (tops[k] - top0) / ratio + 'px',
      height: size.H + 'px',
      left: (g.W - size.W) / 2 - dx + 'px',
      width: size.W + 'px'
    })
    dressSheet(pw, k, sheet)
    pw.pageEls.get(pg.uid)?.num.classList.toggle('even', dx !== 0)
    return [sheet]
  })
  if (kids.length !== old.length || kids.some((sheet, i) => sheet !== old[i])) pw.sheets.replaceChildren(...kids)
}

/** שינוי ברקע בלבד: מציירים שוב, בלי לעמד @param {any} pw */
export function redrawSheets(pw) {
  if (pw.active && pw.pages.length) drawSheets(pw, pw.pages, pw.geom(), pw.ratio())
  events.emit('sheets-drawn')
}
