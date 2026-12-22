import { TextSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { userPrefs } from '../ctx/prefs.js'
import { services } from '../ctx/services.js'
import { editorHooks } from '../ctx/editor.js'
import { el, newId } from '../util.js'
import { openNoteById } from '../editor/notes.js'
import { dialog } from './dom.js'

// Bookmarks point at stable blocks or notes, so paragraph reordering needs no remapping.
export function bookmarks() {
  const tab = docState.tab
  const locations = new Map()
  docState.view.state.doc.descendants((node, pos) => {
    if (node.attrs.id && (node.isTextblock || node.type.name === 'note')) locations.set(node.attrs.id, { node, pos })
  })
  const cursor = docState.activeInner?.node || docState.view.state.selection.$from.parent
  const name = el('input', {
    type: 'text',
    maxlength: 100,
    'aria-label': 'שם סימנייה',
    value: cursor.textContent.slice(0, 42) || 'מקום בחיבור'
  })
  const list = el('div', { class: 'bookmark-list' })
  const settings = tab.meta.settings
  const items = () => (Array.isArray(settings.bookmarks) ? settings.bookmarks : [])
  function save(next) {
    settings.bookmarks = next
    editorHooks.metaChanged()
    draw()
  }
  function draw() {
    list.replaceChildren()
    for (const item of items()) {
      const location = locations.get(item.target)
      const go = el(
        'button',
        {
          class: 'btn',
          disabled: !location,
          onclick: () => {
            modal.close()
            if (userPrefs.prefs.view === 'pages' || userPrefs.prefs.view === 'notes') services.ui.setView('write')
            if (location.node.type.name === 'note') openNoteById(item.target)
            else {
              const v = docState.view
              v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, location.pos + 1)).scrollIntoView())
              v.focus()
            }
          }
        },
        item.name
      )
      list.append(
        el(
          'div',
          { class: 'bookmark-row' },
          go,
          el('span', {}, location ? location.node.textContent.slice(0, 52) : 'היעד הוסר מהחיבור'),
          el('button', { class: 'btn', onclick: () => save(items().filter(b => b.id !== item.id)) }, 'הסרה')
        )
      )
    }
    if (!items().length) list.textContent = 'אין סימניות בחיבור הזה.'
  }
  const add = () => {
    if (name.value.trim() && locations.has(cursor.attrs.id))
      save([...items(), { id: newId('bm'), target: cursor.attrs.id, name: name.value.trim() }])
  }
  name.onkeydown = e => {
    if (e.key === 'Enter') {
      e.preventDefault()
      add()
    }
  }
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
        el('button', { class: 'btn', disabled: !locations.has(cursor.attrs.id), onclick: add }, 'סימון המקום הנוכחי')
      ),
      list
    ),
    buttons: [{ label: 'סגירה' }]
  })
  draw()
}
