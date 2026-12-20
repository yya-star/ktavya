// בחירת הדפסה – הדפסת דפי הכתיבה כפי שהם או העימוד המלא
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { standardPrint } from '../../ui/pages/standardprint.js'
import { plPrintPages, printLayoutOn } from './printlayout.js'

export function writingPrintSelected() {
  return (
    !docState.meta?.word &&
    (printLayoutOn() ? plPrintPages() : docState.meta?.settings.printMode === 'current') &&
    !!services.pageWrite?.active
  )
}

export function printCurrent() {
  if (docState.meta?.leaflet) return services.leaflet.print()
  if (docState.meta?.word) return services.ui.printBook()
  if (printLayoutOn()) return plPrintPages() ? printWriting() : services.ui.printBook() // פריסת הדפסה – הדפים שעל המסך (או העימוד לפי התבנית שנבחרה)
  return writingPrintSelected() ? standardPrint() : services.ui.printBook()
}

export function printWriting() {
  if (!docState.meta || docState.meta.leaflet) return false
  if (!services.pageWrite?.active) {
    const built = events.once('pagewrite') // הדפים נבנים לפני ההדפסה
    services.ui.setView('write')
    if (!docState.meta.word) services.ui.writeLayout('pages')
    return built.then(() => standardPrint())
  }
  return standardPrint()
}
