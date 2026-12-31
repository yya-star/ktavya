// @ts-check
// חלון "עיצוב אות הפתיחה": הגובה בשורות והמסגרת, לפסקאות שנבחרו. האישור הוא צעד ביטול אחד
import { docState } from '../../ctx/doc.js'
import { curBlock, setParaAttrs } from '../../commands/format.js'
import { capInk } from '../../ornaments/looks.js'
import { el } from '../../util.js'
import { row, sel } from '../dialogs/controls.js'
import { dialog } from '../dom.js'
import { capLooks, lookGrid } from './lookgrid.js'

export function capDialog() {
  const now = curBlock()?.attrs || {}
  let lines = now.dropcap === true || !now.dropcap ? 3 : +now.dropcap,
    look = (now.dropcap && now.capLook) || ''
  const color = capInk(docState.meta),
    place = el('div'),
    draw = () => place.replaceChildren(lookGrid(capLooks({ lines, color }), look, id => (look = id), 'מסגרת לאות'))
  draw()
  const height = sel(
    [2, 3, 4].map(n => [String(n), 'בגובה ' + n + ' שורות']),
    String(lines),
    v => {
      lines = +v
      draw()
    }
  )
  return dialog({
    title: 'עיצוב אות הפתיחה',
    body: el('div', { class: 'cap-dialog' }, el('div', { class: 'cap-height' }, ...row('גובה', height)), place),
    buttons: [
      {
        ...{ label: 'אישור', cls: 'pri' },
        click: () => void setParaAttrs({ dropcap: lines === 3 ? true : lines, capLook: look || null })
      },
      ...(now.dropcap
        ? [{ label: 'בלי אות פתיחה', click: () => void setParaAttrs({ dropcap: null, capLook: null }) }]
        : []),
      { label: 'ביטול' }
    ]
  })
}
