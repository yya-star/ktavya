import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { el } from '../../util.js'
import { printRoot } from './pdfprint.js'
import { askUnseen } from './printask.js'
import { offerAlign } from './colalign.js'
import { sheetContext, buildSheets, sizedPages } from './printsheet.js'
import { display, printedDisplay } from '../../editor/track/display.js'

// opts.into – בונים את הגיליונות לתוך אלמנט (תצוגה מקדימה) ולא מדפיסים; מחזיר { W, H, count, from }
export const standardPrint = (opts = {}) => printedDisplay(() => printSheets(opts))

async function printSheets(opts) {
  const pw = services.pageWrite,
    tab = docState.tab
  if (!pw?.active) return false
  // טורים שלא יושרו – הצעה ליישר לפני ההדפסה (בתצוגה המקדימה – לפני פתיחתה, printpreview.js)
  if (!opts.into && !(await offerAlign())) return false
  await document.fonts.ready
  await Promise.all([...pw.paper.querySelectorAll('img')].map(im => im.decode?.().catch(() => {})))
  if (tab !== docState.tab || !pw.active) return false
  pw.paginate(true)
  if (!opts.into && !(await askUnseen({ total: pw.pages.length }))) return false
  const ctx = sheetContext(pw)
  const P = ctx.P
  const root = document.getElementById('print-root') || el('div', { id: 'print-root' })
  root.replaceChildren(el('style', {}, '@page{size:' + P.w + 'mm ' + P.h + 'mm;margin:0}' + sizedPages(pw.pages)))
  document.body.append(root)
  root.classList.add('preparing-sheets')
  try {
    buildSheets(ctx, [...pw.pages.keys()], root)
    // הגיליונות נשארים גם אחרי שהתצוגה בעורך משתנה
    for (const shell of root.children) shell.classList.add('tc-' + display())
  } catch (error) {
    root.replaceChildren()
    services.toast(error.message)
    return false
  } finally {
    root.classList.remove('preparing-sheets')
  }
  if (opts.into) {
    const shells = [...root.querySelectorAll(':scope > .standard-print-shell')]
    opts.into.append(...shells)
    root.replaceChildren()
    return { W: P.w, H: P.h, count: shells.length, from: 1 }
  }
  const cleanup = () => {
    if (root.firstElementChild?.nextElementSibling?.matches('.standard-print-shell')) root.replaceChildren()
  }
  window.addEventListener('afterprint', cleanup, { once: true })
  printRoot() // PDF ותצוגה מקדימה (במפעיל), אחרת חלון ההדפסה
  return true
}
