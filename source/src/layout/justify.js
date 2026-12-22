// סולם יישור ומפת שורות מרווחות.
// הדפדפן מיישר לשני הצדדים רק בהרחבת הרווחים. כאן מודדים כל שורה בעמוד: כמה הורחבו הרווחים שבה
// לעומת רוחב רווח רגיל. "סולם יישור": בשורה שהרווחים בה רחבים מדי, מוסיפים ריווח אותיות עדין
// (עד גבול קבוע) כדי שחלק מהתוספת יעבור לאותיות. התוספת קטנה מהמקום הפנוי בשורה, ולכן השורה
// נשארת באותו מקום, אותן מילים בדיוק, והעימוד (שבירת השורות והעמודים) לא משתנה.
const SKIP = '.nmark,.sl,.hnum,.ProseMirror-widget,.page-num-tag,.lm-mark'
let canvas = null
const natCache = new Map()
function naturalSpace(parent) {
  const cs = getComputedStyle(parent)
  const key = cs.font + '|' + cs.letterSpacing + '|' + cs.wordSpacing
  let w = natCache.get(key)
  if (w == null) {
    canvas = canvas || document.createElement('canvas').getContext('2d')
    canvas.font = cs.font
    w = canvas.measureText(' ').width + (parseFloat(cs.wordSpacing) || 0) + (parseFloat(cs.letterSpacing) || 0)
    natCache.set(key, w)
  }
  return w
}

// שורות הפסקה: לכל שורה – גבולות, מספר הרווחים, רוחבם בפועל ורוחבם הרגיל, וקטעי הטקסט שבה
export function lineStats(p, zoom = 1) {
  const lh = parseFloat(getComputedStyle(p).lineHeight) || 20
  const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT, {
    acceptNode(n) {
      const x = n.parentElement.closest(SKIP)
      return x && p.contains(x) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    }
  })
  const lines = [],
    range = document.createRange()
  let cur = null,
    n
  const lineFor = r => {
    const mid = (r.top + r.bottom) / 2
    if (cur && Math.abs(mid - cur.mid) < lh * zoom * 0.45) return cur
    cur = lines.find(l => Math.abs(mid - l.mid) < lh * zoom * 0.45)
    if (!cur) {
      cur = {
        mid,
        top: r.top,
        bottom: r.bottom,
        left: r.left,
        right: r.right,
        spaces: 0,
        width: 0,
        nat: 0,
        letters: 0,
        segs: []
      }
      lines.push(cur)
    }
    return cur
  }
  while ((n = walker.nextNode())) {
    const t = n.data
    let seg = null,
      natW = 0
    for (let i = 0; i < t.length; i++) {
      const ch = t[i]
      if (/\p{M}/u.test(ch)) continue
      range.setStart(n, i)
      range.setEnd(n, i + 1)
      const rs = range.getClientRects()
      const r = rs[rs.length - 1]
      if (!r || (!r.width && !r.height)) continue
      const l = lineFor(r)
      if (!seg || seg.line !== l) {
        seg = { line: l, node: n, start: i, end: i + 1 }
        l.segs.push(seg)
      } else seg.end = i + 1
      l.top = Math.min(l.top, r.top)
      l.bottom = Math.max(l.bottom, r.bottom)
      l.left = Math.min(l.left, r.left)
      l.right = Math.max(l.right, r.right)
      if (/\s/u.test(ch)) {
        if (!natW) natW = naturalSpace(n.parentElement) * zoom
        l.spaces++
        l.width += r.width
        l.nat += natW
      } else l.letters++
    }
  }
  // הרווח שבסוף שורה (לפני השבירה) לא נמתח – לא סופרים אותו
  for (const l of lines) {
    const last = l.segs.at(-1)
    if (last && /\s/u.test(last.node.data[last.end - 1]) && l.spaces > 1) {
      range.setStart(last.node, last.end - 1)
      range.setEnd(last.node, last.end)
      const r = range.getBoundingClientRect(),
        natW = naturalSpace(last.node.parentElement) * zoom
      l.spaces--
      l.width -= r.width
      l.nat -= natW
    }
    l.ratio = l.spaces && l.nat > 0 ? l.width / l.nat : 1
    l.extra = Math.max(0, l.width - l.nat)
  }
  return lines.sort((a, b) => a.mid - b.mid)
}

// דרגות המרווח: 0 תקין, 1 מעט מרווחת, 2 מרווחת, 3 מרווחת מאוד
export const LOOSE = [1.6, 2.1, 2.8]
export const looseLevel = r => (r >= LOOSE[2] ? 3 : r >= LOOSE[1] ? 2 : r >= LOOSE[0] ? 1 : 0)

// סולם היישור לפסקה אחת. opts: start – יחס שממנו מתחילים, keep – יחס הרווחים שנשאר, max – ריווח אותיות מרבי ב־em
export function ladder(p, opts = {}) {
  if (p.dataset.jl) return 0
  p.dataset.jl = '1'
  const cs = getComputedStyle(p)
  if (!/justify/.test(cs.textAlign) && !/justify/.test(cs.textAlignLast)) return 0
  const start = opts.start || 1.5,
    keep = opts.keep || 1.2,
    max = (opts.max ?? 0.04) * (parseFloat(cs.fontSize) || 16)
  const lines = lineStats(p)
  const work = []
  for (const l of lines) {
    if (l.ratio < start || l.letters < 4 || l.spaces < 1) continue
    const reduce = l.extra - (keep - 1) * l.nat
    if (reduce <= 0) continue
    // אות אחרונה בשורה לא מקבלת ריווח שנראה; מחלקים על מספר האותיות פחות אחת, ומשאירים מרווח ביטחון
    const ls = Math.min(max, (reduce * 0.92) / Math.max(1, l.letters + l.spaces))
    if (ls < 0.05) continue
    for (const s of l.segs) work.push([s.node, s.start, s.end, ls])
  }
  // עוטפים מהסוף להתחלה, כדי שהמיקומים בכל צומת טקסט יישארו נכונים
  work.sort((a, b) => (a[0] === b[0] ? b[1] - a[1] : 0))
  const byNode = new Map()
  for (const w of work) {
    if (!byNode.has(w[0])) byNode.set(w[0], [])
    byNode.get(w[0]).push(w)
  }
  for (const [node, list] of byNode) {
    list.sort((a, b) => b[1] - a[1])
    for (const [, s, e, ls] of list) {
      let mid = node
      if (e < mid.length) mid.splitText(e)
      if (s > 0) mid = mid.splitText(s)
      const span = document.createElement('span')
      span.className = 'jl'
      span.style.letterSpacing = ls.toFixed(2) + 'px'
      mid.replaceWith(span)
      span.append(mid)
    }
  }
  return work.length
}

// כל הפסקאות המיושרות בעמודים (גוף וביאורים)
export function justifyPages(pages, opts = {}) {
  let n = 0
  for (const pg of pages)
    for (const p of pg.querySelectorAll('.flow-piece p, .flow-piece .flow-note')) {
      if (p.closest('.titlepage,.side-note,table')) continue
      n += ladder(p, opts) ? 1 : 0
    }
  return n
}
