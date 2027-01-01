// @ts-check
// הדפסת הטקסט המסומן בלבד: הקטע המסומן כמסמך קטן, במידות העמוד ובשוליים של החיבור, וההערות שבו אחריו. הדפדפן מחלק
// אותו לעמודים. לא נוגע בחיבור ולא בעימוד שלו.
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { schema } from '../../doc/schema.js'
import { hideMarks } from '../../doc/objectmark.js'
import { docCSS } from '../../doc/docstyles.js'
import { exportHTML } from '../../io/export.js'
import { el } from '../../util.js'
import { askUnseen } from './printask.js'
import { printRoot } from './pdfprint.js'

/** המסמך של הבחירה, או null @param {any} view @returns {any} */
export function selectionDoc(view) {
  const { from, to, empty } = view.state.selection
  if (empty) return null
  const { doc } = view.state
  if (doc.inlineContent)
    return schema.nodes.doc.create(null, schema.nodes.paragraph.create(null, doc.slice(from, to).content))
  return doc.cut(from, to)
}

export async function printSelection() {
  const doc = selectionDoc(docState.activeView())
  if (!doc) {
    services.toast('סמנו קודם את הטקסט להדפסה')
    return false
  }
  if (!(await askUnseen({ doc }))) return false
  const { meta } = docState,
    P = meta.layout.page
  const page = new DOMParser().parseFromString(exportHTML(doc, meta), 'text/html')
  const root = document.getElementById('print-root') || el('div', { id: 'print-root' })
  const side = (P.inner + P.outer) / 2
  root.replaceChildren(
    el('style', {}, `@page{size:${P.w}mm ${P.h}mm;margin:${P.top}mm ${side}mm ${P.bottom}mm}`),
    el('style', {}, docCSS(meta, '.print-selection')),
    el('div', { class: 'print-selection ky-doc', dir: 'rtl' }, ...page.body.querySelector('.ky-doc').childNodes)
  )
  hideMarks(root)
  document.body.append(root)
  await document.fonts.ready
  await Promise.all([...root.querySelectorAll('img')].map(img => img.decode?.().catch(() => {})))
  const cleanup = () => root.querySelector('.print-selection') && root.replaceChildren()
  window.addEventListener('afterprint', cleanup, { once: true })
  await printRoot()
  return true
}
