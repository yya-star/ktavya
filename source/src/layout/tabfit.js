// @ts-check
// רוחב של כל תו טאב לפי התחנה שהוא מגיע אליה, כמו ב־Word: התחלה, מרכז, סוף או עשרוני, עם מוליך; אחרי התחנה האחרונה –
// תחנות במרחק קבוע. הטאב עטוף ב־span.tabch והפסקה מסומנת tabfit (doc/tabplan.js). המידה תלויה בטקסט שלפני הטאב
// ואחריו, ולכן מודדים טאב אחרי טאב – בכל הפסקאות יחד, כדי שהדפדפן יסדר את הדף מעט פעמים.
import { MM } from '../util.js'
import { parseTabs } from '../doc/paraframe.js'

const NEAR = 0.5 // פיקסלים: טאב שעומד על התחנה עובר לתחנה הבאה
const LEADERS = { dot: '1.3px dotted', hyphen: '1px dashed', line: '0.8px solid' }
const px = v => parseFloat(v) || 0

// תחנת טאב בסוף השורה (תוכן עניינים, מפתח) בלי מיקום מדויק. הפסקה רגילה (לא flex, שבה בפסקה של כמה שורות
// המספר שאחרי הטאב נדבק לשורה הראשונה), והמוליך (span.tabch.last, inline-block)
// מקבל רוחב מחושב: מסוף הטקסט שלפניו ועד שהטקסט שאחריו מגיע בדיוק לסוף השורה. מודדים כשהרוחב שלו 0.
// אם אין מקום (הטקסט שאחרי לא נכנס בשורה) – רוחב 0, והטקסט יורד לשורה הבאה כרגיל.
/** @param {Element} p @param {Element} tab */
function toLineEnd(p, tab) {
  const cs = getComputedStyle(p),
    rect = p.getBoundingClientRect(),
    zoom = rect.width / (parseFloat(cs.width) || rect.width) || 1
  const pad = k => px(cs['padding' + k]) + px(cs['border' + k + 'Width'])
  const rtl = cs.direction === 'rtl',
    tr = tab.getBoundingClientRect()
  const r = document.createRange()
  r.setStartAfter(tab)
  r.setEnd(p, p.childNodes.length)
  const rs = [...r.getClientRects()].filter(x => x.width > 0 && x.height > 0)
  const mid = (tr.top + tr.bottom) / 2
  if (rs.some(x => x.bottom < mid || x.top > mid + (parseFloat(cs.lineHeight) || 16) * zoom * 0.5)) return 0 // הטקסט שאחרי כבר לא באותה שורה
  const trail = rs.length ? Math.max(...rs.map(x => x.right)) - Math.min(...rs.map(x => x.left)) : 0
  const room = rtl ? tr.left - (rect.left + pad('Left') * zoom) : rect.right - pad('Right') * zoom - tr.right
  return Math.max(0, Math.floor((room - trail) / zoom - 6))
}

/** מידות הפסקה: מאיפה נמדדות התחנות (שולי הטור, לפני ההזחה), והיכן הטור נגמר */
function frameOf(p) {
  const cs = getComputedStyle(p),
    rect = p.getBoundingClientRect(),
    rtl = cs.direction === 'rtl',
    [from, to] = rtl ? ['Right', 'Left'] : ['Left', 'Right'],
    side = s => px(cs['padding' + s]) + px(cs['border' + s + 'Width']),
    width = px(cs.width) + (cs.boxSizing === 'border-box' ? 0 : side(from) + side(to)),
    zoom = rect.width / width || 1,
    lead = px(cs['margin' + from]),
    start = lead + side(from)
  return {
    rtl,
    zoom,
    start,
    end: lead + width - side(to),
    hangs: px(cs.textIndent) < 0,
    origin: rtl ? rect.right + lead * zoom : rect.left - lead * zoom
  }
}

/** סוף השורה של הפסקה במ״מ משולי הטור @param {Element} p */
export const lineEndOf = p => frameOf(p).end / MM

/** המקום של נקודה בשורה, בפיקסלים משולי הטור */
const along = (f, x) => (f.rtl ? f.origin - x : x - f.origin) / f.zoom
const head = (f, r) => along(f, f.rtl ? r.right : r.left)
const tail = (f, r) => along(f, f.rtl ? r.left : r.right)

/** הטקסט שהתחנה מיישרת: מהטאב ועד הטאב הבא, או עד סוף השורה */
function textAfter(p, tab, next) {
  const range = document.createRange()
  range.setStartAfter(tab)
  if (next) range.setEndBefore(next)
  else range.setEnd(p, p.childNodes.length)
  const own = tab.getBoundingClientRect(),
    mid = (own.top + own.bottom) / 2,
    rects = [...range.getClientRects()].filter(r => r.width > 0 && r.top <= mid + 1 && r.bottom >= mid - 1)
  return { range, rects }
}
/** כמה מהטקסט שאחרי הטאב נמצא לפני קו התחנה */
function before(f, align, { range, rects }) {
  if (align === 'start' || !rects.length) return 0
  const from = Math.min(...rects.map(r => head(f, r))),
    width = Math.max(...rects.map(r => tail(f, r))) - from
  if (align === 'center') return width / 2
  if (align !== 'decimal') return width
  const point = decimalPoint(range)
  return point ? (head(f, point) + tail(f, point)) / 2 - from : width
}
/** המלבן של הנקודה העשרונית הראשונה בטווח @param {Range} range */
function decimalPoint(range) {
  const at = /\d[.,](?=\d)/.exec(range.toString())
  if (!at) return null
  let left = at.index + 1
  const root = range.commonAncestorContainer,
    walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT),
    one = document.createRange()
  /** @type {Text | null} */
  let node = root.nodeType === 3 ? /** @type {Text} */ (root) : /** @type {Text | null} */ (walk.nextNode())
  for (; node; node = /** @type {Text | null} */ (walk.nextNode())) {
    if (!range.intersectsNode(node)) continue
    const from = node === range.startContainer ? range.startOffset : 0
    if (left < node.data.length - from) {
      one.setStart(node, from + left)
      one.setEnd(node, from + left + 1)
      return one.getBoundingClientRect()
    }
    left -= node.data.length - from
  }
  return null
}

/** הרוחב והמוליך של טאב אחד @returns {{ width: number, leader: string }} */
function measureTab(job, i) {
  const { p, tabs, stops, gap, f } = job,
    tab = tabs[i],
    x = head(f, tab.getBoundingClientRect()),
    // הזחה תלויה: תחילת שאר השורות היא תחנה, כמו ב־Word
    list = f.hangs ? [...stops, { at: f.start, align: 'start', leader: 'none' }].sort((a, b) => a.at - b.at) : stops,
    stop = list.find(t => t.at > x + NEAR) || {
      at: (Math.floor((x + NEAR) / gap) + 1) * gap,
      align: 'start',
      leader: 'none'
    },
    last = stop.at >= f.end - 1, // בסוף השורה: פיקסל פחות, כדי שהעיגול לא יוריד שורה
    used = before(f, stop.align, textAfter(p, tab, tabs[i + 1]))
  return { width: Math.max(0, Math.floor(((last ? f.end - 1 : stop.at) - x - used) * 64) / 64), leader: stop.leader }
}

/** קובע את הרוחב של כל הטאבים בפסקאות האלה @param {Iterable<Element>} paras */
export function fitTabs(paras) {
  const jobs = [...paras].map(node => {
    const p = /** @type {HTMLElement} */ (node),
      tabs = /** @type {HTMLElement[]} */ ([...p.querySelectorAll('.tabch')]),
      { textAlign, textAlignLast } = p.style
    return { p, tabs, look: { textAlign, textAlignLast }, toEnd: !!p.dataset.tabend, stops: [], gap: 0, f: null }
  })
  for (const { p, tabs } of jobs) {
    // היישור נוגע לשורה המוכנה; התחנות נמדדות כשהיא מתחילה בתחילת הטור
    Object.assign(p.style, { textAlign: 'start', textAlignLast: 'auto' })
    for (const t of tabs) t.style.width = '0px'
  }
  for (const job of jobs) {
    // תחנת הסוף מהסוג הישן שייכת לטאב האחרון בלבד
    const stops = parseTabs(job.p.dataset.stops).filter(t => !job.toEnd || t.align !== 'end' || t.fixed)
    job.stops = stops.map(t => ({ ...t, at: t.pos * MM }))
    job.gap = Number(job.p.dataset.gap) * MM
    job.f = frameOf(job.p)
  }
  const most = Math.max(0, ...jobs.map(j => j.tabs.length))
  for (let i = 0; i < most; i++) {
    const turn = jobs.filter(j => i < j.tabs.length),
      sizes = turn.map(j =>
        j.toEnd && i === j.tabs.length - 1 ? { width: toLineEnd(j.p, j.tabs[i]), leader: '' } : measureTab(j, i)
      )
    turn.forEach(({ tabs }, k) => {
      const { width, leader } = sizes[k]
      tabs[i].style.width = width + 'px'
      if (LEADERS[leader]) tabs[i].style.borderBottom = LEADERS[leader] + ' currentColor'
    })
  }
  for (const { p, look } of jobs) Object.assign(p.style, look)
}

/** כל הפסקאות עם טאבים שמתחת ל־root (או root עצמו) @param {Element} root */
export function fitTabsIn(root) {
  const list = root.matches?.('.blk.tabfit') ? [root] : root.querySelectorAll('.blk.tabfit')
  if (list.length) fitTabs(list)
}

/** כללי CSS לפסקאות של העורך: מודדים עותקים מחוץ לעורך, כי שינוי ב־DOM של ProseMirror היה מצייר את הפסקה מחדש
 * @param {HTMLElement[]} paras @returns {string[]} */
export function tabRules(paras) {
  if (!paras.length) return []
  const editor = /** @type {HTMLElement} */ (paras[0].closest('.ProseMirror')),
    host = /** @type {HTMLElement} */ (editor.cloneNode(false)),
    widths = paras.map(p => getComputedStyle(p).width)
  host.removeAttribute('contenteditable')
  Object.assign(host.style, { position: 'absolute', visibility: 'hidden', top: '0', columns: 'auto', height: 'auto' })
  const copies = paras.map((p, i) => {
    const copy = /** @type {HTMLElement} */ (p.cloneNode(true))
    copy.querySelectorAll('.pw-w').forEach(w => w.remove())
    copy.style.width = widths[i]
    host.append(copy)
    return copy
  })
  editor.after(host)
  fitTabs(copies)
  const rules = copies.map(copy =>
    [...copy.querySelectorAll('.tabch')]
      .map(
        (t, i) =>
          `.ProseMirror .blk[data-bid="${CSS.escape(copy.dataset.bid || '')}"].tabfit .tabch[data-tab="${i}"]{${/** @type {HTMLElement} */ (t).style.cssText}}`
      )
      .join('\n')
  )
  host.remove()
  return rules
}
