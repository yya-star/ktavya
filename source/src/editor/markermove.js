// הזזת ציון ידנית – הציון עובר למקום אחר, ותוכן הביאור עובר איתו (לא נמחק ולא מתנתק)
// מקלדת: Alt+Shift+חץ (מילה אחת), גרירה בעכבר, ופקודות. עובד בכתיבה רציפה ובתצוגת דפים.
import { TextSelection, NodeSelection } from 'prosemirror-state'
import { services } from '../ctx/services.js'
import { isWordChar } from '../util.js'

const isNote = n => n && n.type.name === 'note'

// הציון ש"ביד": ציון נבחר, או הצמוד לסמן (קודם לפני הסמן, אחר כך אחריו)
export function markerAtCursor(state) {
  const sel = state.selection
  if (sel instanceof NodeSelection && isNote(sel.node)) return sel.from
  const $p = sel.$head
  if (!$p.parent.inlineContent) return null
  if (isNote($p.nodeBefore)) return $p.pos - $p.nodeBefore.nodeSize
  if (isNote($p.nodeAfter)) return $p.pos
  return null
}

// נקודות מעבר בפסקה: לכל תו (או צומת מוטבע) – מיקום לפניו ואחריו, והאם הוא חלק ממילה
function slots(block, start) {
  const out = []
  block.forEach((child, off) => {
    const p = start + off
    if (child.isText)
      for (let i = 0; i < child.text.length; i++)
        out.push({ from: p + i, to: p + i + 1, word: isWordChar(child.text[i]), note: false })
    else out.push({ from: p, to: p + child.nodeSize, word: false, note: isNote(child) })
  })
  return out
}

// היעד במסמך (אחרי הוצאת הציון): קדימה = לסוף המילה הבאה; אחורה = לסוף המילה שלפני המילה הקודמת
export function targetPos(doc, pos, dir) {
  const $p = doc.resolve(pos),
    block = $p.parent,
    start = $p.start()
  const s = slots(block, start)
  let i = s.findIndex(x => x.from >= pos)
  if (i < 0) i = s.length
  if (dir > 0) {
    // דילוג על רווחים/סימנים, ואז על המילה
    let j = i
    while (j < s.length && !s[j].word) j++
    if (j >= s.length) return nextBlockPos(doc, $p, 1)
    while (j < s.length && s[j].word) j++
    // ציונים שכבר יושבים שם – הציון שזז נכנס אחריהם
    while (j < s.length && s[j].note) j++
    return j < s.length ? s[j].from : $p.end()
  }
  let j = i - 1
  while (j >= 0 && s[j].note) j--
  // אם הציון ישב בסוף מילה – יוצאים מהמילה הזו
  while (j >= 0 && s[j].word) j--
  while (j >= 0 && !s[j].word) j--
  if (j < 0) return nextBlockPos(doc, $p, -1)
  return s[j].to
}

function nextBlockPos(doc, $p, dir) {
  let found = null
  const from = dir > 0 ? $p.after() : 0,
    to = dir > 0 ? doc.content.size : $p.before()
  doc.nodesBetween(from, to, (n, pos) => {
    if (n.type.name === 'note') return false
    if (n.isTextblock) {
      if (dir > 0 ? found == null : true) found = { n, pos }
      return false
    }
    return true
  })
  if (!found) return null
  if (dir < 0) {
    // בפסקה הקודמת: אחרי המילה האחרונה (לפני נקודה וכדומה)
    const s = slots(found.n, found.pos + 1)
    let j = s.length - 1
    while (j >= 0 && !s[j].word) j--
    return j >= 0 ? s[j].to : found.pos + 1 + found.n.content.size
  }
  // בפסקה הבאה: אחרי המילה הראשונה
  const s = slots(found.n, found.pos + 1)
  let j = 0
  while (j < s.length && !s[j].word) j++
  while (j < s.length && s[j].word) j++
  return j < s.length ? s[j].from : found.pos + 1 + found.n.content.size
}

// העברה אמיתית של צומת הביאור: מחיקה והכנסה באותה פעולה (ביטול אחד), בלי סל הביאורים המנותקים
export function moveNoteNode(view, from, to, { select = 'after' } = {}) {
  const state = view.state,
    node = state.doc.nodeAt(from)
  if (!isNote(node)) return false
  if (to >= from && to <= from + node.nodeSize) return false
  const tr = state.tr.delete(from, from + node.nodeSize)
  const at = tr.mapping.map(to, -1)
  const $at = tr.doc.resolve(at)
  if (!$at.parent.inlineContent || !$at.parent.canReplaceWith($at.index(), $at.index(), node.type)) return false
  tr.insert(at, node)
  tr.setSelection(
    select === 'node' ? NodeSelection.create(tr.doc, at) : TextSelection.create(tr.doc, at + node.nodeSize)
  )
  tr.setMeta('explicitDelete', true).setMeta('markerMove', true).setMeta('closeHistory$', true)
  view.dispatch(tr.scrollIntoView())
  return true
}

// Alt+Shift+חץ: הזזה במילה אחת. בכתב עברי חץ שמאלה = קדימה בטקסט
export function moveMarkerBy(view, dir) {
  const from = markerAtCursor(view.state)
  if (from == null) {
    services.toast?.('העמידו את הסמן צמוד לציון (או בחרו אותו) ואז Alt+Shift+חץ')
    return false
  }
  const node = view.state.doc.nodeAt(from)
  // מחשבים יעד במסמך שבו הציון כבר הוצא
  const tmp = view.state.tr.delete(from, from + node.nodeSize)
  const t = targetPos(tmp.doc, from, dir)
  if (t == null) {
    services.toast?.(dir > 0 ? 'הציון כבר בסוף' : 'הציון כבר בהתחלה')
    return true
  }
  // ממפים את היעד חזרה למסמך המקורי
  const to = t >= from ? t + node.nodeSize : t
  return moveNoteNode(view, from, to)
}

/** ציון לא נכנס לאמצע מילה: המקום עצמו, או סוף המילה שהוא בתוכה */
export function wordEnd(doc, pos) {
  while (true) {
    const $p = doc.resolve(pos),
      a = $p.nodeAfter,
      b = $p.nodeBefore
    if (!a?.isText || !isWordChar(a.text[0]) || !b?.isText || !isWordChar(b.text.slice(-1))) return pos
    pos++
  }
}

// ---------- גרירה בעכבר ----------
// NoteView קורא לזה ב־mousedown. אם העכבר זז יותר מ־5 פיקסלים – זו גרירה, והציון עובר למקום שבו משחררים
export function startMarkerDrag(nv, e, onClick = null) {
  const view = nv.outerView,
    x0 = e.clientX,
    y0 = e.clientY
  let dragging = false,
    bar = null,
    target = null
  const findTarget = ev => {
    const hit = view.posAtCoords({ left: ev.clientX, top: ev.clientY })
    if (!hit) return null
    const $p = view.state.doc.resolve(hit.pos)
    if (!$p.parent.inlineContent) return null
    return wordEnd(view.state.doc, hit.pos)
  }
  const move = ev => {
    if (!dragging) {
      if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return
      dragging = true
      document.body.classList.add('marker-dragging')
      nv.dom.classList.add('marker-drag-src')
      bar = document.createElement('div')
      bar.className = 'marker-drop'
      document.body.append(bar)
    }
    target = findTarget(ev)
    if (target == null) {
      bar.style.display = 'none'
      return
    }
    const c = view.coordsAtPos(target)
    Object.assign(bar.style, {
      display: '',
      left: c.left - 1 + 'px',
      top: c.top + 'px',
      height: Math.max(12, c.bottom - c.top) + 'px'
    })
  }
  const up = () => {
    window.removeEventListener('mousemove', move, true)
    window.removeEventListener('mouseup', up, true)
    if (!dragging) {
      onClick?.()
      return
    }
    document.body.classList.remove('marker-dragging')
    nv.dom.classList.remove('marker-drag-src')
    bar?.remove()
    let from
    try {
      from = nv.getPos()
    } catch (err) {
      from = null
    }
    if (from == null || target == null) return
    if (moveNoteNode(view, from, target)) {
      view.focus()
      services.toast?.('הציון הועבר, והביאור איתו')
    }
  }
  window.addEventListener('mousemove', move, true)
  window.addEventListener('mouseup', up, true)
}
