// רווח ריק מעל ההערות, בדפי הכתיבה בטור אחד: גובה ההערות מוערך עם מרווח לאיזון הטורים שלהן (notesacc.js headFor),
// ולכן עמוד נראה מלא כשחסרות בו עוד שורה או שתיים. כאן הטורים מאוזנים בחישוב, בלי למדוד בדפדפן, והעמוד מחושב שוב עם
// המקום שהתפנה
import { NotesAcc } from './notesacc.js'
import { printLayoutOn } from '../printlayout.js'

const BLANK = 1.5 // שורות: עד כאן העמוד נשאר כמו שהוא
const HOLE = 2 // שורות: רווח גדול מזה מצדיק שכמה הערות ימשיכו בעמוד הבא (manynotes.js)
const LEAST = 2 // פיקסלים: מרווח קטן מזה לא יכול להוסיף שורה
const TRIES = 3
const OVER = 0.5 // פיקסלים: גלישה קטנה מזו לא נראית (render.js colFix)
const SAME = 0.6 // פיקסלים: הפרש של עיגול

/** הגובה של הערות שלמות בטורים מאוזנים, שורה אחר שורה כמו בדפדפן; הריפוד של הערה נחלק בין ראשה לסופה
 * @param {number[]} lines @param {number} cols @param {number} lh @param {number} pad */
export function balanced(lines, cols, lh, pad) {
  const edge = pad / 2
  const fits = height => {
    let col = 0,
      y = 0
    for (const count of lines)
      for (let left = count, top = edge; left;) {
        if (y + top + left * lh + edge <= height + SAME) {
          y += top + left * lh + edge
          break
        }
        const here = Math.max(0, Math.min(left - 1, Math.floor((height - y - top + SAME) / lh)))
        if (++col >= cols) return false
        if (here) top = 0
        left -= here
        y = 0
      }
    return true
  }
  // הטור הגבוה נגמר תמיד בסוף שורה, עם הריפוד של ההערות שבו
  const all = lines.reduce((a, b) => a + b, 0)
  for (let n = Math.ceil(all / cols); n < all; n++)
    for (let k = 1; k <= lines.length * 2; k++) if (fits(n * lh + k * edge)) return n * lh + k * edge
  return all * lh + lines.length * pad
}

/** הגובה של הערות העמוד, או null כשהשורות שלהן לא שוות ואי אפשר לחשב אותו */
export function notesRoom(page, heights) {
  const { lh, rowPad } = heights,
    acc = new NotesAcc(heights),
    systems = new Map()
  for (const n of page.notes) systems.set(n.sys, [...(systems.get(n.sys) || []), n])
  let sum = heights.pad
  for (const [sys, list] of systems) {
    const cols = heights.cols.get(sys) || 1
    sum += heights.head.get(sys) || 0
    // חלק של הערה עומד לכל רוחב העמוד בטורים משלו, וההערות השלמות שלפניו ואחריו מאוזנות לבדן
    let run = []
    const close = () => {
      if (run.length) sum += balanced(run, cols, lh, rowPad)
      run = []
    }
    for (const n of list) {
      if (cols < 2 || n.from || n.count != null) {
        close()
        sum += acc.itemH(n)
        continue
      }
      const count = acc.lines(n)
      if (Math.abs(heights.row.get(n.id) - rowPad - count * lh) > SAME) return null
      run.push(count)
    }
    close()
  }
  return sum
}

/** @param {any} pw @param {any} ctx @param {any} state תחילת העמוד @param {{ page: any, next: any }} got */
export function fillBlank(pw, ctx, state, got) {
  const { page } = got,
    { brk } = page,
    { heights } = ctx
  if (brk?.forced || brk?.blank || brk?.kind === 'endpage' || pw.sized?.length || !heights.lh || !heights.cols?.size)
    return got
  // עמוד שגלש אחרי הציור (render.js colFix) חושב עם פחות מקום, ולא ממלאים אותו שוב
  if (pw.capCut?.get(ctx.k)) return got
  const roomOf = p => (p.notes.length ? notesRoom(p, heights) : 0),
    free = p => {
      const notes = roomOf(p)
      return notes == null ? null : ctx.g.contentH - (p.headH || 0) - (p.endY - p.y0) - (p.endH || 0) - notes
    }
  // extra – המקום שהתפנה, blank – הרווח שהעמוד החדש צריך להקטין
  const refill = (got, blank, extra, least) => {
    // ההערות שנוספות מוערכות גם הן, ולכן העמוד יכול לצאת ארוך מדי: שוב, עם פחות מקום
    for (let t = 0, room = extra; t < TRIES && room >= least; t++) {
      ctx.cap = -room
      const more = pw.onePage(ctx, state),
        left = free(more.page)
      ctx.cap = undefined
      if (left == null) break
      if (left >= 0) return left < blank - 1 ? more : got
      room += left - 0.5
    }
    return got
  }
  const several = (got, blank, extra) => {
    if (!printLayoutOn()) return got
    ctx.many = true
    const more = refill(got, blank, extra, 0)
    ctx.many = false
    return more
  }
  const blank = free(page)
  if (blank == null) return got
  // ההערכה נמוכה מהאמת בפיקסל או שניים: עם פחות מקום כבר עכשיו, כדי שהעמוד לא יגלוש בציור ויגרור עימוד חוזר של הכול
  if (blank < -OVER) {
    const less = refill(got, Infinity, blank - 1, -Infinity)
    // שורה אחת שההערות שלה ארוכות מעמוד שלם
    return less === got ? several(got, Infinity, 0) : less
  }
  ctx.bodyLine ||= pw.bodyLh(ctx.view.dom) / ctx.ratio
  if (!brk || blank <= ctx.bodyLine * BLANK) return got
  const extra = Math.max(0, page.est - roomOf(page)),
    best = refill(got, blank, extra, LEAST),
    still = free(best.page) ?? 0
  return still > ctx.bodyLine * HOLE ? several(best, still, extra) : best
}
