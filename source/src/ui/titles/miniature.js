// @ts-check
// עמוד מוקטן של דף שער: אותו אלמנט, אותם סגנונות ואותו ציור כמו בעמוד עצמו (doc/schema.js, layout/decor/title.js)
import { DOMSerializer } from 'prosemirror-model'
import { docState } from '../../ctx/doc.js'
import { docCSS } from '../../doc/docstyles.js'
import { schema } from '../../doc/schema.js'
import { dressTitle, titleRoom } from '../../layout/decor/title.js'
import { MM, el } from '../../util.js'

/** הסגנונות של החיבור, לעמודים שבחלון */
export const miniatureStyle = () => el('style', {}, docCSS(docState.meta, '.tg-page'))

/** מידות העמוד המוקטן ברוחב הזה @param {number} width @param {{ w: number, h: number }} page */
export function miniatureSize(width, { w, h }) {
  return { width: width + 'px', height: Math.round((width * h) / w) + 'px' }
}

/** @param {{ look: string, art?: any, lines: readonly import('prosemirror-model').Node[] }} title @param {number} width בפיקסלים
 * @param {any} P הדף והשוליים (doc/sections.js pageAt)
 * @returns {{ el: HTMLElement, fits: () => boolean }} fits – הטקסט נכנס בעמוד (אחרי שהאלמנט במסמך) */
export function miniature({ look, art = null, lines }, width, P) {
  const room = titleRoom(P),
    node = schema.nodes.title_page.create({ look, art }, lines),
    section = /** @type {HTMLElement} */ (DOMSerializer.fromSchema(schema).serializeNode(node))
  if (art) dressTitle(section, art, room)
  Object.assign(section.style, {
    ...{ position: 'absolute', top: P.top * MM + 'px', left: P.outer * MM + 'px' },
    ...{ width: room.w + 'px', minHeight: room.h + 'px' }
  })
  // בלי מזהים: החיפוש של בלוק לפי המזהה שלו לא ימצא את ההעתק
  for (const p of section.querySelectorAll('[data-bid]')) p.removeAttribute('data-bid')
  const page = el(
    'div',
    {
      class: 'page pv tg-page',
      style: { width: P.w * MM + 'px', height: P.h * MM + 'px', transform: `scale(${width / (P.w * MM)})` }
    },
    section
  )
  return {
    el: el('div', { class: 'tg-mini', 'aria-hidden': 'true', style: miniatureSize(width, P) }, page),
    fits: () => section.offsetHeight <= room.h + 2
  }
}
