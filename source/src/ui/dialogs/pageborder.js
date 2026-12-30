// חלון "גבולות עמוד": סוג המסגרת, הקו או העיטור, המרחק והעמודים שבהם היא מופיעה
import { applyDecor } from '../../commands/pagedecor.js'
import { docState } from '../../ctx/doc.js'
import {
  BORDER,
  BORDER_ORNAMENTS,
  BORDER_STYLES,
  MAX_DIST,
  borderWidths,
  cleanDecor,
  decorOf,
  isOrnament
} from '../../doc/pagedecor.js'
import { el } from '../../util.js'
import { dialog } from '../dom.js'
import { textColors } from '../textcolors.js'
import { stop } from './actionForm.js'
import { chk, num, row, sel } from './controls.js'
import { colorField, decorPreview, withPreview } from './decorpreview.js'

const LINE_WIDTHS = [0.25, 0.5, 0.75, 1, 1.5, 2.25, 3, 4.5, 6]
const ORNAMENT_WIDTHS = [8, 10, 12, 15, 18, 22, 26, 31]
const SIDES = [
  ['t', 'עליון'],
  ['b', 'תחתון'],
  ['r', 'ימין'],
  ['l', 'שמאל']
]
// המרחק הרגיל לכל צורת מדידה, כמו ב־Word
const DISTANCES = { page: { t: 24, r: 24, b: 24, l: 24 }, text: { t: 1, r: 4, b: 1, l: 4 } }

const kindOf = b => (!b ? 'none' : b.shadow ? 'shadow' : b.sides === 'trbl' ? 'box' : 'custom')

export function pageBorderDialog() {
  const now = decorOf(docState.meta).border,
    draft = structuredClone(now || BORDER)
  // פתיחה ראשונה מציעה מסגרת, ו"אישור" מוסיף אותה
  let kind = now ? kindOf(now) : 'box'
  const read = () => (kind === 'none' ? null : { ...draft, shadow: kind === 'shadow' }),
    // התצוגה מראה עמוד אחד, ולכן גם גבול שאינו בעמוד הראשון נראה בה
    preview = decorPreview(() => ({ border: read() && { ...read(), on: 'all' } }))
  const set = change => {
    Object.assign(draft, change)
    preview.draw()
  }

  const widths = el('div')
  const drawWidths = () => {
    const list = isOrnament(draft.style) ? ORNAMENT_WIDTHS : LINE_WIDTHS,
      [min, max] = borderWidths(draft.style)
    if (draft.width < min || draft.width > max) draft.width = isOrnament(draft.style) ? 15 : BORDER.width
    // עובי שהגיע מקובץ ואינו ברשימה
    const all = list.includes(draft.width) ? list : [...list, draft.width].sort((a, b) => a - b)
    widths.replaceChildren(
      sel(
        all.map(w => [String(w), w + ' נק׳']),
        String(draft.width),
        v => set({ width: +v })
      )
    )
    widths.firstElementChild.setAttribute('aria-label', 'עובי')
  }
  const styles = el(
    'select',
    {
      onchange: () => {
        draft.style = styles.value
        if (isOrnament(draft.style)) pickKind('box')
        drawWidths()
        sync()
      }
    },
    el('optgroup', { label: 'קווים' }, ...BORDER_STYLES.map(([k, n]) => el('option', { value: k }, n))),
    el('optgroup', { label: 'מסגרות מעוטרות' }, ...BORDER_ORNAMENTS.map(([k, n]) => el('option', { value: k }, n)))
  )
  styles.value = draft.style

  const kinds = new Map(
    [
      ['none', 'ללא'],
      ['box', 'מסגרת'],
      ['shadow', 'צל'],
      ['custom', 'מותאם']
    ].map(([k, name]) => [
      k,
      el(
        'button',
        { type: 'button', class: 'dcp-kind', 'data-kind': k, onclick: () => (pickKind(k), sync()) },
        el('span', { class: 'dcp-sample ' + k }),
        name
      )
    ])
  )
  function pickKind(k) {
    kind = k
    if (k === 'box' || k === 'shadow') draft.sides = 'trbl'
  }
  const sides = el(
    'div',
    { class: 'checks-line' },
    ...SIDES.map(([s, name]) => {
      const box = chk(
        draft.sides.includes(s),
        on => {
          draft.sides = [...'trbl'].filter(x => (x === s ? on : draft.sides.includes(x))).join('')
          preview.draw()
        },
        name
      )
      box.dataset.side = s
      return box
    })
  )
  const dist = Object.fromEntries(
    SIDES.map(([s, name]) => {
      const field = num(draft.dist[s], v => set({ dist: { ...draft.dist, [s]: v ?? 0 } }), 1, 0, MAX_DIST)
      field.setAttribute('aria-label', 'מרחק ' + name)
      return [s, field]
    })
  )
  const heads = chk(draft.hf, hf => set({ hf }), 'המסגרת מקיפה גם את הכותרת העליונה והתחתונה')
  const sidesRow = el('div', { class: 'frm' }, ...row('צדדים', sides)),
    headsRow = el('div', {}, heads)
  // מה שתלוי בבחירות: צדדים רק במותאם, וצל וצדדים לא במסגרת מעוטרת
  function sync() {
    const ornate = isOrnament(draft.style)
    if (ornate && (kind === 'shadow' || kind === 'custom')) pickKind('box')
    for (const [k, b] of kinds) {
      b.setAttribute('aria-pressed', String(k === kind))
      b.disabled = ornate && (k === 'shadow' || k === 'custom')
    }
    sidesRow.hidden = kind !== 'custom'
    for (const box of sides.children) box.querySelector('input').checked = draft.sides.includes(box.dataset.side)
    headsRow.hidden = draft.from !== 'text'
    preview.draw()
  }
  dialog({
    title: 'גבולות עמוד',
    size: 'office-tools decor-dlg',
    body: withPreview(
      el(
        'div',
        {},
        el('div', { class: 'dcp-kinds-row', role: 'group', 'aria-label': 'סוג המסגרת' }, ...kinds.values()),
        el(
          'div',
          { class: 'frm' },
          ...row('סגנון', styles),
          ...row('עובי', widths),
          ...row(
            'צבע',
            colorField(draft.color, color => set({ color }), textColors)
          )
        ),
        sidesRow,
        el(
          'div',
          { class: 'frm' },
          ...row(
            'חל על',
            sel(
              [
                ['all', 'כל החיבור'],
                ['notFirst', 'הכול חוץ מהעמוד הראשון'],
                ['first', 'העמוד הראשון בלבד']
              ],
              draft.on,
              on => set({ on })
            )
          ),
          ...row(
            'המרחק נמדד',
            sel(
              [
                ['page', 'מקצה העמוד'],
                ['text', 'מהטקסט']
              ],
              draft.from,
              from => {
                draft.from = from
                draft.dist = { ...DISTANCES[from] }
                for (const [s, field] of Object.entries(dist)) field.value = draft.dist[s]
                sync()
              }
            )
          ),
          ...row(
            'מרחק (נק׳)',
            el('div', { class: 'dcp-dist' }, ...SIDES.map(([s, name]) => el('label', {}, name, dist[s])))
          )
        ),
        headsRow
      ),
      preview
    ),
    buttons: [
      {
        label: 'אישור',
        cls: 'pri',
        click: () => {
          const { border } = cleanDecor({ border: read() })
          if (!border && kind !== 'none') return stop('יש לבחור לפחות צד אחד.')
          return applyDecor('border', border)
        }
      },
      { label: 'ביטול' }
    ]
  })
  drawWidths()
  sync()
}
