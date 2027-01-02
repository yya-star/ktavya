// @ts-check
// הגלישה של הציור או התמונה שמסומנים במסמך Word פתוח: מה היא עכשיו, ושינוי שלה. רק המקום משתנה (place), ולכן
// בשמירה הציור עצמו נשאר כמו שהיה בקובץ.
import { NodeSelection } from 'prosemirror-state'
import { docState } from '../../ctx/doc.js'
import { nodeSig } from '../wordimport.js'
import { drawingWrap } from './drawingPlace.js'

/** @typedef {import('./drawingPlace.js').Wrap} Wrap */
/** @typedef {{ x?: number, y?: number, side?: 'right' | 'left' }} Spot */

/** הגלישות ששמן ברשימות, לפי הסדר של Word @type {[Wrap, string][]} */
export const WRAPS = [
  ['inline', 'בשורה עם הטקסט'],
  ['square', 'טקסט מסביב'],
  ['topBottom', 'טקסט מעל ומתחת'],
  ['behind', 'מאחורי הטקסט'],
  ['front', 'לפני הטקסט']
]

/** @param {any} node */
export const isObject = node =>
  !!node && /^(word_object|image|inline_image)$/.test(node.type.name) && !node.attrs.grid && !node.attrs.math

/** הגלישה שבקובץ, בלי מה שנקבע כאן. '' – ציור שאי אפשר לשנות כאן @param {any} node @returns {Wrap | ''} */
function fileWrap(node) {
  const { wordPkg } = docState.tab,
    a = node.attrs
  if (node.type.name === 'word_object') return drawingWrap(wordPkg?.objects?.[a.key]) || ''
  if (node.type.name === 'inline_image') return 'inline'
  const original = wordPkg?.orig?.[a.id]
  if (original && original[0] === nodeSig(a.place ? node.type.create({ ...a, place: null }) : node))
    return drawingWrap(original[1]) || ''
  // תמונה שנוספה או נערכה נכתבת מחדש, לפי המאפיינים שלה
  if (a.anchor === 'top' || a.anchor === 'bottom') return 'topBottom'
  return a.wrap === 'around' ? 'square' : 'inline'
}
/** @param {any} node @returns {Wrap | ''} */
export const objectWrap = node => (isObject(node) ? (fileWrap(node) && node.attrs.place?.wrap) || fileWrap(node) : '')

/** @param {import('prosemirror-view').EditorView} view @param {number} pos @param {Wrap} wrap
 * @param {() => Spot} spotOf איפה הציור עומד עכשיו */
export function setObjectWrap(view, pos, wrap, spotOf) {
  const node = view.state.doc.nodeAt(pos),
    was = objectWrap(node)
  if (!node || !was || was === wrap) return false
  /** @type {any} */
  const place = { ...node.attrs.place, wrap }
  if (wrap === 'inline') for (const k of ['x', 'y', 'side']) delete place[k]
  else {
    const { side, ...at } = spotOf()
    place.side ||= side
    // ציור שיוצא מהשורה נשאר במקום שבו הוא עומד; ציור צף שומר על המקום שכתוב בקובץ
    if (was === 'inline') Object.assign(place, at)
  }
  // חזרה למה שכתוב בקובץ: הציור נכתב בדיוק כמו במקור
  if (wrap === fileWrap(node)) {
    delete place.wrap
    delete place.side
  }
  const tr = view.state.tr.setNodeMarkup(
    pos,
    null,
    { ...node.attrs, place: Object.keys(place).length ? place : null },
    node.marks
  )
  view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, pos)).setMeta('closeHistory$', true))
  return true
}

const PT = 0.75
const round = (/** @type {number} */ n) => Math.round(n * 20) / 20
/** המקום של הציור בדפי הכתיבה: מתחילת הטור ומראש הפסקה @param {import('prosemirror-view').EditorView} view
 * @param {number} pos @returns {Spot} */
export function spotInEditor(view, pos) {
  const dom = view.nodeDOM(pos)
  if (!(dom instanceof HTMLElement)) return {}
  const $pos = view.state.doc.resolve(pos),
    alone = !$pos.parent.inlineContent,
    host = alone ? dom.parentElement : view.nodeDOM($pos.before())
  if (!(host instanceof HTMLElement) || !host.offsetWidth) return {}
  const from = host.getBoundingClientRect(),
    at = dom.getBoundingClientRect(),
    css = getComputedStyle(host),
    zoom = from.width / host.offsetWidth || 1,
    size = (/** @type {string} */ v) => parseFloat(v) || 0,
    left = from.left + zoom * (alone ? size(css.paddingLeft) : -size(css.marginLeft)),
    right = from.right - zoom * (alone ? size(css.paddingRight) : -size(css.marginRight))
  return {
    x: round(((at.left - left) / zoom) * PT),
    y: alone ? 0 : round(Math.max(0, ((at.top - from.top) / zoom) * PT)),
    side: at.left + at.right < left + right ? 'left' : 'right'
  }
}
