// מיון, כמו בחלון המיון של Word: פסקאות, פריטים של רשימה אחת, או שורות של טבלה לפי עמודה. מפתח ראשון ושני,
// לכל אחד סוג (טקסט, מספר, תאריך) וסדר; שורת הכותרת נשארת במקומה. פסקאות שיש בהן טאבים ממוינות גם לפי שדה.
import { TextSelection } from 'prosemirror-state'
import { tableHeaderCount } from '../doc/tableheaders.js'
import { docState } from '../ctx/doc.js'
import { box, hint, row, sel, stop } from '../ui/dialogs/actionForm.js'
import { el } from '../util.js'
import { wordCommandLimit } from './availability.js'
import { V, def } from './registry.js'
import { compareBy, sortable } from './sortkeys.js'
import { recording } from '../editor/track/dispatch.js'
import { finalBlocks } from '../editor/track/resolve.js'
import { canWrite, commit, stillSelected } from './transaction.js'

const SHOWN = 6
const text = node => node.textContent.trim()
// כשהמעקב פועל ממיינים את הנוסח הסופי: מה שכבר נמחק נשאר מחוק, ולא חוזר עם הסדר החדש
const standing = nodes => (recording() ? finalBlocks(nodes) : nodes)

/** מה ממיינים: הצמתים ברצף, המקום שלהם, והטקסט של כל עמודה
 * @typedef {{ title: string, what: string, nodes: any[], from: number, to: number, fields: (n: any) => string[],
 *   names: string[], fixed: number, table: boolean }} Target */
/** @returns {Target | string | null} */
function tableTarget(state) {
  const { $from, $to } = state.selection
  for (let d = $from.depth; d > 0; d--) {
    const table = $from.node(d)
    if (table.type.spec.tableRole !== 'table') continue
    if ($to.depth < d || $to.node(d) !== table) return null
    const rows = table.content.content
    if (
      rows.some(
        r =>
          r.childCount !== rows[0].childCount ||
          r.content.content.some(c => c.attrs.rowspan !== 1 || c.attrs.colspan !== 1)
      )
    )
      return 'המיון זמין בטבלה בלי תאים ממוזגים.'
    const limit = wordCommandLimit('table_row', docState)
    if (limit) return limit
    let first = 0,
      last = rows.length
    // כמה שורות מסומנות – רק הן; אחרת כל הטבלה
    const ends = [$from.index(d), $to.index(d)].sort((a, b) => a - b)
    if (ends[1] > ends[0]) [first, last] = [ends[0], ends[1] + 1]
    const heads = Math.max(0, tableHeaderCount(table) - first)
    const start = $from.start(d) + rows.slice(0, first).reduce((sum, r) => sum + r.nodeSize, 0),
      all = rows.slice(first, last),
      nodes = standing(all)
    if (!nodes.length) return 'השורות האלה כבר סומנו כמחוקות.'
    return {
      title: 'מיון טבלה',
      what: 'שורות שלמות',
      nodes,
      from: start,
      to: start + all.reduce((sum, r) => sum + r.nodeSize, 0),
      fields: r => r.content.content.map(text),
      names: rows[0].content.content.map((c, i) => (tableHeaderCount(table) && text(c)) || 'עמודה ' + (i + 1)),
      fixed: heads,
      table: true
    }
  }
  return null
}
/** @returns {Target | string} */
function blocksTarget(state) {
  const { selection } = state
  if (!(selection instanceof TextSelection) || selection.empty) return 'סמנו לפחות שתי פסקאות או שני פריטי רשימה.'
  const range = selection.$from.blockRange(selection.$to)
  if (!range) return 'סמנו לפחות שתי פסקאות או שני פריטי רשימה.'
  const nodes = standing(range.parent.content.content.slice(range.startIndex, range.endIndex))
  if (nodes.length < 2 || !nodes.every(n => ['paragraph', 'list_item'].includes(n.type.name)))
    return 'המיון זמין לרצף פסקאות רגילות או פריטים באותה רשימה.'
  const split = n => n.textContent.split('\t').map(t => t.trim()),
    columns = Math.min(...nodes.map(n => split(n).length))
  return {
    title: 'מיון פסקאות ורשימות',
    what: 'פריטים שלמים',
    nodes,
    from: range.start,
    to: range.end,
    fields: n => (columns > 1 ? split(n) : [text(n)]),
    names: columns > 1 ? Array.from({ length: columns }, (_, i) => 'שדה ' + (i + 1)) : ['כל הטקסט'],
    fixed: 0,
    table: false
  }
}

const TYPES = [
  ['text', 'טקסט ומספרים'],
  ['number', 'מספר בתחילת שורה'],
  ['date', 'תאריך']
]
const ORDERS = [
  ['asc', 'עולה · א עד ת'],
  ['desc', 'יורד · ת עד א']
]
const NONE = '-'

function sortBlocks() {
  const v = V()
  if (!canWrite(v)) return false
  const { state } = v,
    found = tableTarget(state) || blocksTarget(state)
  if (typeof found === 'string') return stop(found)
  const target = found
  const { nodes, names, fixed } = target,
    columns = names.map((name, i) => [String(i), name])

  const key = second => {
    const column = sel(second ? [[NONE, 'בלי'], ...columns] : columns, second ? NONE : '0', draw),
      type = sel(TYPES, 'text', draw),
      order = sel(ORDERS, 'asc', draw)
    for (const [field, name] of [
      [column, 'עמודה'],
      [type, 'סוג'],
      [order, 'סדר']
    ])
      field.setAttribute('aria-label', (second ? 'ואחר כך לפי – ' : 'מיון לפי – ') + name)
    return {
      row: el('div', { class: 'sort-key' }, columns.length > 1 || second ? column : '', type, order),
      read: () =>
        column.value === NONE ? null : { column: +column.value, type: type.value, desc: order.value === 'desc' }
    }
  }
  const keep = el('input', { type: 'checkbox', checked: fixed ? true : null, onchange: draw }),
    preview = el('ol', { class: 'action-preview' }),
    main = key(false),
    next = key(true)

  /** הצמתים בסדר החדש, או null כשיש ערך שלא מתאים לסוג */
  function sorted() {
    const still = keep.checked ? Math.max(1, fixed) : 0,
      keys = [main.read(), next.read()].filter(k => k !== null),
      list = nodes.slice(still).map(node => ({ node, fields: target.fields(node) }))
    const valid = keys.every(k => {
      const texts = list.map(x => x.fields[k.column])
      return sortable(texts, k.type) && (target.table || k.type === 'text' || texts.every(Boolean))
    })
    if (!valid) return null
    list.sort((a, b) => {
      for (const k of keys) {
        const order = compareBy(a.fields[k.column], b.fields[k.column], k)
        if (order) return order
      }
      return 0
    })
    return [...nodes.slice(0, still), ...list.map(x => x.node)]
  }
  function draw() {
    const list = sorted(),
      line = n => target.fields(n).filter(Boolean).join(' · ').slice(0, 80) || 'שורה ריקה'
    preview.replaceChildren(
      ...(list
        ? list.slice(0, SHOWN).map(n => el('li', {}, line(n)))
        : [el('li', {}, 'אחת השורות אינה מתחילה במספר או בתאריך')])
    )
  }
  draw()
  box(
    target.title,
    el(
      'div',
      { class: 'sort-form' },
      hint(`המיון חל על ${nodes.length} ${target.what}, כולל העיצוב והביאורים. מוצגים עד ${SHOWN}.`),
      el('div', { class: 'frm' }, ...row('מיון לפי', main.row), ...row('ואחר כך לפי', next.row)),
      el('label', {}, keep, ' שורת כותרת: השורה הראשונה נשארת במקומה'),
      preview
    ),
    'מיון',
    () => {
      const list = sorted()
      if (!list || !stillSelected(v, state)) return false
      const tr = state.tr.replaceWith(target.from, target.to, list)
      const $start = tr.doc.resolve(target.from),
        $end = tr.doc.resolve(target.from + list.reduce((sum, n) => sum + n.nodeSize, 0))
      tr.setSelection(target.table ? TextSelection.near($start, 1) : TextSelection.between($start, $end, 1))
      return commit(v, tr)
    }
  )
}
def('sort_blocks', 'מיון פסקאות ורשימות…', 'פסקה', sortBlocks, {
  icon: 'א↕',
  short: 'מיון',
  desc: 'מיון של פסקאות או פריטי רשימה מסומנים, ובטבלה – של השורות לפי עמודה'
})
