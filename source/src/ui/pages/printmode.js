// בחירת הדפסה – הדפסת דפי הכתיבה כפי שהם או העימוד המלא
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { refreshXrefs } from '../../editor/xref.js'
import { standardPrint } from '../../ui/pages/standardprint.js'
import { plPrintPages, printLayoutOn } from './printlayout.js'
import { wordPagesOffered, wordPagesOn, wordPagesRefused } from '../wordpages/index.js'
import { wordPaneOn } from '../wordpages/pane.js'

/** ההדפסה הולכת לפי חלונית העימוד: "Word" שנבחר בה, או מסמך Word שלא נבחר לו עימוד אחר */
export const printsWord = () => wordPaneOn() || (wordPagesOffered() && !wordPagesRefused())
/** התבנית של העימוד התורני שפתוח ליד מסמך Word (wordlayout.js) @returns {string} */
export const wordLayoutKey = () =>
  (docState.meta?.word && /** @type {HTMLSelectElement | null} */ (document.querySelector('.wl-pane select'))?.value) ||
  ''
const printWord = () => import('../wordpages/print.js').then(m => new m.WordPrint().print())

export function writingPrintSelected(meta = docState.meta) {
  return (
    !meta?.word &&
    (printLayoutOn(meta) ? plPrintPages(meta) : meta?.settings?.printMode === 'current') &&
    !!services.pageWrite?.active
  )
}

// בפריסת הדפסה אפשר לפתוח את דפי הכתיבה גם כשהם סגורים. במצב "דפי הכתיבה כאשר עובדים בהם" הם חייבים להיות פעילים.
export function usesWritingPages(meta = docState.meta) {
  if (meta === docState.meta && printsWord()) return false
  return !meta?.leaflet && !meta?.word && (printLayoutOn(meta) ? plPrintPages(meta) : writingPrintSelected(meta))
}

export function previewUsesWritingPages() {
  return userPrefs.prefs.uxPrint !== false ? usesWritingPages() : plPrintPages()
}

export function printCurrent() {
  if (docState.meta?.leaflet) return services.leaflet.print()
  refreshXrefs() // שדה תאריך בחיבור שנשאר פתוח מאתמול
  // עימוד תורני שפתוח ליד מסמך Word: הוא מה שמודפס
  if (wordLayoutKey()) return import('./wordlayout.js').then(m => m.wordLayoutView().print())
  if (printsWord()) return printWord()
  if (userPrefs.prefs.uxPrint !== false) return usesWritingPages() ? printWriting() : services.ui.printBook()
  if (docState.meta?.word) return services.ui.printBook()
  if (printLayoutOn()) return plPrintPages() ? printWriting() : services.ui.printBook()
  return writingPrintSelected() ? standardPrint() : services.ui.printBook()
}

export function printWriting() {
  if (!docState.meta || docState.meta.leaflet) return false
  if (wordPagesOn()) return printWord()
  if (!services.pageWrite?.active) {
    const built = events.once('pagewrite') // הדפים נבנים לפני ההדפסה
    services.ui.setView('write')
    if (!docState.meta.word) services.ui.writeLayout('pages')
    return built.then(() => standardPrint())
  }
  return standardPrint()
}
