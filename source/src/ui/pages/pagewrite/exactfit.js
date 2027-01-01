// הערכת העמודים בטורים – מדויקת (ניסיוני; הגדרות › למפתחים, prefs.colEstimate): כל עמוד שהעימוד מחשב נבדק מיד בבלוק
// טורים קטן משלו – עותק של התוכן של העמוד, באותו רוחב ובאותם טורים כמו בדפי הכתיבה – והגובה שלו נמדד ישירות.
// אם הוא גבוה מהמקום שנשאר אחרי הביאורים, העמוד מחושב שוב עם פחות מקום, מיד (pagewrite.js). כך אין צורך במרווח
// הביטחון (measure.js colPen) ובסבבי התיקון אחרי הציור (render.js colFix), שבכל אחד מהם עימוד מלא נוסף.
// עמוד אחד = עותק קטן ופריסה אחת שלו (אלפיות שנייה), בלי לגעת בדפי הכתיבה עצמם.
import { docState } from '../../../ctx/doc.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { el } from '../../../util.js'
import { NotesAcc } from './notesacc.js'
import { MM, lineOf } from './shared.js'

const BLOCK = /^(P|H[1-6]|LI|BLOCKQUOTE|PRE)$/

export const exactCols = () => userPrefs.prefs?.colEstimate === 'exact'

// רוחב התוכן של העורך (בלי ריפוד, בלי זום)
function contentWidth(dom, ratio) {
  const cs = getComputedStyle(dom),
    sides = ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth']
  return dom.getBoundingClientRect().width / ratio - sides.reduce((a, k) => a + (parseFloat(cs[k]) || 0), 0)
}

// פסקה שנחתכת בגבול עמוד: גובה השורה עובר לטקסט שבה, כמו בדפי הכתיבה (render.js freeLine)
function lineInText(ctx, e, node) {
  // אותה פסקה נחתכת בכמה ניסיונות של אותו עמוד, והקריאה מהדפדפן מחשבת מחדש את העיצוב של העותק
  const known = (ctx.cutLines ||= new Map())
  if (!known.has(node)) known.set(node, lineOf(e, node))
  const line = known.get(node)
  if (!line) return
  const walker = document.createTreeWalker(e, NodeFilter.SHOW_TEXT),
    texts = []
  while (walker.nextNode()) texts.push(walker.currentNode)
  for (const t of texts) {
    const span = el('span', { style: { lineHeight: `max(${line.px}px, ${line.ratio}em)` } })
    t.replaceWith(span)
    span.append(t)
  }
  e.style.lineHeight = '0'
}

// הבלוק הראשון / האחרון בעותק (פסקה בתוך רשימה – הפסקה עצמה)
function edgeBlock(frag, last) {
  let e = last ? frag.lastElementChild : frag.firstElementChild
  while (e && !BLOCK.test(e.tagName) && (last ? e.lastElementChild : e.firstElementChild))
    e = last ? e.lastElementChild : e.firstElementChild
  return e
}

// גובה ההערות של העמוד. הערות בטורים מוערכות עם מרווח לאיזון (notesacc.js headFor), ולכן הן נמדדות בבלוק שלהן.
// הבלוק מוכן כאן, והגובה נקרא רק אחרי שגם הטקסט בעותק: כך הדפדפן מחשב את שניהם בפריסה אחת
function notesHeight(pw, ctx, page) {
  const { heights } = ctx
  if (!heights.cols.size || !page.notes.length) return () => page.est
  const known = (ctx.noteBlocks ||= new Map()),
    key = page.notes.map(n => [n.id, n.from, n.count, n.to].join()).join('|')
  if (known.has(key)) return () => known.get(key)
  const acc = new NotesAcc(heights),
    bySys = new Map(),
    rows = (ctx.noteRows ||= new Map())
  for (const n of page.notes) {
    if (!bySys.has(n.sys)) bySys.set(n.sys, [pw.buildHead(n.sys, docState.meta.settings || {})])
    const part = n.from || n.count != null
    if (!part && !rows.has(n.id)) rows.set(n.id, pw.buildRow(n, false).el)
    bySys.get(n.sys).push(part ? pw.clipEl(n, acc) : rows.get(n.id))
  }
  pw.mnotes.replaceChildren(...[...bySys].map(([s, list]) => el('div', { class: 'pw-sys', 'data-sys': s }, ...list)))
  return () => {
    known.set(key, pw.mnotes.getBoundingClientRect().height / ctx.ratio)
    return known.get(key)
  }
}

// טבלה שנחתכת בין עמודים לא נמדדת נכון בעותק, והיא נשארת לתיקון שאחרי הציור
function hasTable(ctx, from, page) {
  let table = false
  ctx.doc.nodesBetween(from, page.brk?.pos ?? ctx.doc.content.size, n => {
    table ||= n.type.name === 'table'
    return !table && !n.isTextblock
  })
  return table
}
/** כמה העמוד יגלוש אחרי הציור; שלילי – כמה נשאר בו ריק */
function overOf(pw, ctx, from, page) {
  // העמוד שנמדד אחרון עדיין בעותק
  if (ctx.measured?.page !== page) {
    const notes = notesHeight(pw, ctx, page)
    ctx.measured = { page, over: exactOver(pw, ctx, from, page) + notes() - page.est }
  }
  return ctx.measured.over
}

const isRun = e => !!e && !e.classList.contains('pw-span')

/** רצף הטורים שנגמר ב־last בעמוד שנמדד אחרון: לכל טור – ראשו, תחתיתו והפסקאות שמתחילות בו מתחת לראשו */
function columnsOf(ctx, last) {
  const { n, gap } = ctx.colInfo,
    box = ctx.exactFlow.getBoundingClientRect(),
    step = (box.width + gap * MM) / n,
    rtl = getComputedStyle(ctx.exactFlow).direction !== 'ltr',
    cols = Array.from({ length: n }, () => ({ top: Infinity, bottom: 0, starts: [] }))
  for (let e = last; isRun(e); e = e.previousElementSibling) {
    const walker = document.createTreeWalker(e, NodeFilter.SHOW_TEXT),
      range = document.createRange()
    let first = true
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      range.selectNodeContents(node)
      for (const r of range.getClientRects()) {
        if (r.width < 2 || r.height < 2) continue
        const x = (r.left + r.right) / 2,
          i = Math.floor((rtl ? box.right - x : x - box.left) / step),
          col = cols[Math.min(n - 1, Math.max(0, i))]
        col.top = Math.min(col.top, r.top)
        col.bottom = Math.max(col.bottom, r.bottom)
        if (first) col.starts.push({ e, top: r.top })
        first = false
      }
    }
  }
  for (const col of cols) col.starts = col.starts.filter(s => s.top > col.top + ctx.colLh / 2 && s.e.dataset.bid)
  return cols.filter(col => col.bottom)
}
const spread = cols => Math.max(...cols.map(c => c.bottom)) - Math.min(...cols.map(c => c.bottom))

/** ההפרש בין הטורים בתחתית העמוד שנמדד אחרון, בשורות */
function crooked(ctx) {
  const last = ctx.exactFlow.lastElementChild,
    cols = isRun(last) ? columnsOf(ctx, last) : []
  return cols.length < ctx.colInfo.n || spread(cols) < EVEN ? 0 : spread(cols) / ctx.colLh
}

const PAD_MAX = 1 // שורות: הרווח הנוסף הגדול ביותר לפני פסקה אחת
const EVEN = 0.75 // פיקסלים: הפרש שלא רואים

// שתי הדרכים ליישר את תחתית הטורים: רווח קטן לפני הפסקאות של הטור הקצר, או פחות רווח בין הפסקאות של הטור הארוך.
// הרווח הוא ריפוד ולא שוליים: שוליים מתמזגים עם השוליים של הפסקה הקודמת
function paddings(cols, lh) {
  const low = Math.max(...cols.map(c => c.bottom)),
    high = Math.min(...cols.map(c => c.bottom)),
    grow = [],
    shrink = []
  for (const { bottom, starts } of cols) {
    const more = (low - bottom) / starts.length,
      less = (bottom - high) / starts.length
    if (low - bottom > EVEN)
      grow.push(...(more <= lh * PAD_MAX ? starts.map(s => [s.e, 'paddingTop', paddingOf(s.e) + more]) : [null]))
    if (bottom - high > EVEN)
      shrink.push(
        ...(starts.length && starts.every(s => gapOver(s.e) >= less)
          ? starts.map(s => [s.e, 'marginTop', -less])
          : [null])
      )
  }
  return [grow, shrink].filter(list => list.length && !list.includes(null))
}
const paddingOf = e => parseFloat(getComputedStyle(e).paddingTop) || 0
// הרווח שלפני הפסקה, כשהוא בא מהפסקה שלפניה
const gapOver = e => {
  const prev = e.previousElementSibling ? parseFloat(getComputedStyle(e.previousElementSibling).marginBottom) || 0 : 0
  return prev >= (parseFloat(getComputedStyle(e).marginTop) || 0) ? prev : 0
}

/** הרווחים שמיישרים את הטורים בעמוד שנמדד אחרון: כללי עיצוב לפי מזהה הפסקה. הפרש שלא נסגר נשאר כמו שהוא
 * @param {any} ctx @param {number} room כמה העמוד יכול להתארך */
function straighten(ctx, room) {
  const out = [],
    flow = ctx.exactFlow,
    height = flow.getBoundingClientRect().height
  for (let e = flow.lastElementChild; e; e = e.previousElementSibling) {
    if (!isRun(e) || isRun(e.nextElementSibling)) continue
    const cols = columnsOf(ctx, e)
    if (cols.length < 2 || spread(cols) <= EVEN) continue
    // הרווחים נשארים בעותק, ולכן הוא כבר לא העמוד כפי שנמדד
    for (const c of copies(ctx)) if (c.flow === flow) c.key = ''
    for (const list of paddings(cols, ctx.colLh)) {
      const was = list.map(([p, key, px]) => {
        const old = p.style[key]
        p.style[key] = px + 'px'
        return old
      })
      if (spread(columnsOf(ctx, e)) < spread(cols) - 0.5 && flow.getBoundingClientRect().height <= height + room) {
        for (const [p, key, px] of list)
          out.push({ bid: p.dataset.bid, css: (key === 'marginTop' ? 'margin-top:' : 'padding-top:') + px.toFixed(2) })
        break
      }
      list.forEach(([p, key], i) => (p.style[key] = was[i]))
    }
  }
  return out
}

/** עמוד חדש מתחיל בלי מרווח הביטחון (measure.js colPen), כי settlePage בודקת אותו מיד @param {any} pw @param {any} ctx */
export const startCap = (pw, ctx) => (ctx.exact ? 0 : -pw.colPen(ctx))

// עמוד שגלש אחרי הציור: תיקון קטן משורה לא מקצר אותו, ולכן הוא גדל עד שהעמוד קצר יותר, ולא בעוד סבב של ציור
const SHORTER = 2 // פיקסלים
function shorten(pw, ctx, state, got, key, end) {
  const cap = ctx.cap,
    // אותו סוף, ואותן שורות של הערות
    same = page => page.brk?.pos === end && page.est === got.page.est
  let next = got
  while (same(next.page) && ctx.cap < cap + ctx.colLh / 4) {
    ctx.cap += SHORTER
    next = pw.onePage(ctx, state)
  }
  // גבול קבוע לא זז גם עם פחות מקום, וכשחסר הרבה הציור הבא יראה אם העמוד עוד גולש
  if (same(next.page)) {
    ctx.cap = cap
    return got
  }
  pw.capCut.set(key, ctx.cap)
  return next
}

// גובה השורה שעובר לטקסט (lineInText) חל בעותק גם על ציוני ההערות, ושורה עם ציון בפסקה שנחתכת גבוהה בו בכמה פיקסלים
// מבדפים. כאן העותק נמדד בלי זה: האם העמוד גולש באמת
function reallyOver(ctx, over) {
  const flow = ctx.exactFlow,
    height = () => flow.getBoundingClientRect().height / ctx.ratio,
    was = height()
  for (const e of flow.querySelectorAll('.nref span[style]')) e.style.lineHeight = ''
  return over + height() - was > 0.5
}

// העמוד שנבחר עדיין גולש. הוא מתקצר כבר כאן באותו תיקון שהיה מקבל אחרי הציור, וכך נחסך ציור נוסף של כל הדפים
function fitted(pw, ctx, state, best, key, even) {
  const end = best.page.brk.pos
  ctx.measured = null // העותק אולי כבר מיושר, או של עמוד אחר
  even(best.page)
  const { pads } = best.page
  ctx.cap = best.cap
  if (!reallyOver(ctx, best.over)) return best
  ctx.cap = best.cap + best.over + 1
  let next = pw.onePage(ctx, state)
  even(next.page)
  if (JSON.stringify(next.page.pads) !== JSON.stringify(pads)) return next
  const shorter = shorten(pw, ctx, state, next, key, end)
  if (shorter !== next) even(shorter.page)
  return shorter
}

const CROOKED = 0.2 // שורות: הפרש קטן מזה בין הטורים נשאר
const HOLE = 1.6 // ולכל היותר כך נשאר ריק מעל ההערות
const TRIES = 4
const FULL_LINE = 0.7 // גם שורה באות קטנה מאות הגוף

/**
 * העמוד שחושב (got), אחרי בדיקה שלו בבלוק טורים משלו: עמוד שיגלוש מתקצר, עמוד שנשאר בו מקום לעוד שורה מתמלא, ועמוד
 * שטור אחד בו קצר מהאחרים בשורה מוותר על השורה הזו, אם הרווח שנשאר קטן. התיקון נשמר ב־capCut לפי תחילת העמוד, ולכן
 * עמוד שלא השתנה לא נבדק שוב; גלישה שמתגלה רק אחרי הציור מתווספת לו (render.js colFix)
 * @param {any} pw @param {any} ctx @param {any} state מצב ההתחלה של העמוד @param {{ page: any, next: any }} got
 * @param {number} from @param {string} key
 * @param {{ end: number, pads: any[] } | null} stuck העמוד שגלש אחרי הציור
 */
export function settlePage(pw, ctx, state, got, from, key, stuck = null) {
  const open = page => page.brk && !page.brk.forced && page.brk.kind !== 'endpage'
  if (got.page.brk?.blank) return got
  if (hasTable(ctx, from, got.page)) {
    // העמוד לא נבדק כאן, ולכן הוא מחושב עם מרווח הביטחון
    if (pw.capCut.has(key)) return got
    ctx.cap = 0
    return pw.onePage(ctx, state)
  }
  const exact = docState.meta.settings?.colExact !== false
  // מיישר את הטורים של העמוד, ומחזיר את ההפרש שנשאר, בשורות. כשהיישור כבוי – רק הבדיקה, כדי שגבולות העמודים לא ישתנו
  const even = page => {
    const over = overOf(pw, ctx, from, page),
      pads = straighten(ctx, page.brk ? Math.max(0, -over) : Infinity)
    page.pads = exact ? pads : []
    return crooked(ctx)
  }
  if (pw.capCut.has(key)) {
    even(got.page)
    got.page.cap = ctx.cap
    // הרווחים של היישור השתנו: אולי זה מספיק, והציור יראה
    if (!stuck || JSON.stringify(got.page.pads) !== JSON.stringify(stuck.pads)) return got
    const next = shorten(pw, ctx, state, got, key, stuck.end)
    if (next === got) return got
    even(next.page)
    next.page.cap = ctx.cap
    return next
  }
  // wanted – איזה עמוד שווה בדיקה; אחר לא נמדד, והעמוד שנמדד אחרון נשאר בעותק
  const at = (cap, wanted = _ => true) => {
    ctx.cap = cap
    const next = pw.onePage(ctx, state)
    return wanted(next.page) && { ...next, cap, over: overOf(pw, ctx, from, next.page) }
  }
  let best = { ...got, cap: ctx.cap, over: overOf(pw, ctx, from, got.page) }
  for (let t = 0; t < TRIES && best.over > 0.5; t++) best = at(best.cap + best.over + 1)

  // מילוי: קודם כל המקום שנשאר, ואם זה יותר מדי – בכל ניסיון פחות שורה
  const line = ctx.colLh / ctx.colInfo.n
  let room = -best.over
  // טורים ישרים: עוד שורה מוסיפה לגובה העמוד שורה שלמה, ובפחות מזה אין מה לנסות
  if (room < ctx.colLh * FULL_LINE && !crooked(ctx)) room = 0
  for (let t = 0; t < TRIES && room > line * 0.9 && open(best.page); t++) {
    const more = at(best.cap - room, page => (page.brk?.pos ?? Infinity) > best.page.brk.pos)
    if (!more) break
    if (more.over > 0.5) room -= line
    else {
      best = more
      room = -best.over
    }
  }

  // טורים שלא התיישרו, בדרך כלל כי אחד מהם קצר בשורה: בלי השורה האחרונה של העמוד הם נגמרים יחד
  let bad = even(best.page),
    less = best
  for (let t = 1; t < ctx.colInfo.n && bad > CROOKED && open(best.page); t++) {
    const { page } = less
    // בדיוק מתחת לגובה שהעמוד תופס עכשיו
    const full = page.endY - page.y0 + page.est + page.endH
    less = at(
      ctx.g.contentH - pw.colPen(ctx) - page.headH - full + 1,
      shorter => open(shorter) && shorter.brk.pos < page.brk.pos
    )
    if (!less || -less.over > ctx.colLh * HOLE) break
    const now = even(less.page)
    if (now < bad - 0.1) [best, bad] = [less, now]
  }
  ctx.cap = best.cap
  if (best.over > 0.5 && open(best.page)) best = fitted(pw, ctx, state, best, key, even)
  pw.capCut.set(key, ctx.cap)
  best.page.cap = ctx.cap
  return { page: best.page, next: best.next }
}

// ניסיון שלא הצליח לא מוחק את העמוד שלפניו: חוזרים אליו בלי לסדר אותו שוב
const COPIES = 2
const copies = ctx => (ctx.exactCopies ||= [])

/** הבלוק לניסיון הבא: לא זה של העמוד שנמדד אחרון */
function nextCopy(pw, ctx, host) {
  const list = copies(ctx)
  if (list.length === COPIES) return list.find(c => c.flow !== ctx.exactFlow)
  const { view } = ctx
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
    width: contentWidth(view.dom, ctx.ratio) + 'px'
  })
  const box = el('div', {}, flow)
  for (const v of ['--pw-w', '--pw-top', '--pw-bottom', '--pw-room', '--pw-in', '--pw-out'])
    box.style.setProperty(v, pw.paper.style.getPropertyValue(v))
  if (!list.length) host.replaceChildren()
  host.append(box)
  const copy = { flow, key: '', need: 0 }
  list.push(copy)
  return copy
}

/**
 * כמה פיקסלים (CSS, בלי זום) התוכן של העמוד חורג מהמקום שלו; 0 או שלילי – נכנס.
 * from – תחילת העמוד במסמך; page – העמוד שחושב (measure.js onePage)
 */
export function exactOver(pw, ctx, from, page) {
  const to = page.brk ? page.brk.pos : ctx.doc.content.size
  if (to <= from || page.brk?.blank) return 0
  const view = ctx.view,
    key = from + '-' + to,
    room = ctx.g.contentH - (page.headH || 0) - (page.est || 0) - (page.endH || 0)
  const known = copies(ctx).find(c => c.key === key)
  if (known) {
    ctx.exactFlow = known.flow
    return known.need - room
  }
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
  // המשך פסקה מהעמוד הקודם: בלי הזחה ובלי רווח מעל; פסקה שנחתכת: השורה האחרונה מיושרת לשני הצדדים
  const cuts = []
  if ($from.parent.isTextblock && from > $from.start()) {
    const e = edgeBlock(frag, false)
    if (e) {
      cuts.push([e, $from.parent])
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
      if (cuts[0]?.[0] !== e) cuts.push([e, $to.parent])
    }
  }
  const copy = nextCopy(pw, ctx, host),
    { flow } = copy
  flow.replaceChildren(frag)
  for (const [e, node] of cuts) lineInText(ctx, e, node)
  ctx.exactFlow = flow
  Object.assign(copy, { key, need: flow.getBoundingClientRect().height })
  return copy.need - room
}
