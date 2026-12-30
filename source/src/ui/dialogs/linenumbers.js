// חלון "מספור שורות", כמו ב־Word: התחלה, קפיצה, מרחק מהטקסט, ומתי המספור מתחיל מחדש
import { applyDecor } from '../../commands/pagedecor.js'
import { docState } from '../../ctx/doc.js'
import { LINES, decorOf } from '../../doc/pagedecor.js'
import { el } from '../../util.js'
import { box, hint, row } from './actionForm.js'
import { chk, num, sel } from './controls.js'

export function lineNumbersDialog() {
  const now = decorOf(docState.meta).lines,
    draft = { ...LINES, ...now }
  let on = true
  const fields = el(
    'div',
    { class: 'frm' },
    ...row(
      'מספור',
      sel(
        [
          ['cont', 'רציף בכל החיבור'],
          ['page', 'מתחיל מחדש בכל עמוד'],
          ['section', 'מתחיל מחדש בכל מקטע']
        ],
        draft.mode,
        v => (draft.mode = v)
      )
    ),
    ...row(
      'התחלה ב',
      num(draft.start, v => (draft.start = v || 1), 1, 1, 32767)
    ),
    ...row(
      'להציג מספר כל (שורות)',
      num(draft.by, v => (draft.by = v || 1), 1, 1, 100)
    ),
    ...row(
      'מרחק מהטקסט (מ״מ)',
      num(draft.dist, v => (draft.dist = v || 0), 0.5, 0, 50)
    )
  )
  const toggle = chk(
    true,
    v => {
      on = v
      for (const field of fields.querySelectorAll('input,select')) field.disabled = !v
    },
    'מספור שורות'
  )
  box(
    'מספור שורות',
    el(
      'div',
      {},
      toggle,
      fields,
      hint(
        'ממוספרות השורות של גוף החיבור בלבד, בלי הערות, טבלאות וכותרות עמוד. מרחק 0 – אוטומטי. לפסקה אחת: "ללא מספור שורות לפסקה זו".'
      )
    ),
    'אישור',
    () => applyDecor('lines', on ? { ...draft } : null)
  )
}
