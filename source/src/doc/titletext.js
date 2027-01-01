// @ts-check
// הפסקאות של תבנית שער: שם הספר, המחבר והשנה במקומם, והגדלים מותאמים לדף ולמקום שהמסגרת משאירה
import { titlePlan } from '../shared/ornaments/titleart.js'
import { INK } from '../shared/ornaments/svg.js'
import { newId } from '../util.js'
import { formatEdges } from './paraborders.js'
import { schema } from './schema.js'
import { TEXTS } from './titletemplates.js'

export const NO_TITLE = 'שם הספר'
const NO_AUTHOR = 'שם המחבר'
const WIDE = 90 // מ״מ: רוחב הטקסט שהגדלים בתבניות נקבעו לפיו
const MM_PER_PT = 25.4 / 72
const LETTER = 0.5 // הרוחב הממוצע של אות, כחלק מהגודל
const RULE = { style: 'single', width: 1.5, space: 14 }

/** @typedef {{ title?: string, author?: string, year: string }} BookNames */

/** @param {string} text @param {BookNames} names */
const fill = (text, { title, author, year }) =>
  text
    .replace('{title}', title || NO_TITLE)
    .replace('{author}', author || NO_AUTHOR)
    .replace('{year}', year)

/** @param {import('./titletemplates.js').TitleTemplate} tpl @param {BookNames} names
 * @param {{ w: number, h: number }} room שטח הטקסט של העמוד במ״מ
 * @returns {{ lines: import('prosemirror-model').Node[], pick: number }} pick – השורה הראשונה שיש להשלים */
export function titleText(tpl, names, room) {
  const { inset, color } = titlePlan({ look: tpl.look, art: tpl.art }, room, 1),
    wide = Math.max(20, room.w - 2 * inset.side),
    high = Math.max(20, room.h - inset.top - inset.bottom),
    lines = (TEXTS[tpl.text] || TEXTS.blank).map(([text, size, look = {}]) => ({
      text: fill(text, names),
      size,
      look
    })),
    /** שם ארוך: קודם קטן יותר, ורק אחר כך בשתי שורות (wrap – קודם בשתי שורות). מילה אחת תמיד נכנסת בשורה */
    fit = ({ text, size, look }, now) => {
      if (size < 20) return now
      const sizeFor = letters => (wide * 0.86) / (Math.max(1, letters) * LETTER * MM_PER_PT),
        word = Math.max(...text.split(' ').map(w => w.length))
      return Math.min(now, sizeFor(word), Math.max(sizeFor(text.length), now * (look.wrap ? 0.8 : 0.62)))
    }
  let k = Math.min(1.45, Math.max(0.6, wide / WIDE)),
    sizes = lines.map(l => fit(l, l.size * k))
  const height = () =>
    lines.reduce((sum, l, i) => {
      const rows = Math.max(1, Math.ceil((l.text.length * LETTER * sizes[i] * MM_PER_PT) / wide))
      return (
        sum +
        (rows * sizes[i] * lineOf(l) + ((l.look.before || 0) + (l.look.end ? 16 : l.look.after || 0)) * k) * MM_PER_PT
      )
    }, 0)
  for (; height() > high * 0.92 && k > 0.4; sizes = lines.map(l => fit(l, l.size * k))) k *= 0.94
  const pick = lines.findIndex(l => /…|^שם /.test(l.text))
  return {
    pick: Math.max(0, pick),
    lines: lines.map(({ text, look }, i) => {
      const last = i === lines.length - 1,
        node = text ? schema.text(text, look.bold ? [schema.marks.bold.create()] : []) : null
      return schema.nodes.paragraph.create(
        {
          id: newId(),
          align: look.align || 'center',
          lastCenter: look.align === 'justify' ? false : null,
          size: Math.max(7, Math.round(sizes[i] * 2) / 2),
          // לפחות, ולא מכפיל: המכפיל של פסקה הוא לפי גודל הסגנון, ושם גדול היה עולה על השורה שמעליו
          lineMin: Math.round(sizes[i] * lineOf({ size: sizes[i], look })),
          firstIndent: 0,
          spaceBefore: Math.round((look.before || 0) * k),
          spaceAfter: last ? 0 : Math.round((look.end ? 16 : look.after || 0) * k),
          // הקבוצה נשארת יחד: בשער פרוש המקום הפנוי מתחלק רק בין הקבוצות
          keepNext: last || look.end ? null : true,
          track: look.track || null,
          edges: look.rule ? formatEdges({ [look.rule]: { ...RULE, color: color || INK } }) : null
        },
        node
      )
    })
  }
}
/** שם גדול עומד בשורות צפופות יותר @param {{ size: number, look: import('./titletemplates.js').LineLook }} line */
const lineOf = ({ size, look }) => look.lh || (size > 30 ? 1.2 : 1.3)
