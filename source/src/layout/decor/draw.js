// @ts-check
// הרקע של עמוד אחד: צבע, סימן מים וגבולות, כשכבה מאחורי הטקסט. אותה שכבה בכל מקום שבו יש עמוד: דפי הכתיבה,
// חלונית העימוד (בכל המנועים), התצוגה המקדימה וההדפסה. היא מוחלטת במיקומה, ולכן לא משפיעה על העימוד
import { borderOn, decorOf, markWidth, picMarkSize, textMarkSize } from '../../doc/pagedecor.js'
import { borderSvg } from './border.js'

/** מידות העמוד בפיקסלים: w ו־h – הדף; top, right, bottom, left – המרחק של הטקסט מקצות הדף;
 * headTop, footBottom – המרחק של הכותרת העליונה והתחתונה מהקצה, או של הטקסט כשאין כותרת
 * @typedef {{ w: number, h: number, top: number, right: number, bottom: number, left: number,
 *   headTop: number, footBottom: number }} PageBox */

const px = v => Math.round(v * 100) / 100 + 'px'
const div = cls => {
  const e = document.createElement('div')
  e.className = cls
  return e
}

/** @param {import('../../doc/pagedecor.js').TextMark | import('../../doc/pagedecor.js').PicMark} mark @param {PageBox} box */
function markEl(mark, box) {
  const cw = box.w - box.left - box.right,
    ch = box.h - box.top - box.bottom,
    middle = { left: px(box.left + cw / 2), top: px(box.top + ch / 2) }
  if (mark.kind === 'pic') {
    const img = document.createElement('img'),
      { w, h } = picMarkSize(mark, cw, ch, 1)
    img.className = 'pgd-pic' + (mark.wash ? ' wash' : '')
    img.alt = ''
    img.src = mark.src
    Object.assign(img.style, { ...middle, width: px(w), height: px(h) })
    return img
  }
  // הטקסט ב־CSS ולא בתוך העמוד: חיפוש, העתקה ובדיקות של תוכן העמוד לא רואים אותו
  const e = div('pgd-text' + (mark.slant ? ' slant' : '') + (mark.soft ? ' soft' : '')),
    { font } = textMarkSize(mark, markWidth, cw, ch, 96 / 72)
  e.dataset.text = mark.text
  Object.assign(e.style, {
    ...middle,
    color: mark.color,
    fontSize: px(font),
    fontFamily: '"' + mark.font + '","Frank Ruhl Libre",serif'
  })
  return e
}

/** מספר לכל הגדרה, במקום להשוות אותה עצמה (יש בה תמונה) @type {WeakMap<object, number>} */
const ids = new WeakMap()
let count = 0
/** מה מצויר בכל שכבה, כדי לא להחליף שכבה זהה @type {WeakMap<Element, string>} */
const keys = new WeakMap()
/** עמודים רבים באותן מידות – אותה שכבה, משוכפלת @type {{ key: string, el: HTMLElement | null }} */
let last = { key: '', el: null }

/** שכבת הרקע של העמוד index (מ־0), או null כשאין מה לצייר @param {any} meta @param {number} index @param {PageBox} box */
export function pageDecor(meta, index, box) {
  const d = decorOf(meta)
  const bordered = borderOn(d.border, index)
  if (!d.mark && !d.color && !bordered) return null
  if (!ids.has(d)) ids.set(d, ++count)
  const key = JSON.stringify([ids.get(d), bordered, box])
  if (last.key !== key) {
    const el = div('pgdecor')
    el.setAttribute('aria-hidden', 'true')
    if (d.color) {
      const bg = div('pgd-bg' + (d.color.print ? ' prints' : ''))
      bg.style.backgroundColor = d.color.c
      el.append(bg)
    }
    if (d.mark) el.append(markEl(d.mark, box))
    if (bordered && d.border) {
      const frame = div('pgd-border')
      frame.innerHTML = borderSvg(d.border, box)
      el.append(frame)
    }
    Object.assign(el.style, { width: px(box.w), height: px(box.h) })
    last = { key, el }
  }
  const copy = /** @type {HTMLElement} */ (last.el?.cloneNode(true))
  keys.set(copy, key)
  return copy
}

/** מחליף את שכבת הרקע של עמוד @param {HTMLElement} page @param {HTMLElement | null} layer */
export function putDecor(page, layer) {
  const old = page.querySelector(':scope > .pgdecor')
  if (old && layer && keys.get(old) === keys.get(layer)) return
  old?.remove()
  page.classList.toggle('has-decor', !!layer)
  if (layer) page.prepend(layer)
}
