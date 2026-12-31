// @ts-check
// מקום לכותרת ולמספר העמוד בתוך מסגרת מעוטרת: המסגרת רחבה, ובהגדרות הרגילות היא עוברת בדיוק על המספר. נקבע פעם אחת, כשבוחרים
// את המסגרת, בשדות הרגילים של העמוד – ולכן נכון גם בעימוד הספר וגם ב־Word, וחיבור קיים לא משתנה
import { NUM_H, bookFoot, bookHead, hasHead, hfEdges } from './hfedges.js'
import { isOrnament } from './pagedecor.js'

const MM_PER_PT = 25.4 / 72
const AIR = 1.5 // מ״מ בין המסגרת למספר, ובין המספר לטקסט
const tenth = v => Math.ceil(v * 10) / 10

/** @param {any} meta @param {import('./pagedecor.js').Border | null} border */
export function clearBorder(meta, border) {
  if (!border || !isOrnament(border.style) || border.from !== 'page') return
  const P = meta.layout.page,
    print = meta.settings.printLayout === true,
    now = print ? hfEdges(P) : { head: bookHead(P), foot: bookFoot(P) },
    /** @param {'t' | 'b'} side */
    inside = side => tenth((border.dist[side] + border.width) * MM_PER_PT + AIR),
    head = hasHead(P, 'top') ? Math.max(now.head, inside('t')) : now.head,
    foot = hasHead(P, 'bottom') ? Math.max(now.foot, inside('b')) : now.foot
  if (head === now.head && foot === now.foot) return
  Object.assign(P, { headerEdge: head, footerEdge: foot, edgesOwn: true })
  // כשאין די מקום בין המסגרת לטקסט, הטקסט הוא שזז
  if (head > now.head) P.top = Math.max(P.top, tenth(head + NUM_H + AIR))
  if (foot > now.foot) P.bottom = Math.max(P.bottom, tenth(foot + NUM_H + AIR))
}
