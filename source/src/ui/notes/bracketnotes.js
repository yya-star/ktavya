// החלון "סוגריים ← הערות" ו"הערות ← סוגריים": מסביר מה יקרה, מראה כמה נמצאו, ורק אז מחליף
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { shownSystems } from '../../doc/notetypes.js'
import { WORD_SYSTEMS } from '../../word/wordmode.js'
import { bracketPrefs } from '../../editor/bracketlive.js'
import {
  bracketsToNotes,
  countBrackets,
  countNotes,
  notesToBrackets,
  scaleBrackets
} from '../../editor/notes/brackets.js'
import { dialog, toast } from '../dom.js'

const KINDS = [
  ['round', '( ) עגולים'],
  ['square', '[ ] מרובעים'],
  ['curly', '{ } מסולסלים']
]
const selected = () => {
  const { from, to, empty } = docState.view.state.selection
  return !empty && to - from > 2 ? { from, to } : null
}
const line = (label, ...items) => el('div', { class: 'br-row' }, el('span', { class: 'l' }, label), ...items)

/** @param {boolean} toNotes הכיוון: סוגריים להערות, או הערות לסוגריים */
export function bracketNotesDialog(toNotes) {
  const types = shownSystems(docState.meta).filter(s => !docState.meta.word || WORD_SYSTEMS.has(s.id))
  const range = selected()
  const saved = userPrefs.prefs.bracketNotes || {}
  const pick = (label, options, value) => {
    const s = el('select', { 'aria-label': label, onchange: () => refresh() })
    for (const [v, name] of options) s.append(el('option', { value: v }, name))
    if (options.some(([v]) => v === value)) s.value = value
    return s
  }
  const kind = pick('סוג הסוגריים', KINDS, saved.kind),
    type = pick(
      'סוג ההערה',
      types.map(s => [s.id, s.name]),
      saved.type
    ),
    only = el('input', { type: 'checkbox', checked: !!range || null, onchange: () => refresh() }),
    status = el('div', { class: 'hint', role: 'status' })
  const scope = () => (range && only.checked ? range : {})
  let run = null
  function refresh() {
    const { doc } = docState.view.state,
      n = toNotes ? countBrackets(doc, kind.value, scope()) : countNotes(doc, type.value, scope())
    status.textContent = n
      ? toNotes
        ? `נמצאו ${n} סוגריים שיהפכו להערות`
        : `נמצאו ${n} הערות שיעברו לטקסט`
      : toNotes
        ? 'לא נמצאו סוגריים כאלה'
        : 'לא נמצאו הערות מהסוג הזה'
    if (run) run.disabled = !n
  }
  dialog({
    title: toNotes ? 'סוגריים ← הערות' : 'הערות ← סוגריים',
    size: 'small',
    body: el(
      'div',
      { class: 'brackets-dlg' },
      el(
        'p',
        { class: 'hint' },
        toNotes
          ? 'מה שכתוב בסוגריים בתוך הטקסט יהפוך להערה, והסוגריים יימחקו. סוגריים בתחילת פסקה, כמו (א), נשארים.'
          : 'כל הערה מהסוג שנבחר תעבור לתוך הטקסט, בסוגריים, במקום שבו היה הסימן שלה.'
      ),
      line('סוגריים', kind),
      line('סוג ההערה', type),
      line(
        'היקף',
        range ? el('label', { class: 'chk' }, only, 'רק בטקסט המסומן') : el('span', { class: 'hint' }, 'בכל החיבור')
      ),
      status
    ),
    buttons: [
      {
        label: 'המרה',
        cls: 'pri',
        click: close => {
          userPrefs.prefs.bracketNotes = { kind: kind.value, type: type.value }
          userPrefs.savePrefs()
          const n = (toNotes ? bracketsToNotes : notesToBrackets)(kind.value, type.value, scope())
          close()
          toast(toNotes ? `${n} סוגריים הפכו להערות (Ctrl+Z מבטל)` : `${n} הערות עברו לטקסט (Ctrl+Z מבטל)`)
        }
      },
      { label: 'ביטול' }
    ]
  })
  run = document.querySelector('.dlg-back:last-of-type .dlg-foot .pri')
  refresh()
}

/** @param {number} step */
export function resizeBrackets(step) {
  const { kinds, notes } = bracketPrefs(),
    { count, sizes } = scaleBrackets(kinds.length ? kinds : ['round'], step, { notes, ...selected() })
  toast(
    count
      ? `${count} סוגריים${sizes.length === 1 ? ' בגודל ' + sizes[0] + '%' : step < 0 ? ' הוקטנו' : ' הוגדלו'} (Ctrl+Z מבטל)`
      : 'לא נמצאו סוגריים. את סוג הסוגריים בוחרים ב"עיצוב סוגריים"'
  )
}
