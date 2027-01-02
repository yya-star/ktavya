// @ts-check
// חלונית "אובייקטים", כמו חלונית הבחירה של Word: התמונות, הצורות והטבלאות שבחיבור לפי הסדר. לחיצה עוברת לאובייקט ובוחרת אותו
import { NodeSelection, TextSelection } from 'prosemirror-state'
import { KIND_NAMES } from '../../objects/model.js'
import { runCommand } from '../../commands.js'
import { closeNote } from '../../editor/notes.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { isPicture } from '../../doc/inlinepicture.js'
import { el } from '../../util.js'

/** @typedef {{ pos: number, kind: string, name: string, more: string, src?: string }} Item */
const FILTERS = [
  ['', 'הכול'],
  ['image', 'תמונות'],
  ['shape', 'צורות ותרשימים'],
  ['table', 'טבלאות']
]
const NAMES = { ...KIND_NAMES, shape: 'צורה' }
let filter = ''

/** @param {import('prosemirror-model').Node} node @param {number} pos @returns {Item | null} */
function itemOf(node, pos) {
  if (node.type.name === 'table') {
    const text = node.textBetween(0, Math.min(200, node.content.size), ' ').replace(/\s+/g, ' ').trim()
    return {
      pos,
      kind: 'table',
      name: 'טבלה',
      more: [`${node.childCount} × ${node.firstChild?.childCount || 0}`, text.slice(0, 50)].filter(Boolean).join(' · ')
    }
  }
  if (node.type.name === 'word_object') return wordItem(node, pos)
  if (!isPicture(node)) return null
  const { shape, caption, alt, src } = node.attrs
  return {
    pos,
    kind: shape ? 'shape' : 'image',
    name: shape ? NAMES[shape.kind] || 'צורה' : 'תמונה',
    more: String(caption || alt || shape?.text || shape?.title || '').slice(0, 60),
    src
  }
}
/** תמונה, תיבת טקסט או שורת טבלה שנשמרו ממסמך Word כמו שהן @param {any} node @param {number} pos @returns {Item} */
function wordItem({ attrs: { grid, src, lost, math, ruby, label } }, pos) {
  const [kind, name] = math
    ? ['shape', ruby ? 'מדריך פונטי' : 'נוסחה']
    : grid
      ? ['table', 'טבלה']
      : src || lost
        ? ['image', 'תמונה']
        : ['shape', 'צורה']
  return { pos, kind, name, more: String(label || '').slice(0, 60), src }
}
/** האובייקטים שבגוף החיבור, לפי הסדר @param {import('prosemirror-model').Node} doc */
function objectsOf(doc) {
  /** @type {Item[]} */
  const out = []
  let table = null // טבלה מ־Word שמורה בשורות, והיא מופיעה ברשימה פעם אחת
  doc.descendants((node, pos) => {
    if (node.type.name === 'note') return false
    const part = node.attrs.grid?.table ?? null,
      item = part && part === table ? null : itemOf(node, pos)
    if (item) {
      out.push(item)
      table = part
    }
    return true
  })
  return out
}

/** @param {Item} item */
function go(item) {
  const { view } = docState,
    node = view.state.doc.nodeAt(item.pos)
  if (!node || !itemOf(node, item.pos)) return
  if (docState.activeInner) closeNote(docState.activeInner)
  const { doc, tr } = view.state
  const table = node.type.name === 'table'
  view.dispatch(
    tr.setSelection(table ? TextSelection.near(doc.resolve(item.pos + 1)) : NodeSelection.create(doc, item.pos))
  )
  view.focus()
  if (table) runCommand('table_select_all')
  services.pageWrite?.near.reveal(item.pos)
  const dom = view.nodeDOM(item.pos)
  if (dom instanceof HTMLElement) dom.scrollIntoView({ block: 'center' })
}

/** tools = שורת הכלים של החלונית, body = גוף הרשימה @param {HTMLElement} tools @param {HTMLElement} body */
export function renderObjectList(tools, body) {
  const all = objectsOf(docState.view.state.doc)
  const kinds = el('select', {
    'aria-label': 'סוג האובייקט',
    onchange: () => {
      filter = kinds.value
      draw()
    }
  })
  for (const [id, name] of FILTERS)
    kinds.append(el('option', { value: id }, `${name} (${all.filter(x => !id || x.kind === id).length})`))
  kinds.value = filter
  tools.style.display = ''
  tools.append(kinds)
  const list = el('div', { class: 'obj-list' })
  body.append(list)
  const draw = () => {
    const shown = all.filter(x => !filter || x.kind === filter)
    list.replaceChildren(
      ...shown.map(item =>
        el(
          'button',
          {
            type: 'button',
            class: 'obj-row',
            'data-kind': item.kind,
            title: 'מעבר ל' + item.name,
            onmousedown: e => e.preventDefault(),
            onclick: () => go(item)
          },
          item.src
            ? el('img', { src: item.src, alt: '' })
            : el('span', { class: 'obj-table', 'aria-hidden': 'true' }, '▦'),
          el('span', {}, el('b', {}, item.name), item.more ? el('small', { dir: 'auto' }, item.more) : null)
        )
      )
    )
    if (!shown.length)
      list.append(el('div', { class: 'ol-empty' }, 'כאן יופיעו התמונות, הצורות והטבלאות שבחיבור. לחיצה עוברת אליהן.'))
  }
  draw()
}
