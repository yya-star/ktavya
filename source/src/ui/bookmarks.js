// @ts-check
// חלון הסימניות, כמו ב־Word: הוספה במקום הסמן, מעבר, שינוי שם, הסרה ומיון לפי שם או לפי מקום. שם יכול להופיע פעם אחת.
// סימנייה מצביעה על מזהה של פסקה או ביאור, ולכן הזזה ועריכה לא נוגעות בה.
import { TextSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { userPrefs } from '../ctx/prefs.js'
import { services } from '../ctx/services.js'
import { editorHooks } from '../ctx/editor.js'
import { plainText } from '../doc/plaintext.js'
import { userBookmark } from '../doc/targets.js'
import { el, newId } from '../util.js'
import { openNoteById } from '../editor/notes.js'
import { dialog } from './dom.js'

/** @typedef {{ id: string, target: string, name: string }} Bookmark */
let order = 'place' // נשמר בין פתיחות של החלון

/** כך השם נכתב ב־Word: שני שמות ששונים רק בסימנים או באותיות גדולות הם אותו שם @param {string} name */
const keyOf = name => userBookmark(name).toLowerCase()

/** הפסקאות והביאורים שאפשר לסמן */
function places() {
  /** @type {Map<string, { node: any, pos: number }>} */
  const out = new Map()
  docState.view.state.doc.descendants((node, pos) => {
    if (node.attrs.id && (node.isTextblock || node.type.name === 'note')) out.set(node.attrs.id, { node, pos })
  })
  return out
}

function go(target, { node, pos }) {
  if (['pages', 'notes'].includes(userPrefs.prefs.view)) services.ui.setView('write')
  if (node.type.name === 'note') return openNoteById(target)
  const v = docState.view
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pos + 1)).scrollIntoView())
  v.focus()
}

export function bookmarks() {
  const { settings } = docState.tab.meta,
    where = places(),
    cursor = docState.activeInner?.node || docState.view.state.selection.$from.parent,
    canAdd = where.has(cursor.attrs.id)
  let renaming = '' // המזהה של הסימנייה ששמה נערך
  /** @returns {Bookmark[]} */
  const items = () => (Array.isArray(settings.bookmarks) ? settings.bookmarks : [])
  const note = el('p', { class: 'hint bookmark-note', role: 'status' })
  const list = el('div', { class: 'bookmark-list' })

  function save(next) {
    settings.bookmarks = next
    note.textContent = ''
    renaming = ''
    editorHooks.metaChanged()
    draw()
  }
  /** שם שאפשר לתת, או '' עם הסבר @param {HTMLInputElement} input @param {string} [own] הסימנייה ששמה משתנה */
  function nameFrom(input, own) {
    const name = input.value.trim(),
      taken = items().find(b => b.id !== own && keyOf(b.name) === keyOf(name))
    if (name && !taken) return name
    note.textContent = name ? `כבר יש סימנייה בשם ״${taken?.name}״. בחרו שם אחר.` : 'יש לכתוב שם לסימנייה.'
    input.focus()
    input.select()
    return ''
  }
  const action = (label, onclick, props = {}) =>
    el('button', { type: 'button', class: 'btn', onclick, ...props }, label)
  /** @param {HTMLInputElement} input @param {() => void} enter */
  const onEnter = (input, enter) =>
    input.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return
      e.preventDefault()
      enter()
    })

  /** @param {Bookmark} item */
  function nameRow(item) {
    const input = el('input', { type: 'text', maxlength: 100, 'aria-label': 'השם החדש', value: item.name }),
      done = () => {
        const name = nameFrom(input, item.id)
        if (name) save(items().map(b => (b.id === item.id ? { ...b, name } : b)))
      },
      cancel = () => {
        renaming = note.textContent = ''
        draw()
      }
    onEnter(input, done)
    setTimeout(() => input.select(), 0)
    return el('div', { class: 'bookmark-row' }, input, action('שמירת השם', done), action('ביטול', cancel))
  }
  /** @param {Bookmark} item */
  function row(item) {
    const place = where.get(item.target)
    return el(
      'div',
      { class: 'bookmark-row', 'data-id': item.id },
      action(
        item.name,
        () => {
          modal.close()
          if (place) go(item.target, place)
        },
        { disabled: !place, title: 'מעבר לסימנייה' }
      ),
      el('span', {}, place ? plainText(place.node).slice(0, 52) : 'היעד הוסר מהחיבור'),
      action('שינוי שם', () => {
        renaming = item.id
        note.textContent = ''
        draw()
      }),
      action('הסרה', () => save(items().filter(b => b.id !== item.id)))
    )
  }
  const at = b => where.get(b.target)?.pos ?? Infinity
  function draw() {
    const sorted = [...items()].sort((a, b) =>
      order === 'name' ? a.name.localeCompare(b.name, 'he', { numeric: true }) : at(a) - at(b) || 0
    )
    list.replaceChildren(...sorted.map(b => (b.id === renaming ? nameRow(b) : row(b))))
    if (!sorted.length) list.textContent = 'אין סימניות בחיבור הזה.'
    sorting.hidden = sorted.length < 2
  }

  const first = plainText(cursor).slice(0, 42) || 'מקום בחיבור',
    name = el('input', { type: 'text', maxlength: 100, 'aria-label': 'שם סימנייה', value: first })
  const add = () => {
    const text = canAdd && nameFrom(name)
    if (text) save([...items(), { id: newId('bm'), target: cursor.attrs.id, name: text }])
  }
  onEnter(name, add)
  const sorting = el(
    'div',
    { class: 'bookmark-sort', role: 'radiogroup', 'aria-label': 'מיון הסימניות' },
    'מיון לפי:',
    ...[
      ['place', 'מקום בחיבור'],
      ['name', 'שם']
    ].map(([key, label]) =>
      el(
        'label',
        {},
        el('input', {
          type: 'radio',
          name: 'bookmark-order',
          value: key,
          checked: order === key || null,
          onchange: () => {
            order = key
            draw()
          }
        }),
        label
      )
    )
  )
  const modal = dialog({
    title: 'סימניות בחיבור',
    size: 'bookmark-dialog',
    body: el(
      'div',
      {},
      el(
        'div',
        { class: 'bookmark-row' },
        name,
        el('button', { class: 'btn', disabled: !canAdd, onclick: add }, 'סימון המקום הנוכחי')
      ),
      note,
      sorting,
      list
    ),
    buttons: [{ label: 'סגירה' }]
  })
  draw()
}
