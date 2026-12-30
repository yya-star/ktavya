// @ts-check
// ביאורים: מיקום הציון (לא באמצע מילה), יצירת ביאור, החלפת מערכת, ביאור מקונן
import { NodeSelection } from 'prosemirror-state'
import { schema } from '../../doc/schema.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { editorHooks } from '../../ctx/editor.js'
import { newId, isWordChar } from '../../util.js'
import { roomForSide, showSystem } from '../../doc/notetypes.js'
import { inlineChange } from '../track/marks.js'
import { closeNote } from './view.js'

// ביאורים והערות: תצוגת ציון, עורך פנימי, פתיחה וסגירה

// ---------- מיקום ציון: לעולם לא באמצע מילה ----------
// מחזיר את המיקום שבו ייכנס הציון, בהינתן מיקום הסמן
export function markerPos(state, pos, before = false) {
  const $p = state.doc.resolve(pos)
  if (!$p.parent.inlineContent) return pos
  let cur = pos
  if (before) {
    while (cur > $p.start()) {
      const prev = state.doc.resolve(cur).nodeBefore
      if (!prev?.isText || !isWordChar(prev.text.slice(-1))) break
      cur--
    }
    return cur
  }
  // אם הסמן בתוך מילה או בתחילתה – מתקדמים לסוף המילה (כולל ניקוד, גרש, גרשיים ומקף עברי)
  while (true) {
    const after = state.doc.resolve(cur).nodeAfter
    if (!after || !after.isText) break
    const t = after.text
    let i = 0
    while (i < t.length && isWordChar(t[i])) i++
    cur += i
    if (i < t.length || i === 0) break
  }
  // כמה ציונים באותה נקודה – הציון החדש אחרי הקיימים
  while (true) {
    const after = state.doc.resolve(cur).nodeAfter
    if (after && after.type.name === 'note') cur += after.nodeSize
    else break
  }
  return cur
}

function hasNote(doc, sysId) {
  let found = false
  doc.descendants(n => {
    if (n.type.name === 'note' && n.attrs.sys === sysId) found = true
    return !found
  })
  return found
}

// ---------- יצירת הערה ----------
export function createNote(view, sysId, opts = {}) {
  if (view.state.doc.type.name === 'note' && !opts.nested) return false
  if (view.state.doc.type.name !== 'note' && docState.sys(sysId).nestedOnly) {
    services.toast('ביאור פנימי מוסיפים מתוך ביאור פתוח')
    return true
  }
  const sel = view.state.selection
  if (sel instanceof NodeSelection && sel.node.type.name === 'note') {
    // לחיצה חוזרת בתוך אותה הערה
    return false
  }
  if (docState.tab && !opts.nested) docState.tab.lastNote = sysId // הסוג שהכפתור "הוספת הערה" יוסיף בפעם הבאה
  readyNoteType(sysId)
  return insertNote(view, sysId, opts)
}

/** לפני הערות מסוג מסוים: הסוג מוצג בין הכפתורים, ולהערות צד יש מקום בשוליים
 * @param {string} sysId */
export function readyNoteType(sysId) {
  const system = docState.sys(sysId)
  // רק בהערה הראשונה: אחריה הרוחב הוא מה שהמשתמש קבע
  const room = hasNote(docState.view.state.doc, sysId) ? 0 : roomForSide(docState.meta, system)
  if (system.spare) showSystem(docState.meta, system)
  else if (!room) return
  editorHooks.metaChanged({ keepEditors: true })
  if (room)
    services.toast(
      `${system.side === 'left' ? 'השוליים השמאליים' : 'השוליים הימניים'} הורחבו ל־${room} מ״מ, כדי שיהיה מקום להערה. אפשר לשנות אותם בלשונית "פריסה".`,
      [],
      7000
    )
}

function insertNote(view, sysId, opts) {
  const state = view.state
  const sel = state.selection
  const before = docState.sys(sysId).markSide === 'before'
  const caret = sel.head
  const id = newId('n')
  let tr = state.tr
  let insertAt
  if (!sel.empty) {
    // עוגן טווח: מסמנים את הטווח, הציון בסוף המילה האחרונה
    insertAt = markerPos(state, before ? sel.from : sel.to, before)
    tr = tr.addMark(sel.from, sel.to, schema.marks.anchor.create({ nid: id }))
  } else {
    insertAt = markerPos(state, caret, before)
  }
  if (sel.empty && docState.meta.settings.reopenMarker && !opts.noOpen) {
    let at = insertAt
    while (state.doc.resolve(at).nodeBefore?.type.name === 'note') at -= state.doc.resolve(at).nodeBefore.nodeSize
    let next
    while ((next = state.doc.resolve(at).nodeAfter)?.type.name === 'note') {
      // ביאור שנמחק במעקב אחר שינויים אינו נפתח שוב – נוסף חדש
      if (next.attrs.sys === sysId && !inlineChange(next, 'del')) {
        // הסמן אחרי הציון: חוזרים לאותו מרחק אחרי סוף ההערה (גם אם ההערה גדלה). לפני הציון: לאותו מרחק לפניו.
        docState.pendingReturn =
          caret >= at + next.nodeSize
            ? { id: next.attrs.id, gap: caret - (at + next.nodeSize) }
            : { id: next.attrs.id, delta: at - caret }
        view.dispatch(state.tr.setSelection(NodeSelection.create(state.doc, at)))
        return true
      }
      at += next.nodeSize
    }
  }
  const content = opts.text ? [schema.text(opts.text)] : null
  const node = schema.nodes.note.create({ id, sys: sysId }, content)
  tr = tr.insert(insertAt, node)
  const returnPos = sel.empty ? caret : sel.to
  docState.pendingReturn = { id, delta: insertAt - returnPos, before: insertAt < returnPos, isNew: true }
  if (opts.noOpen) {
    view.dispatch(tr.scrollIntoView())
    return true
  }
  tr = tr.setSelection(NodeSelection.create(tr.doc, insertAt))
  view.dispatch(tr.scrollIntoView())
  return true
}

// ביאור מסוג אחר בתוך הביאור הפתוח (הרחבה בתוך ביאור ולהפך): הוא מקבל ציון ומספר של הסוג שלו ומודפס במדור שלו.
// בקובץ Word הערת שוליים לא יכולה להיות בתוך הערה, וכותרת צד שייכת לשורה של הגוף
export function canNest(fromSys, sysId) {
  const to = docState.sys(sysId)
  return (
    userPrefs.prefs?.noteInNote !== 'off' &&
    !docState.meta.word &&
    !docState.meta.leaflet &&
    fromSys !== sysId &&
    !to.nestedOnly &&
    to.role !== 'side' &&
    docState.sys(fromSys).role !== 'side'
  )
}

// מפתח מערכת לפי קיצור / מזהה
export function toggleNote(sysId) {
  return () => {
    const nv = docState.activeInner
    const v = docState.activeView()
    if (nv && nv.innerView && v === nv.innerView) {
      if (canNest(nv.node.attrs.sys, sysId)) return createNote(v, sysId, { nested: true })
      if (nv.node.attrs.sys !== sysId && docState.meta.settings.returnOnOtherSeries === false) {
        services.toast('אתם בתוך ' + docState.sys(nv.node.attrs.sys).name + '. לחזרה לחצו על הציון או על Esc.')
        return true
      }
      if (nv.isDesk) nv.desk.gotoBody(nv.id)
      else closeNote(nv)
      return true
    }
    // בגוף: אם הסמן ממש אחרי ציון מאותה מערכת – פתח אותו
    return createNote(docState.view, sysId)
  }
}

export function addNestedNote() {
  const view = docState.activeView()
  if (docState.meta.word || view?.state.doc.type.name !== 'note') {
    services.toast('ביאור פנימי זמין מתוך ביאור פתוח בחיבור רושם')
    return true
  }
  let system = docState.meta.systems.find(s => s.nestedOnly)
  if (!system) {
    system = {
      id: newId('nested'),
      nestedOnly: true,
      role: 'other',
      name: 'ביאור פנימי',
      key: '',
      open: '',
      close: '',
      markFmt: 'num',
      labelFmt: 'num',
      prefix: '‹',
      suffix: '›',
      raise: true,
      color: '#70418a',
      edit: 'default',
      /* סטנדרט אחד */ reset: 'none',
      markSize: 0.72
    }
    docState.meta.systems.push(system)
    editorHooks.metaChanged({ keepEditors: true })
  }
  return createNote(view, system.id, { nested: true })
}
