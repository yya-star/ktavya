import { TextSelection } from 'prosemirror-state'
import { el } from '../util.js'
import { row, sel, stop, hint, box } from '../ui/dialogs/actionForm.js'
import { V, def } from './registry.js'
import { canWrite, stillSelected, commit } from './transaction.js'

function sortBlocks() {
  const v = V()
  if (!canWrite(v)) return false
  const state = v.state,
    { selection: s } = state
  if (!(s instanceof TextSelection) || s.empty) return stop('סמנו לפחות שתי פסקאות או שני פריטי רשימה.')
  const range = s.$from.blockRange(s.$to)
  if (!range) return false
  const nodes = []
  range.parent.forEach((n, offset, i) => {
    if (i >= range.startIndex && i < range.endIndex) nodes.push(n)
  })
  if (nodes.length < 2 || !nodes.every(n => ['paragraph', 'list_item'].includes(n.type.name)))
    return stop('המיון זמין לרצף פסקאות רגילות או פריטים באותה רשימה.')
  const order = sel(
    [
      ['asc', 'עולה · א עד ת'],
      ['desc', 'יורד · ת עד א']
    ],
    'asc',
    draw
  )
  const mode = sel(
    [
      ['text', 'טקסט ומספרים'],
      ['number', 'מספר בתחילת שורה']
    ],
    'text',
    draw
  )
  const keep = el('input', { type: 'checkbox', onchange: draw })
  const preview = el('ol', { class: 'action-preview' })
  const collator = new Intl.Collator('he', { numeric: true, sensitivity: 'base' })
  const label = n => n.textContent.trim()
  const number = n => Number(label(n).match(/^[+-]?(?:\d+\.?\d*|\.\d+)/)?.[0] ?? NaN)
  function sorted() {
    const fixed = keep.checked ? 1 : 0,
      data = nodes.slice(fixed),
      sign = order.value === 'asc' ? 1 : -1
    if (mode.value === 'number' && data.some(n => !Number.isFinite(number(n)))) return null
    return nodes
      .slice(0, fixed)
      .concat(
        data.sort(
          (a, b) => sign * (mode.value === 'number' ? number(a) - number(b) : collator.compare(label(a), label(b)))
        )
      )
  }
  function draw() {
    const a = sorted()
    preview.replaceChildren(
      ...(a
        ? a.slice(0, 6).map(n => el('li', {}, label(n).slice(0, 80) || 'שורה ריקה'))
        : [el('li', {}, 'אחת השורות אינה מתחילה במספר')])
    )
  }
  draw()
  box(
    'מיון פסקאות ורשימות',
    el(
      'div',
      {},
      hint('המיון חל על ' + nodes.length + ' פריטים שלמים, כולל העיצוב והביאורים שלהם. מוצגים עד שישה פריטים.'),
      el('div', { class: 'frm' }, ...row('מיון לפי', mode), ...row('סדר', order)),
      el('label', {}, keep, ' השארת השורה הראשונה במקומה'),
      preview
    ),
    'מיון',
    () => {
      const a = sorted()
      if (!a || !stillSelected(v, state)) return false
      const tr = state.tr.replaceWith(range.start, range.end, a)
      tr.setSelection(TextSelection.between(tr.doc.resolve(range.start), tr.doc.resolve(range.end), 1))
      return commit(v, tr)
    }
  )
}
function changeCase(mode) {
  const v = V()
  if (!canWrite(v)) return false
  const { state } = v,
    { from, to } = state.selection,
    tr = state.tr
  if (from === to || !(state.selection instanceof TextSelection)) return stop('סמנו טקסט באנגלית.')
  const updates = []
  state.doc.nodesBetween(from, to, (node, p) => {
    if (node.isAtom && !node.isText) return false
    if (!node.isText) return
    const a = Math.max(from, p),
      b = Math.min(to, p + node.nodeSize)
    const old = node.text.slice(a - p, b - p)
    const text = old.replace(/[a-zA-Z]/g, c =>
      mode === 'upper' || (mode === 'swap' && c === c.toLowerCase()) ? c.toUpperCase() : c.toLowerCase()
    )
    if (old !== text) updates.push([a, b, state.schema.text(text, node.marks)])
  })
  if (!updates.length) return stop('אין אותיות באנגלית שדורשות שינוי בבחירה.')
  for (const args of updates.reverse()) tr.replaceWith(...args)
  tr.setSelection(TextSelection.create(tr.doc, from, to))
  return commit(v, tr)
}
def('sort_blocks', 'מיון פסקאות ורשימות…', 'פסקה', sortBlocks, { icon: 'א↕', short: 'מיון' })
for (const [mode, label] of [
  ['upper', 'אותיות גדולות'],
  ['lower', 'אותיות קטנות'],
  ['swap', 'היפוך רישיות']
])
  def('case_' + mode, label + ' באנגלית', 'גופן', () => changeCase(mode), { icon: 'Aa' })
