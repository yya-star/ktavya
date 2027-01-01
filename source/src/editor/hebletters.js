// @ts-check
// אותיות מיוחדות (גדולה, קטנה, תלויה, נו"ן הפוכה) ודיבור המתחיל אוטומטי.
// האותיות משתמשות בסימנים הקיימים (scale ו־sup), ולכן עוברות לעימוד, להדפסה ול־Word בלי שינוי נוסף.
import { TextSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { schema } from '../doc/schema.js'
import { finalText } from './track/resolve.js'

const LETTER = { big: 160, small: 65, hang: 80 }
const NIKUD = /[֑-ׇ]/

// טווח הפעולה: הטקסט המסומן, ואם אין סימון – האות שלפני הסמן (עם הניקוד שלה)
function letterRange(state) {
  const { from, to, empty, $from } = state.selection
  if (!empty) return { from, to }
  const text = $from.parent.textBetween(0, $from.parentOffset, '￼', '￼')
  let i = text.length
  while (i > 0 && NIKUD.test(text[i - 1])) i--
  if (i === 0) return null
  const start = $from.pos - (text.length - i) - 1
  return { from: start, to: $from.pos }
}

export function applyLetter(kind) {
  const v = docState.activeView?.() || docState.view
  const r = letterRange(v.state)
  if (!r) {
    services.toast('יש לסמן אות, או להציב את הסמן מיד אחרי האות')
    return false
  }
  const tr = v.state.tr
  const { scale, sup } = schema.marks
  // החלפה בין הסוגים: קודם מסירים את מה שהיה
  tr.removeMark(r.from, r.to, scale)
  tr.removeMark(r.from, r.to, sup)
  if (kind !== 'normal') {
    tr.addMark(r.from, r.to, scale.create({ pct: LETTER[kind] }))
    if (kind === 'hang') tr.addMark(r.from, r.to, sup.create())
  }
  v.dispatch(tr.scrollIntoView())
  v.focus()
  return true
}

// נו"ן הפוכה (׆) – במקום הסמן
export function insertInvertedNun() {
  const v = docState.activeView?.() || docState.view
  v.dispatch(v.state.tr.insertText('׆').scrollIntoView())
  v.focus()
  return true
}

// ---------- דיבור המתחיל אוטומטי ----------
// בכל פסקה (בטווח המסומן, או בכל החיבור כשאין סימון): אם בחמש המילים הראשונות יש מילה שמסתיימת בנקודה או בנקודתיים,
// או שאחריה בא מקף (– או -), המילים עד שם מודגשות כ"דיבור המתחיל" (attrs.lead). פסקה שכבר יש בה דיבור המתחיל לא משתנה.
const MAX_WORDS = 5
export function detectLead(text) {
  const words = text
    .trim()
    .split(/\s+/)
    .slice(0, MAX_WORDS + 1)
  for (let i = 0; i < Math.min(words.length, MAX_WORDS); i++) {
    const w = words[i].replace(/[֑-ׇ]/g, '')
    if (/[.:]$/.test(w) && !/^\d+[.:]$/.test(w)) return i + 1
    if (i > 0 && /וכו['׳]$/.test(w)) return i + 1
    const next = words[i + 1]
    if (next && /^[–—-]$/.test(next)) return i + 1
  }
  return 0
}

export function autoDibur() {
  const v = docState.view,
    { state } = v
  const sel = state.selection
  const from = sel.empty ? 0 : sel.from,
    to = sel.empty ? state.doc.content.size : sel.to
  const tr = state.tr
  let n = 0
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (node.type.name === 'note') return false
    if (node.type.name !== 'paragraph') return true
    if (node.attrs.lead) return false
    const k = detectLead(finalText(node))
    if (k) {
      tr.setNodeMarkup(pos, null, { ...node.attrs, lead: k })
      n++
    }
    return false
  })
  if (!n) {
    services.toast('לא נמצאו פסקאות שמתחילות בדיבור המתחיל (עד ' + MAX_WORDS + ' מילים שמסתיימות בנקודה או במקף)')
    return false
  }
  v.dispatch(tr)
  services.toast('הודגש דיבור המתחיל ב־' + n + ' פסקאות (Ctrl+Z מבטל)', [], 6000)
  return true
}
