// @ts-check
// אות פותחת במסמך Word פתוח. כמו ב־Word היא פסקה משלה, עם w:framePr, והפסקה שאחריה ממשיכה לצידה: כך מה שהיה בקובץ
// נשאר, והשמירה לא צריכה להמיר ממבנה אחר. המאפיין cap ({ lines, margin? }) מסמן את הפסקה של האות.
import { schema } from '../doc/schema.js'
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { recording } from '../editor/track/dispatch.js'
import { newId } from '../util.js'

/** @typedef {import('prosemirror-model').Node} Node */
/** @typedef {import('prosemirror-state').EditorState} State */

const DEFAULT_LINES = 3
// האות, הניקוד שלה, וסימן פותח שלפניה
const OPENING = /^["'“”„«([]?[\p{L}\p{N}]\p{M}*/u
// Word מניח את קו הבסיס של שורה בגובה מדויק בארבע חמישיות מהגובה שלה
const BASELINE = 0.8

/** הפסקה שהסמן בה והאות הפותחת שלה, גם כשהסמן באות עצמה. null – לא בגוף המסמך @param {State} state */
export function capHere({ doc, selection }) {
  const { $from } = selection
  if (!$from.depth) return null
  let index = $from.index(0)
  if (doc.child(index).attrs.cap && index + 1 < doc.childCount) index++
  const node = doc.child(index),
    before = index ? doc.child(index - 1) : null,
    pos = $from.posAtIndex(index, 0)
  return { node, pos, cap: before?.attrs.cap ? before : null }
}

/** מספר השורות של האות הפותחת, או 0 */
export const capLines = (state = docState.view?.state) => (state && capHere(state)?.cap?.attrs.cap.lines) || 0

/** המידות של האות: קצה האות מול ראש השורה הראשונה, וקו הבסיס שלה על השורה האחרונה
 * @param {Node} node @param {number} pos @param {string} letter @param {number} lines */
function measure(node, pos, letter, lines) {
  const view = docState.view,
    { meta } = docState
  const block = /** @type {HTMLElement} */ (view.nodeDOM(pos)),
    text = view.domAtPos(pos + 1, 1).node,
    at = text instanceof Element ? text : text.parentElement
  const paragraph = getComputedStyle(block),
    px = parseFloat(paragraph.fontSize)
  const points =
      node.attrs.size || meta.styles.para[node.attrs.style || meta.settings.defaultStyle || 'body']?.size || 11,
    line = ((parseFloat(paragraph.lineHeight) || px * 1.2) / px) * points
  const look = getComputedStyle(at),
    size = (parseFloat(look.fontSize) / px) * points
  const pen = document.createElement('canvas').getContext('2d')
  pen.font = `${look.fontStyle} ${look.fontWeight} 100px ${look.fontFamily}`
  // אות רגילה ולא האות עצמה, כדי שלמ״ד וקו״ף לא יקבלו גודל אחר
  const box = pen.measureText(/[\u05d0-\u05ea]/.test(letter) ? 'ה' : 'H'),
    height = box.actualBoundingBoxAscent / 100 || 0.6,
    rise = (box.fontBoundingBoxAscent || 90) / 100
  const down = (lines - 1) * line
  return {
    exact: Math.floor(lines * line * 20) / 20, // עיגול למעלה היה דוחק גם את השורה הבאה
    size: Math.round(((down + height * size) / height) * 2) / 2,
    low: Math.round((BASELINE * lines * line - down - rise * size) * 2) / 2
  }
}

/** התוכן של האות בגודל אחר @param {import('prosemirror-model').Fragment} content @param {readonly any[]} add */
const restyled = (content, add) =>
  content.content.map(part => {
    const kept = part.marks.filter(m => m.type.name !== 'size' && m.type.name !== 'raise')
    return part.mark(add.reduce((set, mark) => mark.addToSet(set), /** @type {readonly any[]} */ (kept)))
  })

/** @param {ReturnType<typeof measure>} m */
const bigMarks = m => [
  schema.marks.size.create({ pt: m.size }),
  ...(m.low ? [schema.marks.raise.create({ pt: m.low })] : [])
]

/** האות חוזרת לתחילת הפסקה שלה @param {import('prosemirror-state').Transaction} tr @param {{ node: Node, pos: number, cap: Node }} here */
function joinCap(tr, { node, pos, cap }) {
  const size = node.firstChild?.marks.filter(m => m.type.name === 'size') || []
  tr.insert(pos + 1, restyled(cap.content, size))
  if (cap.attrs.breakBefore) tr.setNodeAttribute(pos, 'breakBefore', cap.attrs.breakBefore)
  return tr.delete(pos - cap.nodeSize, pos)
}

const say = (/** @type {string} */ text) => {
  services.toast(text)
  return false
}

/** הוספה, שינוי גובה או הסרה (0) של אות פותחת בפסקה שהסמן בה @param {number | boolean | null} value */
export function setWordCap(value) {
  const view = docState.view,
    { state } = view,
    here = capHere(state),
    lines = value === true ? DEFAULT_LINES : Number(value) || 0
  if (!here || (!here.cap && !lines)) return false
  if (recording()) return say('אות פותחת נוספת ומוסרת כשמעקב השינויים כבוי.')
  const { node, pos, cap } = here
  if (!lines) view.dispatch(joinCap(state.tr, { ...here, cap: here.cap }))
  else if (cap) {
    if (cap.attrs.cap.lines === lines) return false
    const m = measure(node, pos, cap.textContent, lines),
      attrs = { ...cap.attrs, cap: { ...cap.attrs.cap, lines }, lineExact: m.exact, lineHeight: null, lineMin: null }
    view.dispatch(
      state.tr.replaceWith(pos - cap.nodeSize, pos, cap.type.create(attrs, restyled(cap.content, bigMarks(m))))
    )
  } else {
    if (!node.isTextblock) return say('אות פותחת נוספת בפסקה רגילה, ולא בטבלה או באובייקט.')
    if (node.attrs.wl) return say('לפסקה ממוספרת אי אפשר להוסיף אות פותחת.')
    const letter = node.firstChild?.text?.match(OPENING)?.[0]
    if (!letter || letter.length === node.content.size) return say('אות פותחת נוספת בפסקה שמתחילה באות ויש אחריה טקסט.')
    const m = measure(node, pos, letter, lines)
    const own = { id: newId(), cap: { lines }, keepNext: true, lineExact: m.exact, lineHeight: null, lineMin: null },
      none = { spaceAfter: 0, firstIndent: 0, sect: null, tc: null, wnum: null, outline: null }
    const tr = state.tr.delete(pos + 1, pos + 1 + letter.length)
    if (node.attrs.breakBefore) tr.setNodeAttribute(pos, 'breakBefore', null)
    const content = restyled(node.content.cut(0, letter.length), bigMarks(m))
    view.dispatch(tr.insert(pos, schema.nodes.paragraph.create({ ...node.attrs, ...none, ...own }, content)))
  }
  view.focus()
  return true
}

/** Backspace בתחילת הפסקה שליד האות מחזיר את האות לשורה. מיזוג רגיל היה מכניס את כל הפסקה למסגרת של האות
 * @type {import('prosemirror-state').Command} */
export function capBackspace(state, dispatch) {
  const { empty, $from } = state.selection
  if (!docState.meta?.word || !empty || $from.depth !== 1 || $from.parentOffset || $from.parent.attrs.cap) return false
  const here = capHere(state)
  if (!here?.cap) return false
  if (recording()) return true
  dispatch?.(joinCap(state.tr, { ...here, cap: here.cap }).scrollIntoView())
  return true
}

/** המספר של שורות האות במאפיין dropcap של רושם @param {number} lines */
const bookLines = lines => (lines === DEFAULT_LINES ? true : Math.max(2, Math.min(4, lines || DEFAULT_LINES)))

/** בהמרה לחיבור רושם האות חוזרת לתחילת הפסקה שלה, כאות הפתיחה של רושם. מהסוף להתחלה, כדי שהמקומות לא יזוזו
 * @param {import('prosemirror-state').Transaction} tr */
export function foldCapNodes(tr) {
  /** @type {{ cap: Node, at: number, node: Node | null }[]} */
  const found = []
  tr.doc.forEach((cap, at, i) => {
    if (cap.attrs.cap) found.push({ cap, at, node: tr.doc.maybeChild(i + 1) })
  })
  for (const { cap, at, node } of found.reverse()) {
    if (!node?.isTextblock || node.attrs.cap) {
      tr.setNodeAttribute(at, 'cap', null)
      continue
    }
    joinCap(tr, { node, pos: at + cap.nodeSize, cap })
    if (node.type.name === 'paragraph') tr.setNodeAttribute(at, 'dropcap', bookLines(cap.attrs.cap.lines))
  }
}

/** פסקאות עם אות פותחת שהודבקו מחוץ למסמך Word: האות חוזרת לתחילת הפסקה, כאות הפתיחה של רושם @param {Document} doc */
export function foldCaps(doc) {
  for (const cap of doc.querySelectorAll('[data-wcap]')) {
    const next = cap.nextElementSibling
    if (next?.localName !== 'p') {
      // בלי הפסקה שלה היא פסקה רגילה. data-ky – המאפיינים שצורפו בהעתקה (editor/clipattrs.js)
      cap.removeAttribute('data-wcap')
      cap.removeAttribute('data-ky')
      continue
    }
    next.prepend(cap.textContent)
    const lines = bookLines(parseInt(cap.getAttribute('data-wcap')))
    next.setAttribute('data-dropcap', lines === true ? '1' : String(lines))
    const mark = cap.getAttribute('data-pm-slice')
    if (mark) next.setAttribute('data-pm-slice', mark)
    cap.remove()
  }
}
