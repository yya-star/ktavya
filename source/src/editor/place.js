// Remember a writing position separately from the book and its undo history.
import { TextSelection } from 'prosemirror-state'
import { app } from '../ctx.js'
import { debounce } from '../util.js'

const key = id => 'ktav-studio-place-' + id

export function rememberPlace() {
  if (!app.tab || !app.prefs.rememberPlace) return
  const head = app.view.state.selection.$head
  if (!head.parent.isTextblock || !head.parent.attrs.id) return
  try {
    localStorage.setItem(key(app.tab.docId), JSON.stringify({ id: head.parent.attrs.id, offset: head.parentOffset }))
  } catch { /* A local preference can be unavailable while file saving still works. */ }
}

export function restorePlace(tab) {
  if (!app.prefs.rememberPlace) return tab
  let place
  try { place = JSON.parse(localStorage.getItem(key(tab.docId))) } catch { return tab }
  if (!place || typeof place.id !== 'string' || !Number.isInteger(place.offset)) return tab
  let at = null
  tab.state.doc.descendants((node, pos) => {
    if (at !== null) return false
    if (node.isTextblock && node.attrs.id === place.id) {
      at = pos + 1 + Math.min(node.content.size, Math.max(0, place.offset))
      return false
    }
  })
  if (at !== null) {
    tab.state = tab.state.apply(tab.state.tr.setSelection(TextSelection.near(tab.state.doc.resolve(at))).setMeta('addToHistory', false))
    tab.hasPlace = true
  }
  return tab
}

export const schedulePlace = debounce(rememberPlace, 800)
