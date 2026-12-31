// הערכת העמודים בטורים – מדויקת (ניסיוני; הגדרות › למפתחים, prefs.colEstimate): כל עמוד שהעימוד מחשב נבדק מיד בבלוק
// טורים קטן משלו – עותק של התוכן של העמוד, באותו רוחב ובאותם טורים כמו בדפי הכתיבה – והגובה שלו נמדד ישירות.
// אם הוא גבוה מהמקום שנשאר אחרי הביאורים, העמוד מחושב שוב עם פחות מקום, מיד (pagewrite.js). כך אין צורך במרווח
// הביטחון (measure.js colPen) ובסבבי התיקון אחרי הציור (render.js colFix), שבכל אחד מהם עימוד מלא נוסף.
// עמוד אחד = עותק קטן ופריסה אחת שלו (אלפיות שנייה), בלי לגעת בדפי הכתיבה עצמם.
import { userPrefs } from '../../../ctx/prefs.js'
import { el } from '../../../util.js'
import { NotesAcc } from './notesacc.js'

const BLOCK = /^(P|H[1-6]|LI|BLOCKQUOTE|PRE)$/

export const exactCols = () => userPrefs.prefs?.colEstimate === 'exact'

// רוחב התוכן של העורך (בלי ריפוד, בלי זום)
function contentWidth(dom) {
  const cs = getComputedStyle(dom)
  return dom.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0)
}

// הבלוק הראשון / האחרון בעותק (פסקה בתוך רשימה – הפסקה עצמה)
function edgeBlock(frag, last) {
  let e = last ? frag.lastElementChild : frag.firstElementChild
  while (e && !BLOCK.test(e.tagName) && (last ? e.lastElementChild : e.firstElementChild))
    e = last ? e.lastElementChild : e.firstElementChild
  return e
}

const NEAR_FULL = 2 // שורות: עמוד שנשאר בו יותר מזה לא יגלוש

// הערות בטורים מוערכות עם מרווח לאיזון (notesacc.js headFor); כמה ממנו נשאר פנוי תלוי במספר השורות שמתחלקות בין הטורים
function balanceSpare(page, heights) {
  const { cols, lh } = heights
  const acc = new NotesAcc(heights)
  const lines = new Map()
  for (const n of page.notes) {
    const whole = !n.from && n.count == null
    lines.set(n.sys, (lines.get(n.sys) || 0) + (whole ? acc.lines(n) : 0))
  }
  let spare = 0
  for (const [sys, count] of lines) {
    const c = cols?.get(sys) || 1
    spare += lh * ((count + c - 1) / c - Math.ceil(count / c))
  }
  return spare
}

/** כמה העמוד יגלוש אחרי הציור; 0 או שלילי – נכנס */
export function sureOver(pw, ctx, from, page) {
  // טבלה שנחתכת בין עמודים לא נמדדת נכון בעותק, והיא נשארת לתיקון שאחרי הציור
  let table = false
  ctx.doc.nodesBetween(from, page.brk?.pos ?? ctx.doc.content.size, n => {
    table ||= n.type.name === 'table'
    return !table && !n.isTextblock
  })
  if (table) return 0
  const left = ctx.g.contentH - (page.endY - page.y0) - page.est - (page.headH || 0) - (page.endH || 0)
  if (left > NEAR_FULL * ctx.colLh) return 0
  return exactOver(pw, ctx, from, page, false) - balanceSpare(page, ctx.heights)
}

/**
 * כמה פיקסלים (CSS, בלי זום) התוכן של העמוד חורג מהמקום שלו; 0 או שלילי – נכנס.
 * from – תחילת העמוד במסמך; page – העמוד שחושב (measure.js onePage); aligned – אחרי "יישור טורים"
 */
export function exactOver(pw, ctx, from, page, aligned) {
  const to = page.brk ? page.brk.pos : ctx.doc.content.size
  if (to <= from || page.brk?.blank) return 0
  const view = ctx.view
  if (!pw.exactHost) pw.exactHost = el('div', { class: 'pl-sheets-build', 'aria-hidden': 'true' })
  const host = pw.exactHost
  if (!host.isConnected) document.body.append(host)
  const $from = ctx.doc.resolve(from),
    $to = ctx.doc.resolve(to)
  const a = view.domAtPos(from),
    b = view.domAtPos(to)
  const range = document.createRange()
  range.setStart(a.node, a.offset)
  range.setEnd(b.node, b.offset)
  const frag = range.cloneContents()
  // גבולות העמודים הקודמים (במצב מדידה הם מחוץ לזרימה) – לא חלק מהתוכן
  for (const w of frag.querySelectorAll('.pw-w, .pw-cspc')) w.remove()
  // המשך פסקה מהעמוד הקודם: בלי הזחה ובלי רווח מעל; פסקה שנחתכת: השורה האחרונה מיושרת לשני הצדדים, ובלי
  // יישור טורים – אחריה השורה הנסתרת שדפי הכתיבה מוסיפים לפני הגבול (render.js)
  if ($from.parent.isTextblock && from > $from.start()) {
    const e = edgeBlock(frag, false)
    if (e) {
      Object.assign(e.style, { textIndent: '0', marginTop: '0' })
      // הזחת שורה שנייה: בדפי הכתיבה השורה השנייה בעמוד היא שורה באמצע הפסקה, בלי הזחה (כמו בעותק להדפסה)
      e.classList.remove('smart-indent')
    }
  }
  if ($to.parent.isTextblock && to < $to.end()) {
    const e = edgeBlock(frag, true)
    if (e) {
      e.style.marginBottom = '0'
      if (getComputedStyle(view.nodeDOM($to.before()) || view.dom).textAlign === 'justify')
        e.style.textAlignLast = 'justify'
      if (!aligned) e.append(el('span', { class: 'pw-cspc' }))
    }
  }
  if (!ctx.exactFlow) {
    // אותו רוחב ואותם משתנים כמו דפי הכתיבה; הטורים – כמו בעותק להדפסה (pagewrite/cols.js colsCss), אבל בלי
    // הכללים של "יישור טורים" (colbal.js – הם רק לתצוגה): העימוד לא תלוי ביישור, והתצוגה הרגילה היא הזהירה יותר
    const flow = view.dom.cloneNode(false)
    flow.removeAttribute('contenteditable')
    flow.removeAttribute('id')
    flow.classList.add('pw-pane-cols')
    Object.assign(flow.style, {
      position: 'absolute',
      top: '0',
      margin: '0',
      minHeight: '0',
      height: 'auto',
      boxSizing: 'content-box',
      paddingLeft: '0',
      paddingRight: '0',
      width: contentWidth(view.dom) + 'px'
    })
    const box = el('div', {}, flow)
    for (const v of ['--pw-w', '--pw-top', '--pw-bottom', '--pw-room', '--pw-in', '--pw-out'])
      box.style.setProperty(v, pw.paper.style.getPropertyValue(v))
    host.replaceChildren(box)
    ctx.exactFlow = flow
  }
  const flow = ctx.exactFlow
  flow.replaceChildren(frag)
  const need = flow.getBoundingClientRect().height
  const allowed = ctx.g.contentH - (page.headH || 0) - (page.est || 0) - (page.endH || 0)
  return need - allowed
}
