// Office displays distances in cm, Word stores twips and Ktavya paragraphs
// keep indents in em. Convert for each block, including mixed-size selections.
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { eachTextblock, effective } from './format.js'
import { def } from './registry.js'
import { noFill, selectedCells } from './tablelook.js'
import { canWrite } from './transaction.js'

const lengths = new Set(['indent', 'indentEnd'])
export const measures = {
  indent: { label: 'כניסה לפני הטקסט', step: 0.1, min: -10, max: 55 },
  indentEnd: { label: 'כניסה אחרי הטקסט', step: 0.1, min: -10, max: 55 },
  spaceBefore: { label: 'מרווח לפני הפסקה', step: 1, min: 0, max: 1584 },
  spaceAfter: { label: 'מרווח אחרי הפסקה', step: 1, min: 0, max: 1584 }
}
const allowed = () => docState.view && !docState.activeInner && canWrite(docState.view)
const pointsPerCm = 72 / 2.54
/** גודל האותיות של הפסקה בנקודות: יחידת ההזחות (em) שלה */
export function points(n) {
  const meta = docState.meta
  const style =
    n.type.name === 'heading'
      ? meta.styles.heading[n.attrs.level]
      : meta.styles.para[n.attrs.style || meta.settings.defaultStyle || 'body']
  return Number(n.attrs.size || style?.size || (meta.word ? 11 : meta.styles.para.body?.size)) || 12
}
export const cmToEm = (cm, n) => (cm * pointsPerCm) / points(n)
export const emToCm = (em, n) => Math.round(((em * points(n)) / pointsPerCm) * 100) / 100
function value(n, k) {
  const raw =
    n.attrs[k] ??
    effective(n, k) ??
    (n.type.name === 'heading' ? docState.meta.styles.heading[n.attrs.level]?.[k] : null) ??
    0
  return lengths.has(k) ? emToCm(raw, n) : Math.round(raw * 100) / 100
}
export function measureValues() {
  const result = {}
  if (!allowed()) return result
  eachTextblock(docState.view.state, n => {
    if (!('indent' in n.attrs)) return
    for (const key of Object.keys(measures)) {
      const v = value(n, key)
      if (!(key in result)) result[key] = v
      else if (result[key] !== v) result[key] = null
    }
  })
  return result
}
export function changeMeasures(changes, focus = false) {
  if (!allowed()) return false
  const view = docState.view,
    state = view.state,
    tr = state.tr
  for (const [key, v] of Object.entries(changes)) {
    const spec = measures[key]
    if (!spec || (v !== null && (!Number.isFinite(v) || v < spec.min || v > spec.max))) return false
  }
  eachTextblock(state, (n, pos) => {
    if (!('indent' in n.attrs)) return
    const attrs = { ...n.attrs }
    for (const [key, val] of Object.entries(changes)) {
      attrs[key] = val !== null && lengths.has(key) ? cmToEm(val, n) : val
    }
    if (Object.keys(changes).some(k => !Object.is(attrs[k], n.attrs[k]))) tr.setNodeMarkup(pos, null, attrs)
  })
  if (tr.docChanged) view.dispatch(tr)
  if (focus) view.focus()
  return tr.docChanged
}
function cellsAt(state) {
  const { $from, $to } = state.selection
  for (let d = $from.depth; d > 0; d--)
    if ($from.node(d).type.spec.tableRole === 'table') return $to.pos <= $from.end(d) ? selectedCells(state) : []
  return []
}
export function shadeParagraph(fill) {
  if (!allowed() || (fill !== null && !/^#[a-f\d]{6}$/i.test(fill))) return false
  const view = docState.view,
    state = view.state,
    tr = state.tr,
    cells = cellsAt(state)
  // בטבלה הצבע הוא של התאים, כמו ב־Word
  for (const { node, pos } of cells) {
    const background = fill || noFill(state.doc.resolve(pos).node(-1))
    if (node.attrs.background !== background) tr.setNodeMarkup(pos, null, { ...node.attrs, background })
  }
  if (!cells.length)
    eachTextblock(state, (n, pos) => {
      if ('shade' in n.attrs && n.attrs.shade !== fill) tr.setNodeMarkup(pos, null, { ...n.attrs, shade: fill })
    })
  if (tr.docChanged) view.dispatch(tr)
  view.focus()
  return true
}
let lastFill = '#dceaf7'
export function chooseShading(value) {
  if (value) lastFill = value
  return shadeParagraph(value)
}
export const shadingColor = () => lastFill
def('para_shade', 'הצללת פסקה', 'פסקה', () => shadeParagraph(lastFill), { icon: '◩' })
def('para_shade_clear', 'הסרת הצללת פסקה', 'פסקה', () => shadeParagraph(null), { icon: '□' })
def(
  'para_measure_reset',
  'איפוס כניסות ומרווחים לפי הסגנון',
  'פסקה',
  () => {
    if (!allowed()) {
      services.toast('יש להציב את הסמן בפסקה.')
      return false
    }
    return changeMeasures({ indent: null, indentEnd: null, spaceBefore: null, spaceAfter: null }, true)
  },
  { icon: '↺' }
)
def(
  'tabs_dialog',
  'טאבים…',
  'פסקה',
  () => {
    if (!allowed()) return false
    import('../ui/dialogs/tabstops.js').then(m => m.tabsDialog())
    return true
  },
  {
    icon: '<svg class="ki" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><path stroke-width="1.6" d="M13 3v7H8"/><path stroke-width="1.2" d="M3 3v7"/><path stroke-width="1" d="M1 13.5h14"/></svg>',
    desc: 'תחנות טאב: מיקום, יישור ומוליך, והמרחק בין תחנות ברירת המחדל'
  }
)
