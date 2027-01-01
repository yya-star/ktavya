import { hideMarks } from '../../doc/objectmark.js'
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { printRoot } from './pdfprint.js'
import { askUnseen } from './printask.js'
import { paperOf, paperRules } from './papersize.js'

/** מה שמעוגן לתחתית העמוד מקבל מקום קבוע מלמעלה @param {Element} src העמוד שבתצוגה @param {Element} copy */
function holdPlaces(src, copy) {
  ;[...src.children].forEach((child, i) => {
    const at = getComputedStyle(child),
      twin = copy.children[i]
    if (at.position !== 'absolute' || !twin.style) return
    Object.assign(twin.style, { top: at.top, height: at.height, bottom: 'auto' })
  })
}

// הדפסה: אותו חישוב עימוד, ללא זום
// opts.page, opts.exact – לתצוגת העימוד של מסמך Word (wordlayout.js): הדף, כשהוא אינו של ההגדרות של החיבור, ומה שעומד
// בתחתית נשאר במקומו גם אחרי קיצור העמוד
// opts (הפקה לדפוס): bleed – גלישה במ״מ, marks – סימני חיתוך ופרטי עמוד בשוליים, from/to – טווח עמודים
export async function printBook(state, wrap, run, opts = {}) {
  const book = docState.tab
  const revision = book.revision
  const source = docState.view.state.doc
  while (state.running) await new Promise(r => setTimeout(r, 50))
  await run(true, true)
  while (state.running) await new Promise(r => setTimeout(r, 50))
  if (docState.tab !== book) {
    services.toast('החיבור הפעיל השתנה. יש לפתוח שוב את ההדפסה בחיבור הרצוי.')
    return
  }
  if (!state.result) {
    services.toast('ההפקה נעצרה. פרטי התקלה מופיעים בתצוגת הספר.')
    return
  }
  // Even with diagnostic reuse enabled, never hand off an incomplete or superseded book.
  if (
    state.result.partial ||
    state.partial ||
    state.laidDoc !== source ||
    book.revision !== revision ||
    docState.view.state.doc !== source
  ) {
    services.toast('ההפקה נעצרה כי העימוד חלקי או שהחיבור השתנה. רעננו את העימוד ונסו שוב.')
    return
  }
  const count = state.result.pages.length
  if ((opts.from || 1) > count || (opts.to && (opts.to > count || opts.to < (opts.from || 1)))) {
    services.toast('בחיבור יש ' + count + ' עמודים. יש לבחור טווח בתוכם.')
    return
  }
  if (!opts.into) {
    const { from, to } = opts
    if (!(await askUnseen({ result: state.result, template: !!opts.exact, from, to, total: count }))) return
  }
  // into – בונים את הגיליונות בתוך רכיב אחר (תצוגה מקדימה) בלי לפתוח את חלון ההדפסה
  let root = opts.into || document.getElementById('print-root')
  if (!root) {
    root = el('div', { id: 'print-root' })
    document.body.append(root)
  }
  root.innerHTML = ''
  const P = opts.page?.() || docState.meta.layout.page
  const bleed = Math.max(0, +opts.bleed || 0),
    slug = opts.marks ? 12 : 0,
    off = bleed + slug
  const W = P.w + 2 * off,
    H = P.h + 2 * off
  const st = el('style', {})
  root.append(st)
  const pages = []
  for (const n of wrap.children) {
    if (n.tagName === 'STYLE') {
      root.append(n.cloneNode(true))
      continue
    }
    if (!n.matches('.sheet-shell,.page')) continue
    pages.push(n.matches('.sheet-shell') ? n.firstElementChild : n)
  }
  const from = Math.max(1, opts.from || 1),
    to = Math.min(pages.length, opts.to || pages.length)
  if (!count || pages.length !== count) {
    services.toast('ההפקה נעצרה כי מספר העמודים אינו תואם לעימוד.')
    return
  }
  const chosen = pages.slice(from - 1, to),
    papers = paperRules(
      chosen.map(src => paperOf(src, P)),
      P,
      2 * off
    )
  if (!opts.into) st.textContent = papers.css
  chosen.forEach((src, k) => {
    const c = src.cloneNode(true),
      paper = paperOf(src, P),
      W = paper.w + 2 * off,
      H = paper.h + 2 * off
    c.style.transform = ''
    if (opts.exact) holdPlaces(src, c)
    c.querySelectorAll('.page-num-tag,.lm-mark,.op-layer').forEach(x => x.remove())
    c.classList.remove('flash')
    hideMarks(c)
    if (!off) {
      // Printer drivers round page sizes to whole points. Leave the final
      // millimetre to the driver; all content coordinates remain unchanged.
      c.style.height = paper.h - 1.5 + 'mm'
      c.style.overflow = 'visible'
      papers.name(c, paper)
      root.append(c)
      return
    }
    // גיליון לדפוס: העמוד במרכז, גלישה סביבו, וסימני חיתוך מחוץ לגלישה
    const sheet = el('div', { class: 'press-sheet', style: { width: W + 'mm', height: H - 1.5 + 'mm' } })
    papers.name(sheet, paper)
    sheet.style.setProperty('--bleed', bleed + 'mm') // צבע העמוד נמשך עד קצה הגלישה
    Object.assign(c.style, {
      position: 'absolute',
      top: off + 'mm',
      right: off + 'mm',
      margin: '0',
      boxShadow: 'none',
      overflow: 'visible'
    })
    sheet.append(c)
    if (opts.marks) {
      const L = 8,
        gap = Math.max(bleed, 2)
      const line = (x, y, w, h) =>
        sheet.append(
          el('div', {
            class: 'crop-mark',
            style: { left: x + 'mm', top: y + 'mm', width: w + 'mm', height: h + 'mm' }
          })
        )
      for (const x of [off, off + paper.w])
        for (const y of [off, off + paper.h]) {
          const sx = x === off ? -1 : 1,
            sy = y === off ? -1 : 1
          line(sx < 0 ? x - gap - L : x + gap, y, L, 0) // אופקי
          line(x, sy < 0 ? y - gap - L : y + gap, 0, L) // אנכי
        }
      sheet.append(
        el(
          'div',
          { class: 'press-info', style: { top: slug / 2 - 1.5 + 'mm', right: off + 'mm' } },
          `${docState.meta.title || ''} · עמוד ${from + k} · ${paper.w}×${paper.h} מ״מ${bleed ? ' · גלישה ' + bleed + ' מ״מ' : ''}`
        )
      )
    }
    root.append(sheet)
  })
  if (opts.into) return { count, from, to, W, H, off }
  setTimeout(() => printRoot(), 100)
}
