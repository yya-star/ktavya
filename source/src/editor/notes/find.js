// @ts-check
// ביאורים: איתור, פתיחה לפי מזהה, מעבר לביאור הבא/הקודם ולעוגן, מחיקה מפורשת
import { NodeSelection } from 'prosemirror-state'
import { schema } from '../../doc/schema.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { closeNote, findNoteViewByInner, openViews } from './view.js'

// ---------- איתור הערות ----------
export function findNote(doc, nid) {
  let found = null
  doc.descendants((node, pos) => {
    if (found) return false
    if (node.type.name === 'note' && node.attrs.id === nid) {
      found = { node, pos }
      return false
    }
    return true
  })
  return found
}

export function allNotes(doc) {
  const out = []
  doc.descendants((node, pos) => {
    if (node.type.name === 'note') out.push({ node, pos, id: node.attrs.id, sys: node.attrs.sys })
    return true
  })
  return out
}

// פתיחת הערה לפי מזהה (גם מקוננת)
export function openNoteById(nid) {
  const view = docState.view
  const f = findNote(view.state.doc, nid)
  if (!f) return false
  // הערה מקוננת: פותחים את ההורה קודם
  const $p = view.state.doc.resolve(f.pos)
  const chain = []
  for (let d = $p.depth; d > 0; d--) {
    const n = $p.node(d)
    if (n.type.name === 'note') chain.unshift({ id: n.attrs.id })
  }
  let cur = view
  for (const c of chain) {
    const ff = findNote(cur.state.doc, c.id)
    if (!ff) return false
    if (cur !== view || !services.pageWrite?.focusNote(c.id)) {
      cur.dispatch(cur.state.tr.setSelection(NodeSelection.create(cur.state.doc, ff.pos)).scrollIntoView())
    }
    const pageNote = services.pageWrite?.live
    const nv = pageNote?.node.attrs.id === c.id ? pageNote : [...openViews].find(v => v.node.attrs.id === c.id)
    if (!nv || !nv.innerView) return false
    cur = nv.innerView
  }
  const ff = findNote(cur.state.doc, nid)
  if (!ff) return false
  cur.dispatch(cur.state.tr.setSelection(NodeSelection.create(cur.state.doc, ff.pos)).scrollIntoView())
  return true
}

// מעבר להערה הבאה / הקודמת (אופציונלית מאותה מערכת)
export function gotoNote(dir, sysId) {
  const view = docState.view
  const nv = docState.activeInner
  let from = view.state.selection.from
  if (nv) {
    try {
      from = rootPos(nv)
    } catch (e) {}
  }
  const notes = allNotes(view.state.doc).filter(n => !sysId || n.sys === sysId)
  if (!notes.length) {
    services.toast('אין הערות' + (sysId ? ' במערכת זו' : ''))
    return true
  }
  let target
  if (dir > 0) target = notes.find(n => n.pos > from) || notes[0]
  else target = [...notes].reverse().find(n => n.pos < from) || notes[notes.length - 1]
  if (nv) closeNote(nv)
  openNoteById(target.id)
  return true
}

/** המקום בחיבור של מיקום בעורך הפעיל (גוף או ביאור פתוח, גם מקונן) */
export function docPos(view, pos) {
  const nv = view === docState.view ? null : findNoteViewByInner(view)
  return nv ? rootPos(nv) + 1 + pos : pos
}

export function rootPos(nv) {
  let pos = nv.getPos()
  let v = nv.outerView
  while (v !== docState.view) {
    const parent = findNoteViewByInner(v)
    if (!parent) break
    pos = parent.getPos() + 1 + pos
    v = parent.outerView
  }
  return pos
}

// מעבר מהערה לעוגן שלה
export function gotoAnchor() {
  const nv = docState.activeInner
  if (!nv) return false
  closeNote(nv)
  return true
}

// מחיקה מפורשת של הערה (ניתנת לביטול)
export function deleteNote(view, nid) {
  const f = findNote(view.state.doc, nid)
  if (!f) return false
  let tr = view.state.tr.delete(f.pos, f.pos + f.node.nodeSize)
  // הסרת סימון עוגן הטווח
  tr = tr.removeMark(0, tr.doc.content.size, schema.marks.anchor.create({ nid }))
  tr.doc.descendants((n, pos) => {
    if (n.isText) {
      const m = n.marks.find(m => m.type.name === 'anchor' && m.attrs.nid === nid)
      if (m) tr.removeMark(pos, pos + n.nodeSize, m)
    }
    return true
  })
  tr.setMeta('explicitDelete', true)
  view.dispatch(tr)
  return true
}
