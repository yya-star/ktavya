// @ts-check
// הסרת הכותרות, ומספר העמוד שלמעלה או למטה, במסמך Word פתוח: בכותרות של המקטע שבו הסמן. עריכה חופשית שלהן, עם מספר
// בכל מקום אחר – בחלון הכותרות (ui/dialogs/wordheads.js).
import { docState } from '../ctx/doc.js'
import { editorHooks } from '../ctx/editor.js'
import { services } from '../ctx/services.js'
import { clearHead, sectionHeads, withNumber, withoutNumber } from '../word/wordmode/pageNumbers.js'
import { loadLast, sectionAtPos, sectionsOf } from '../word/wordmode/sectionList.js'

/** @typedef {import('../word/wordmode/headParts.js').Part} Part */

/** @param {Part[]} parts @param {(xml: string, part: Part, type: string) => string} change @param {string} nothing */
async function changeHeads(parts, change, nothing) {
  const { tab, view } = docState
  try {
    await loadLast(tab.wordPkg)
    const list = sectionsOf(view.state.doc, tab.wordPkg, tab.meta),
      at = sectionAtPos(list, view.state.selection.from),
      /** @type {Record<string, string>} */
      made = {}
    for (const part of parts)
      for (const { type, path, xml } of await sectionHeads(tab, list, at, part)) {
        const next = change(xml, part, type)
        if (next !== xml) made[path] = next
      }
    if (docState.tab !== tab) return
    if (!Object.keys(made).length) return void services.toast(nothing)
    tab.meta.word = { ...tab.meta.word, heads: { ...tab.meta.word.heads, ...made } }
    editorHooks.metaChanged()
  } catch (e) {
    services.logError?.(e, 'wordheads')
    services.toast('לא ניתן לשנות את הכותרות של המסמך הזה.')
  }
}

/** @param {Part} part */
export const removeWordHead = part => changeHeads([part], clearHead, 'אין כאן כותרת להסרה.')
/** במקטע שהעמוד הראשון שלו שונה, העמוד הראשון נשאר בלי מספר, כמו ב־Word @param {Part} part */
export const addWordNumber = part =>
  changeHeads([part], (xml, at, type) => (type === 'first' ? xml : withNumber(xml, at)), 'מספר העמוד כבר נמצא שם.')
export const removeWordNumbers = () =>
  changeHeads(
    ['header', 'footer'],
    withoutNumber,
    'לא נמצא מספר עמוד שעומד לבדו. מספר שבתוך טקסט מוחקים בעריכת הכותרת.'
  )
