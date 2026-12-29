// Office displays distances in cm, Word stores twips and Ktavya paragraphs
// keep indents in em. Convert for each block, including mixed-size selections.
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { eachTextblock, effective } from './format.js'
import { def } from './registry.js'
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
function points(n) {
  const meta = docState.meta
  const style =
    n.type.name === 'heading'
      ? meta.styles.heading[n.attrs.level]
      : meta.styles.para[n.attrs.style || meta.settings.defaultStyle || 'body']
  return Number(n.attrs.size || style?.size || (meta.word ? 11 : meta.styles.para.body?.size)) || 12
}
function value(n, k) {
  const raw =
    n.attrs[k] ??
    effective(n, k) ??
    (n.type.name === 'heading' ? docState.meta.styles.heading[n.attrs.level]?.[k] : null) ??
    0
  return Math.round((lengths.has(k) ? (raw * points(n)) / pointsPerCm : raw) * 100) / 100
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
      attrs[key] = val !== null && lengths.has(key) ? (val * pointsPerCm) / points(n) : val
    }
    if (Object.keys(changes).some(k => !Object.is(attrs[k], n.attrs[k]))) tr.setNodeMarkup(pos, null, attrs)
  })
  if (tr.docChanged) view.dispatch(tr)
  if (focus) view.focus()
  return tr.docChanged
}
export function shadeParagraph(fill) {
  if (!allowed() || (fill !== null && !/^#[a-f\d]{6}$/i.test(fill))) return false
  const view = docState.view,
    state = view.state,
    tr = state.tr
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

// גבול לפסקה (מאפיין המסגרת border – doc/paraframe.js), כמו כפתור הגבולות של Word
export function borderParagraph(kind) {
  if (!allowed()) return false
  const view = docState.view,
    tr = view.state.tr
  eachTextblock(view.state, (n, pos) => {
    if ('border' in n.attrs && n.attrs.border !== kind) tr.setNodeMarkup(pos, null, { ...n.attrs, border: kind })
  })
  if (tr.docChanged) view.dispatch(tr)
  view.focus()
  return true
}
function borderNow() {
  let kind
  if (allowed()) eachTextblock(docState.view.state, n => (kind ??= n.attrs.border ?? null))
  return kind
}
for (const [kind, name, icon] of [
  ['box', 'מסגרת לפסקה', '▭'],
  ['bottom', 'קו מתחת לפסקה', '▁'],
  ['top', 'קו מעל הפסקה', '▔'],
  ['topbottom', 'קו מעל ומתחת לפסקה', '☰']
])
  def('para_border_' + kind, name, 'פסקה', () => borderParagraph(kind), { icon, active: () => borderNow() === kind })
def('para_border_none', 'בלי גבול לפסקה', 'פסקה', () => borderParagraph(null), { icon: '□' })
