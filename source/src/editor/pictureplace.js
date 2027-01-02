// @ts-check
// איפה התמונה עומדת: בשורה משלה (image) או בתוך הטקסט ובתא של טבלה (inline_image), והמעבר ביניהם.
// הפקודות והחלונות עובדים תמיד עם אותם מאפיינים (רוחב באחוזים מרוחב הטקסט); כאן ההמרה לצומת שבחיבור.
import { NodeSelection, TextSelection } from 'prosemirror-state'
import { isNumbered } from '../doc/captions.js'
import { pictureCaptionPara } from '../doc/captionpara.js'
import { inlinePictureAttrs, isPicture } from '../doc/inlinepicture.js'
import { fitSize, naturalMm, PT_MM, PX_MM, roomFor } from '../doc/picturesize.js'
import { schema } from '../doc/schema.js'
import { newId } from '../util.js'
import { wordPicture } from '../word/wordpicture.js'
import { ImageFigure } from './figure.js'

const { image, inline_image, paragraph } = schema.nodes
const round = n => Math.round(n * 1000) / 1000
const sideOf = attrs =>
  /^(right|center|left)$/.test(attrs?.align) ? attrs.align : attrs?.dir === 'ltr' ? 'left' : 'right'

/** תמונה שאפשר לשנות: גם תמונה בשורה שנשמרה ממסמך Word @param {any} node */
export const isEditablePicture = node => isPicture(node) || !!wordPicture(node)

// הגודל שנקבע לציור ב"עמודי Word" (place, בנקודות) נעשה הגודל של התמונה, וכך שינוי אחר שלה לא מחזיר את הגודל הקודם
function ownSize(a, meta) {
  if (!a.place?.w || !a.place.h) return a
  const { w, h, ...place } = a.place,
    size = { w: w * PT_MM, h: h * PT_MM },
    fit = fitSize(size, a, ImageFigure.ratio(a) || w / h, roomFor(meta, a))
  return { ...a, ...fit, place: Object.keys(place).length ? place : null }
}

/** מאפייני התמונה שבמקום הזה, כמו של תמונה רגילה. בתוך שורה wrap הוא inline, והיישור הוא של הפסקה
 * @param {any} doc @param {number} pos @param {any} meta */
export function pictureAttrs(doc, pos, meta) {
  const node = doc.nodeAt(pos)
  if (node.type === image) return ownSize(node.attrs, meta)
  const { place, key } = node.attrs,
    { w, ...own } = isPicture(node) ? node.attrs : { ...wordPicture(node), drawn: key, place },
    { width, ...rest } = ownSize({ ...own, width: (w / roomFor(meta, {}).w) * 100 }, meta)
  return { ...rest, width, wrap: 'inline', anchor: 'para', align: sideOf(doc.resolve(pos).parent.attrs), caption: '' }
}
/** @param {any} a מאפיינים של תמונה רגילה @param {any} meta */
const inlineNode = (a, meta) =>
  inline_image.create(inlinePictureAttrs({ ...a, w: round((a.width / 100) * roomFor(meta, a).w) }))

// פסקה שיש בה רק התמונה, ואחריה הכיתוב
const ownPara = (a, meta) => [
  paragraph.create({ id: newId(), align: a.align === 'right' ? null : a.align }, inlineNode(a, meta)),
  ...(a.caption ? [pictureCaptionPara(meta, a)] : [])
]
/** תמונה שהודבקה בתא, עם הכיתוב שלה: עד רוחב התא @param {any} node @param {any} view @param {number} pos @param {any} meta */
export function pictureInCell({ attrs }, view, pos, meta) {
  const a = { ...attrs, wrap: 'inline' }
  return ownPara({ ...a, width: Math.min(a.width, lineShare(view, pos, a, meta)) }, meta)
}

/** האם המקום בתוך תא, דף שער או ביאור, שבהם תמונה יכולה לעמוד רק בתוך שורה @param {any} $pos */
export function onlyInline($pos) {
  for (let d = $pos.depth; d >= 0; d--)
    if (['table_cell', 'table_header', 'title_page', 'note'].includes($pos.node(d).type.name)) return true
  return false
}

// תמונה בשורה משלה נכנסת לתחילת הפסקה שאחריה (שם גם הטקסט שעטף אותה), או לסוף זו שלפניה.
// כשאין פסקה כזו, או כשיש כיתוב, היא עומדת בפסקה לבדה והכיתוב בפסקה שאחריה
function toLine(tr, pos, next, meta) {
  const made = inlineNode(next, meta),
    $pos = tr.doc.resolve(pos),
    text = n => n?.type === paragraph && n.content.size > 0
  if (!next.caption) {
    if (text($pos.parent.maybeChild($pos.index() + 1))) {
      tr.delete(pos, pos + 1).insert(pos + 1, made)
      return pos + 1
    }
    if (text($pos.nodeBefore)) {
      tr.delete(pos, pos + 1).insert(pos - 1, made)
      return pos - 1
    }
  }
  tr.replaceWith(pos, pos + 1, ownPara(next, meta))
  return pos + 1
}

// תמונה שיוצאת מהשורה: לפני הפסקה כשהטקסט עוטף אותה או כשהיא בתחילתה, ואחרת אחריה
function toBlock(tr, pos, next) {
  const $pos = tr.doc.resolve(pos),
    host = $pos.before(1),
    size = $pos.node(1).nodeSize,
    made = image.create({ ...next, id: newId() })
  if ($pos.depth === 1 && $pos.parent.childCount === 1) {
    tr.replaceWith(host, host + size, made)
    if (!tr.doc.resolve(host).nodeAfter || tr.doc.childCount === 1)
      tr.insert(host + 1, paragraph.create({ id: newId() }))
    return host
  }
  const at = next.wrap === 'around' || pos === host + 1 ? host : host + size - 1
  tr.delete(pos, pos + 1).insert(at, made)
  if (at + 1 === tr.doc.content.size) tr.insert(at + 1, paragraph.create({ id: newId() }))
  return at
}

/** שינוי במאפייני התמונה. wrap: 'inline' מכניס אותה לתוך הטקסט, וכל ערך אחר מוציא אותה לשורה משלה
 * @param {import('prosemirror-state').EditorState} state @param {number} pos @param {any} attrs @param {any} meta
 * @returns {import('prosemirror-state').Transaction | null} null – אין כאן תמונה, או שהיא לא יכולה לצאת מהשורה */
export function changePicture(state, pos, attrs, meta) {
  const node = state.doc.nodeAt(pos)
  if (!isEditablePicture(node)) return null
  const was = pictureAttrs(state.doc, pos, meta),
    next = { ...was, ...attrs },
    inside = node.type !== image,
    $pos = state.doc.resolve(pos)
  if (['top', 'bottom'].includes(attrs.anchor) && next.wrap === 'inline') next.wrap = 'none'
  // עטיפה, עיגון או שורה משלה שנקבעו לתמונה עצמה באים במקום הגלישה שנקבעה לציור במסמך Word
  if (next.place?.wrap && ['wrap', 'anchor'].some(k => k in attrs && attrs[k] !== was[k])) next.place = null
  if (next.cap && !isNumbered(next)) next.cap = null // המספר נמחק מהכיתוב, והוא טקסט חופשי
  const { tr } = state
  let at = pos
  if (next.wrap !== 'inline') {
    if (inside && onlyInline($pos)) return null
    if (inside) at = toBlock(tr, pos, next)
    else tr.setNodeMarkup(pos, null, next)
  } else if (!inside) at = toLine(tr, pos, next, meta)
  else {
    // יישור וכיתוב אינם של התמונה עצמה; תמונה ממסמך Word נשארת אז כמו במקור
    const made = inlineNode(next, meta)
    if (!made.eq(inlineNode(was, meta))) tr.setNodeMarkup(pos, inline_image, made.attrs)
    if (next.align !== was.align) tr.setNodeAttribute($pos.before(), 'align', next.align)
    if (next.caption) tr.insert($pos.after(), pictureCaptionPara(meta, next))
  }
  return tr.setSelection(NodeSelection.create(tr.doc, at))
}

/** המקום לרוחב, במ״מ, של הפסקה שבה המיקום @param {any} view @param {number} pos @param {any} meta */
export function lineRoom(view, pos, meta) {
  const full = roomFor(meta, {}).w,
    at = view.domAtPos(pos).node,
    /** @type {HTMLElement | null} */
    line = (at.nodeType === 1 ? at : at.parentElement)?.closest('p, h1, h2, h3, h4, h5, h6')
  if (!line?.offsetWidth) return full
  const style = getComputedStyle(line)
  return Math.min(full, (line.offsetWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)) * PX_MM)
}

/** רוחב השורה או התא, כאחוז מרוחב הטקסט @param {any} view @param {number} pos @param {any} a @param {any} meta */
export const lineShare = (view, pos, a, meta) => (lineRoom(view, pos, meta) / roomFor(meta, a).w) * 100

/** תמונות (צמתי image) נכנסות לתוך הטקסט: בגודל הטבעי, ולא יותר מרוחב השורה או התא
 * @param {any} view @param {any[]} nodes @param {number} at @param {any} meta */
export function insertInline(view, nodes, at, meta) {
  const { state } = view,
    { tr } = state
  let $at = state.doc.resolve(at)
  // בביאור אין תמונות: היא נכנסת אחרי הציון שלו
  for (let d = $at.depth; d > 0; d--) if ($at.node(d).type.name === 'note') $at = state.doc.resolve($at.after(d))
  if (!$at.parent.inlineContent) $at = TextSelection.near($at, -1).$from
  const room = roomFor(meta, {}),
    limit = Math.max(5, lineRoom(view, $at.pos, meta))
  let pos = $at.pos
  for (const { attrs } of nodes) {
    const a = { ...attrs, wrap: 'inline', anchor: 'para' },
      size = naturalMm(a)
    // לציור כבר נקבע רוחב לפי המידות שלו
    if (a.shape) a.width = Math.min(a.width, (limit / room.w) * 100)
    else if (size.w) {
      const fit = fitSize(size, a, ImageFigure.ratio(a) || 1, { w: limit, h: room.h })
      a.width = (fit.width * limit) / room.w
    }
    tr.insert(pos++, inlineNode(a, meta))
  }
  return tr.setSelection(NodeSelection.create(tr.doc, pos - 1)).setMeta('closeHistory$', true)
}
