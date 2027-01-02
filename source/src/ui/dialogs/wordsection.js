// @ts-check
// הטורים ומספרי העמודים של המקטע שבו הסמן, במסמך Word. המספרים עצמם יושבים בכותרות של הקובץ
import { docState } from '../../ctx/doc.js'
import { setWordColumns, setWordNumbers, wordSectionNow } from '../../commands/wordsections.js'
import { MAX_COLS } from '../../doc/sections.js'
import { PAGE_FORMATS, formatOfWord } from '../../doc/pagenumbers.js'
import { el } from '../../util.js'
import { box, hint } from './actionForm.js'
import { chk, num, row, sel } from './controls.js'
import { startRow } from './numberfields.js'

export function wordColumnsDialog() {
  const { meta } = docState,
    { columns, count } = wordSectionNow(),
    draft = { ...columns },
    most = Math.max(MAX_COLS, columns.n),
    /** @param {string} name @param {(value: any) => any} clean */
    set = (name, clean) => (/** @type {any} */ value) => {
      draft[name] = clean(value)
    },
    between = (v, least, top) => Math.max(least, Math.min(top, v))
  const body = el(
    'div',
    { class: 'pn-dlg' },
    el(
      'div',
      { class: 'frm' },
      ...row(
        'מספר טורים',
        num(
          draft.n,
          set('n', v => between(Math.round(v) || 1, 1, most)),
          1,
          1,
          most
        )
      ),
      ...row(
        'רווח בין טורים',
        el(
          'span',
          {},
          num(
            draft.gap,
            set('gap', v => between(v ?? columns.gap, 0, 100)),
            0.5,
            0,
            100
          ),
          ' מ״מ'
        )
      ),
      ...row('', chk(draft.rule, set('rule', Boolean), 'קו בין הטורים'))
    ),
    hint(count > 1 ? 'השינוי חל על המקטע שבו הסמן. הטורים ברוחב שווה.' : 'השינוי חל על כל המסמך. הטורים ברוחב שווה.')
  )
  box('טורים', body, 'אישור', () => docState.meta !== meta || setWordColumns(draft))
}

export function wordNumbersDialog() {
  const { meta } = docState,
    { numbers: now, count } = wordSectionNow(),
    known = formatOfWord(now.fmt),
    draft = { fmt: now.fmt, start: now.start },
    sample = el('div', { class: 'pn-sample', 'aria-live': 'polite' })
  const draw = () => {
    const code = formatOfWord(draft.fmt),
      from = draft.start ?? 1
    sample.replaceChildren(
      ...(code ? [0, 1, 2].map(i => el('span', {}, PAGE_FORMATS[code].f(from + i))) : [el('span', {}, 'כמו בקובץ')])
    )
  }
  // דף ועמוד אינו צורה של Word, וצורה שרושם לא מכיר נשארת כמו בקובץ
  const formats = [
    ...(known ? [] : [[now.fmt, 'כמו בקובץ']]),
    ...Object.entries(PAGE_FORMATS)
      .filter(([code]) => code !== 'daf')
      .map(([code, f]) => [code === known ? now.fmt : f.word, f.name])
  ]
  const body = el(
    'div',
    { class: 'pn-dlg' },
    el(
      'div',
      { class: 'frm' },
      ...row(
        'צורת המספר',
        sel(formats, now.fmt, v => {
          draft.fmt = v
          draw()
        })
      ),
      ...startRow(
        now.start,
        v => {
          draft.start = v
          draw()
        },
        'pn-start'
      )
    ),
    sample,
    hint(
      count > 1
        ? 'השינוי חל על המקטע שבו הסמן. המספרים נראים כשיש מספר עמוד בכותרת של המסמך.'
        : 'השינוי חל על כל המסמך. המספרים נראים כשיש מספר עמוד בכותרת של המסמך.'
    )
  )
  draw()
  box('עיצוב מספרי עמודים', body, 'אישור', () => docState.meta !== meta || setWordNumbers(draft))
}
