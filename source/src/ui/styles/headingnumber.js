// "התאמה אישית" ברשימת המספור של הכותרות (סרגל, הגדרות): חלון קטן עם השדות של חלון הסגנון
import { el, headingNumber } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { dialog } from '../dom.js'
import { headingNumberFields, lookDraft, writeNumber } from './stylelook.js'

/** @param {number} level @param {() => void} [done] אחרי הסגירה, גם בביטול */
export function headingNumberDialog(level, done) {
  const st = docState.meta.styles.heading[level],
    d = { ...lookDraft(st, false), num: 'custom' }
  const sample = el('p', { class: 'style-specimen', dir: 'rtl' })
  const paint = () => {
    sample.textContent = [1, 2, 11].map(n => headingNumber(d, n, [n])).join('  ·  ')
  }
  paint()
  dialog({
    title: 'מספור כותרת ' + level,
    body: el('div', {}, el('div', { class: 'frm' }, ...headingNumberFields(d, paint)), sample),
    onClose: done,
    buttons: [
      {
        label: 'עדכון הסגנון בחיבור',
        cls: 'pri',
        click: () => {
          writeNumber(st, d)
          editorHooks.metaChanged()
        }
      },
      { label: 'ביטול' }
    ]
  })
}
