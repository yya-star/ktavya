// @ts-check
// פתיחה וסגירה של ביאורים בתצוגה "בזרימה" (docs/WRITEVIEW-PLAN.md, שלב 4). סגור = הציון בלבד; פתוח = התוכן בתוך הטקסט.
// המצב נשמר לכל חיבור מקומית עם שאר התצוגה (ui/shell/docview-state.js), לא בקובץ. חיבור שנפתח בפעם הראשונה – הכול פתוח.
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { editorHooks } from '../../ctx/editor.js'
import { closedNotes, saveDocView } from '../../ui/shell/docview-state.js'
import { menu } from '../../ui/dom.js'

const isNote = n => n && n.type.name === 'note'
const isClosed = id => closedNotes().has(id)

function redraw() {
  saveDocView()
  editorHooks.refreshNodeViews?.()
  docState.view?.dispatch(docState.view.state.tr.setMeta('addToHistory', false))
}

/** כל הביאורים (גם ביאור בתוך ביאור) בטווח, או בכל החיבור */
function notesIn(from = 0, to = null, sys = null) {
  const doc = docState.view.state.doc,
    out = []
  doc.nodesBetween(from, to ?? doc.content.size, n => {
    if (isNote(n) && (!sys || n.attrs.sys === sys)) out.push(n.attrs.id)
    return true
  })
  return out
}
function setClosed(ids, closed) {
  const set = closedNotes()
  for (const id of ids)
    if (closed) set.add(id)
    else set.delete(id)
  redraw()
  return ids.length
}

/** הביאור שליד הסמן (נבחר, אחריו או לפניו) */
function noteNearCursor() {
  const sel = docState.view.state.selection
  if (isNote(sel.node)) return sel.node.attrs.id
  const $p = sel.$from
  if (isNote($p.nodeAfter)) return $p.nodeAfter.attrs.id
  if (isNote($p.nodeBefore)) return $p.nodeBefore.attrs.id
  return null
}

/** פתיחה/סגירה של הביאור שליד הסמן; עם בחירה – של כל הביאורים בבחירה (אם אחד פתוח – כולם נסגרים) */
export function toggleFold() {
  const sel = docState.view.state.selection
  if (!sel.empty && !isNote(sel.node)) {
    const ids = notesIn(sel.from, sel.to)
    if (!ids.length) {
      services.toast('אין ביאורים בבחירה')
      return true
    }
    const close = ids.some(id => !isClosed(id))
    setClosed(ids, close)
    services.toast((close ? 'נסגרו ' : 'נפתחו ') + ids.length + ' ביאורים')
    return true
  }
  const id = noteNearCursor()
  if (!id) {
    services.toast('הסמן לא ליד ציון של ביאור')
    return true
  }
  setClosed([id], !isClosed(id))
  return true
}
export function foldAll(close) {
  const n = setClosed(notesIn(), close)
  services.toast((close ? 'נסגרו ' : 'נפתחו ') + n + ' ביאורים')
  return true
}

/** תפריט: פתיחה/סגירה לפי סוג (מערכת) */
export function foldByType(anchor) {
  const at =
    anchor ||
    (() => {
      const c = docState.view.coordsAtPos(docState.view.state.selection.head)
      return { x: c.left, y: c.bottom }
    })()
  const items = []
  for (const s of docState.meta.systems) {
    const ids = notesIn(0, null, s.id)
    if (!ids.length) continue
    const open = ids.filter(id => !isClosed(id)).length
    items.push(
      { label: s.name + ' – סגירה (' + open + ' פתוחים)', run: () => setClosed(ids, true) },
      { label: s.name + ' – פתיחה', run: () => setClosed(ids, false) },
      '-'
    )
  }
  if (!items.length) {
    services.toast('אין ביאורים בחיבור')
    return true
  }
  items.pop()
  menu(at, items)
  return true
}

/** האם הביאור סגור בתצוגה בזרימה (ל־NoteView.render) */
export const noteFolded = id => isClosed(id)
/** לחיצה על ציון סגור פותחת אותו (כמו היום – לעריכה), והוא נשאר פתוח */
export function unfold(id) {
  if (isClosed(id)) {
    closedNotes().delete(id)
    saveDocView()
  }
}
