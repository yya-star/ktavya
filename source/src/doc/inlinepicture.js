// @ts-check
// תמונה בתוך שורה של טקסט או בתא של טבלה (inline_image): הצומת בסכמה וה־HTML שלו.
// המראה, החיתוך והסיבוב הם של תמונה רגילה (editor/figure.js, editor/picturefx.js). הרוחב נשמר במ״מ, כי בתוך שורה או תא
// אין רוחב טור שאפשר למדוד לפיו. ההמרה בין שתי הצורות – editor/pictureplace.js.
import { ImageFigure } from '../editor/figure.js'
import { cleanPicture, describe, PICTURE_DEFAULTS, pictureBox, usedLook } from '../editor/picturefx.js'
import { late } from './lateattrs.js'
import { placeLook } from './placelook.js'

/** @param {any} node */
export const isInlinePicture = node => node?.type.name === 'inline_image'
/** תמונה, בשורה משלה או בתוך הטקסט @param {any} node */
export const isPicture = node => node?.type.name === 'image' || isInlinePicture(node)

const LATE = { cropT: 0, cropR: 0, cropB: 0, cropL: 0, ...PICTURE_DEFAULTS, place: null, drawn: null }
const NAMES = ['src', 'w', 'natW', 'natH', ...Object.keys(LATE)]
/** רק המאפיינים של תמונה בתוך השורה @param {any} a */
export const inlinePictureAttrs = a =>
  Object.fromEntries(NAMES.filter(name => a[name] !== undefined).map(name => [name, a[name]]))

const width = w => Math.max(1, Math.min(1000, Number(w) || 40))

// פסקה (p) לא יכולה להכיל div, ולכן כל התיבות של התמונה הן span
/** @param {any} spec @returns {any} */
function asSpans(spec) {
  if (!Array.isArray(spec)) return spec
  const [tag, attrs, ...content] = spec
  if (tag !== 'div') return spec
  return ['span', { ...attrs, style: 'display:block;' + (attrs.style || '') }, ...content.map(asSpans)]
}

/** @param {any} a @returns {any} DOMOutputSpec */
function pictureSpec(a) {
  const w = width(a.w),
    ratio = ImageFigure.ratio(a),
    look = usedLook(a),
    alt = a.alt || describe(a),
    placed = placeLook(a.place) // גלישה שנקבעה במסמך Word
  /** @type {Record<string, string>} */
  const attrs = { class: 'inpic' + placed.cls, 'data-w': String(w), ...ImageFigure.sizeData(a) }
  if (look) attrs['data-pic'] = JSON.stringify(look)
  const made = ratio
    ? pictureBox(a, w, ratio, style => ['img', { src: a.src, alt, style: css(ImageFigure.cropStyle(a), style), draggable: 'false' }], 'mm') // prettier-ignore
    : { width: w + 'mm', box: ['img', { src: a.src, alt, style: 'width:100%;height:auto', draggable: 'false' }] }
  attrs.style = `display:inline-block;position:relative;box-sizing:border-box;max-width:100%;text-indent:0;line-height:0;vertical-align:baseline;width:${made.width}${placed.style}`
  return ['span', attrs, asSpans(made.box)]
}
const css = (...list) => list.filter(Boolean).join(';')

/** @param {HTMLElement} dom */
function parse(dom) {
  const src = dom.querySelector('img')?.getAttribute('src')
  if (!src) return false
  let look = {}
  try {
    look = cleanPicture(JSON.parse(dom.dataset.pic || '{}'))
  } catch {}
  return { src, w: width(dom.dataset.w), ...ImageFigure.parseSize(dom), ...look }
}

export const INLINE_PICTURE = {
  inline: true,
  group: 'inline',
  atom: true,
  draggable: true,
  attrs: {
    src: { default: '' },
    w: { default: 40 },
    natW: { default: null },
    natH: { default: null },
    ...late('inline_image', Object.fromEntries(Object.entries(LATE).map(([k, v]) => [k, { default: v }])))
  },
  parseDOM: [{ tag: 'span.inpic', getAttrs: parse }],
  /** @param {any} node */
  toDOM: node => pictureSpec(node.attrs)
}
