// @ts-check
// חלון "גבולות והצללה" לטבלה: בוחרים קו, ולוחצים על הצדדים בתמונה או על הכפתורים שמתחתיה, כמו ב־Word.
// רק צדדים שהמשתמש שינה מוחלים; צד שיש בו קווים שונים מוצג בקו מקווקו בהיר
import { linesIn } from '../../doc/tableface.js'
import { readLine } from '../../doc/tableedges.js'
import { penLine } from '../../commands/tableborders.js'
import { el } from '../../util.js'
import { EDGE_ICONS } from '../shell/ribbon/edgeicons.js'
import { penControls } from '../shell/ribbon/tabledesign.js'
import { dialog } from '../dom.js'
import { hint, row, sel } from './actionForm.js'
import { innerTabs } from './innertabs.js'

const A = 12,
  Z = 128,
  M = 70 // קצות התמונה ואמצעה
const LINES = {
  top: `M${A} ${A}H${Z}`,
  bottom: `M${A} ${Z}H${Z}`,
  right: `M${Z} ${A}V${Z}`,
  left: `M${A} ${A}V${Z}`,
  h: `M${A} ${M}H${Z}`,
  v: `M${M} ${A}V${Z}`,
  down: `M${A} ${A}L${Z} ${Z}`,
  up: `M${A} ${Z}L${Z} ${A}`
}
const NAMES = {
  top: 'עליון',
  bottom: 'תחתון',
  right: 'ימני',
  left: 'שמאלי',
  h: 'אופקי פנימי',
  v: 'אנכי פנימי',
  down: 'אלכסון יורד',
  up: 'אלכסון עולה'
}
const ICONS = { ...EDGE_ICONS, h: EDGE_ICONS.insideh, v: EDGE_ICONS.insidev }
const FRAME = ['top', 'bottom', 'right', 'left']
const PRESETS = [
  ['none', 'ללא', []],
  ['outside', 'מסגרת', FRAME],
  ['all', 'הכול', [...FRAME, 'h', 'v']]
]
const DASH = { dashed: '7 5', dotted: '2 4' }

function picture(lines, fill) {
  const drawn = Object.entries(LINES).map(([side, d]) => {
    const line = readLine(lines[side])
    if (lines[side] === null) return `<path d="${d}" stroke="#9aa7b4" stroke-width="1.5" stroke-dasharray="3 3"/>`
    if (!line) return ''
    const width = Math.max(1.2, line.width * 1.6),
      style = `stroke="${line.color}"`
    if (line.style === 'double')
      return `<path d="${d}" ${style} stroke-width="${width * 3}"/><path d="${d}" stroke="#fff" stroke-width="${width}"/>`
    return `<path d="${d}" ${style} stroke-width="${width}" stroke-dasharray="${DASH[line.style] || ''}"/>`
  })
  const targets = Object.entries(LINES)
    .filter(([side]) => side in lines && !['down', 'up'].includes(side))
    .map(([side, d]) => `<path class="tb-hit" data-side="${side}" d="${d}"/>`)
  return `<svg viewBox="0 0 140 140" fill="none"><rect x="${A}" y="${A}" width="${Z - A}" height="${Z - A}" fill="${fill || '#fff'}" stroke="#d3dae2" stroke-dasharray="1 3"/>${drawn.join('')}${targets.join('')}</svg>`
}

/** @param {any} ctx הטבלה והתאים שנבחרו (commands/tablecontext.js)
 * @param {(choice: Record<string, string>, fill: string | null | undefined, whole: boolean) => boolean} apply */
export function tableBordersDialog({ node, grid, rect }, apply) {
  // התמונה לפי ימין ושמאל, והטבלה לפי התחלה וסוף
  const logical = node.attrs.dir === 'ltr' ? { right: 'end', left: 'start' } : { right: 'start', left: 'end' }
  const keyOf = side => logical[side] || side
  let whole = false,
    /** @type {string | null | undefined} */ fill,
    /** @type {Record<string, string | null>} */ shown = {},
    /** @type {Record<string, string>} */ choice = {}
  const preview = el('div', { class: 'tb-preview' })
  const draw = () => {
    const now = { ...shown, ...choice }
    const lines = Object.fromEntries(
      Object.keys(LINES).flatMap(side => (keyOf(side) in now ? [[side, now[keyOf(side)]]] : []))
    )
    preview.innerHTML = picture(lines, fill)
    for (const button of buttons) {
      const side = button.dataset.side || ''
      button.disabled = !(side in lines)
      button.setAttribute('aria-pressed', String(!!readLine(lines[side])))
    }
  }
  const read = () => {
    const all = { top: 0, left: 0, bottom: grid.height, right: grid.width }
    shown = linesIn(node, grid, whole ? all : rect)
    choice = {}
  }
  const toggle = side => {
    const key = keyOf(side),
      line = penLine()
    choice[key] = { ...shown, ...choice }[key] === line ? 'none' : line
    draw()
  }
  const buttons = Object.keys(LINES).map(side =>
    el('button', {
      type: 'button',
      class: 'btn tb-side',
      'data-side': side,
      title: 'גבול ' + NAMES[side],
      'aria-label': 'גבול ' + NAMES[side],
      html: ICONS[side],
      onclick: () => toggle(side)
    })
  )
  preview.addEventListener('click', e => {
    const hit = e.target instanceof Element && e.target.closest('.tb-hit')
    if (hit) toggle(hit.getAttribute('data-side'))
  })
  const presets = PRESETS.map(([id, name, sides]) =>
    el(
      'button',
      {
        type: 'button',
        class: 'btn tb-preset',
        onclick: () => {
          for (const key of Object.keys(shown)) choice[key] = 'none'
          for (const side of sides) if (keyOf(side) in shown) choice[keyOf(side)] = penLine()
          draw()
        }
      },
      el('span', { class: 'ic-s', html: EDGE_ICONS[id] }),
      name
    )
  )
  const color = el('input', { type: 'color', 'aria-label': 'צבע הרקע', value: '#dceaf7' })
  const current = grid.within(rect)[0]?.node.attrs.background
  if (/^#[0-9a-f]{6}$/i.test(current)) color.value = current
  const setFill = value => {
    fill = value
    draw()
  }
  color.addEventListener('input', () => setFill(color.value))
  const scope = row(
    'להחיל על',
    sel(
      [
        ['cells', 'התאים שנבחרו'],
        ['table', 'כל הטבלה']
      ],
      'cells',
      value => {
        whole = value === 'table'
        read()
        draw()
      }
    )
  )
  read()
  draw()
  const lines = [...row('הקו', penControls()), ...row('הגדרה', el('div', { class: 'tb-presets' }, ...presets))]
  const shade = [
    ...row('צבע הרקע', color),
    ...row('', el('button', { type: 'button', class: 'btn', onclick: () => setFill(null) }, 'ללא רקע'))
  ]
  const fields = el(
    'div',
    {},
    innerTabs(
      [
        ['גבולות', lines],
        ['הצללה', shade]
      ],
      'table-borders'
    ),
    el('div', { class: 'frm' }, ...scope),
    hint('בוחרים סוג קו, עובי וצבע, ואז לוחצים על הצדדים בתמונה או על הכפתורים.')
  )
  dialog({
    title: 'גבולות והצללה',
    size: 'office-tools tb-window',
    body: el(
      'div',
      { class: 'tb-dialog' },
      el('div', { class: 'tb-side-view' }, preview, el('div', { class: 'tb-sides' }, ...buttons)),
      fields
    ),
    buttons: [{ label: 'אישור', cls: 'pri', click: () => apply(choice, fill, whole) }, { label: 'ביטול' }]
  })
}
