// @ts-check
// המקום של הסרגל הצף: מעל הטקסט המסומן או מתחתיו, בצד שהעכבר קרוב אליו, ואף פעם לא על הטקסט עצמו.
/** @typedef {{ left: number, top: number, right: number, bottom: number }} Box */
/** @typedef {{ x: number, y: number }} Point */
/** @typedef {{ w: number, h: number }} Size */

const EDGE = 4
const GAP = 8
const ONE_LINE = 60 // עד כאן הבחירה היא שורה או שתיים, והסרגל מעליהן כמו ב־Word

/** מסגרת החלק הנראה של הבחירה @param {any} view @param {number} floor קצה הסרגל הראשי @returns {Box | null} */
export function selectionBox(view, floor) {
  const cells = view.dom.querySelectorAll('.selectedCell'),
    range = getSelection()?.rangeCount ? getSelection().getRangeAt(0) : null,
    rects = cells.length ? [...cells].map(cell => cell.getBoundingClientRect()) : [...(range?.getClientRects() || [])]
  const seen = rects.filter(r => r.width && r.height && r.bottom > floor && r.top < innerHeight)
  if (!seen.length) return null
  return {
    left: Math.min(...seen.map(r => r.left)),
    top: Math.min(...seen.map(r => r.top)),
    right: Math.max(...seen.map(r => r.right)),
    bottom: Math.max(...seen.map(r => r.bottom))
  }
}

const across = (x, w) => Math.max(EDGE, Math.min(x, innerWidth - EDGE - w))

/** ליד הבחירה. null – אין מקום בלי להסתיר אותה
 * @param {Box} box @param {Point} point @param {Size} size @param {number} floor */
export function besideSelection(box, point, { w, h }, floor) {
  const above = box.top - GAP - h,
    below = box.bottom + GAP,
    up = above >= floor,
    down = below + h <= innerHeight - EDGE
  if (!up && !down) return null
  const preferUp = point.y - box.top <= box.bottom - point.y + ONE_LINE
  return { left: across(point.x - w / 2, w), top: up && (preferUp || !down) ? above : below }
}

/** מעל תפריט הלחיצה הימנית, מתחתיו או לצידו – המקום הראשון שלא מסתיר את הבחירה. null – אין מקום
 * @param {Box} menu @param {Box | null} box @param {Size} size */
export function besideMenu(menu, box, { w, h }) {
  const left = across(menu.right - w, w),
    side = menu.left - GAP - w >= EDGE ? menu.left - GAP - w : menu.right + GAP,
    above = top => top - GAP - h
  const spots = [
    { left, top: above(menu.top) },
    ...(box ? [{ left, top: above(Math.min(menu.top, box.top)) }] : []),
    { left, top: menu.bottom + GAP },
    ...(box ? [above(box.top), box.bottom + GAP].map(top => ({ left: side, top })) : [])
  ].filter(at => at.top >= EDGE && at.top + h <= innerHeight - EDGE && at.left + w <= innerWidth - EDGE)
  const covers = at =>
    box && at.left < box.right && at.left + w > box.left && at.top < box.bottom && at.top + h > box.top
  return spots.find(at => !covers(at)) || spots[0] || null
}

/** @param {Point} point @param {Box} box המרחק מהעכבר אל הסרגל; אפס בתוכו */
export const distance = (point, box) =>
  Math.hypot(Math.max(box.left - point.x, 0, point.x - box.right), Math.max(box.top - point.y, 0, point.y - box.bottom))
