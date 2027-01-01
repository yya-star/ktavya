// פסקה ששורות שלה צרות מהאחרות: הזחת שורה שנייה, אות פותחת גדולה, תמונה שהטקסט עוטף וסיום בצורת גביע.
// הדפדפן לא מזיז כאן את השורות: האות והתמונה מונחות במקומן, וכל שורה יודעת כמה היא צרה מכל צד
import { hangOf, hangStart } from '../../doc/hangindent.js'

const FIT = 0.05
const px = v => parseFloat(v) || 0

/** התמונה שבראש הפסקה: המקום והמידות שלה, עם המרווח שסביבה */
export function figureBox(m, b) {
  const { figure } = b.shape,
    piece = document.createElement('div'),
    el = b.el.cloneNode(false)
  piece.className = 'flow-piece'
  el.append(figure)
  piece.append(el)
  m.host.append(piece)
  const cs = getComputedStyle(figure),
    own = getComputedStyle(el),
    r = figure.getBoundingClientRect(),
    box = el.getBoundingClientRect(),
    right = cs.float === 'right'
  b.fig = {
    el: figure,
    w: r.width + px(cs.marginLeft) + px(cs.marginRight),
    h: r.height + px(cs.marginTop) + px(cs.marginBottom),
    atStart: right === (own.direction === 'rtl')
  }
  Object.assign(figure.style, {
    position: 'absolute',
    float: 'none',
    margin: '0',
    width: r.width + 'px',
    maxWidth: 'none',
    top: r.top - box.top - px(own.borderTopWidth) + 'px',
    [right ? 'right' : 'left']: right
      ? box.right - r.right - px(own.borderRightWidth) + 'px'
      : r.left - box.left - px(own.borderLeftWidth) + 'px'
  })
  piece.remove()
  b.shape.inset = b.fig.w
}

/** האות הפותחת (עם סימן פיסוק וניקוד שלידה): כמה תווים, הרוחב והגובה שהיא תופסת */
export function capBox(m, b) {
  const first = b.runs.find(r => !r.br && r.n.data?.trim()),
    cap = first && !first.start && /^[\p{P}\s]*[\p{L}\p{N}]\p{M}*\p{P}*/u.exec(first.n.data)
  if (!cap) return
  // הדפדפן מצייר את האות כמו בעורך (::first-letter), ומכאן המידות שלה
  const { piece, el } = m.shell(b.style)
  el.classList.add('dropcap')
  // שורת המדידה היא גם השורה האחרונה, ובמרכז היא הייתה מתרחקת מתחילת השורה
  Object.assign(el.style, { textIndent: '0', textAlign: 'start', textAlignLast: 'start' })
  const inner = m.chain(first.style, el, cap[0] + 'א'),
    range = document.createRange(),
    look = getComputedStyle(el, '::first-letter'),
    box = el.getBoundingClientRect(),
    own = getComputedStyle(el),
    // סגנון של מילים פותחות יכול להגדיל גם את האות
    scale = px(getComputedStyle(inner).fontSize) / px(own.fontSize)
  range.setStart(inner.firstChild, cap[0].length)
  range.setEnd(inner.firstChild, cap[0].length + 1)
  const next = range.getBoundingClientRect(),
    rtl = own.direction === 'rtl'
  b.cap = {
    len: cap[0].length,
    w: rtl
      ? box.right - px(own.paddingRight) - px(own.borderRightWidth) - next.right
      : next.left - box.left - px(own.paddingLeft) - px(own.borderLeftWidth),
    h: (px(look.lineHeight) + px(look.marginTop) + px(look.marginBottom)) * scale,
    style: {
      top: px(look.marginTop) * scale + 'px',
      fontSize: px(look.fontSize) + 'px',
      lineHeight: String(px(look.lineHeight) / px(look.fontSize)),
      fontWeight: look.fontWeight,
      ...frameOf(look)
    },
    normal: first.style
  }
  piece.remove()
  b.el.classList.remove('dropcap')
  b.shape.inset = Math.max(b.shape.inset || 0, b.cap.w)
}

/** מסגרת של אות פתיחה (ornaments/looks.js): נראית אותו דבר סביב האות שהוצאה מהשורה */
const frameOf = look =>
  look.backgroundImage === 'none'
    ? {}
    : {
        ...{ background: `${look.backgroundImage} center / 100% 100% no-repeat`, color: look.color },
        ...{ paddingInline: look.paddingLeft, printColorAdjust: 'exact' }
      }

/** שורות הפסקה, עם הגובה שלהן */
export function shapedLines(m, b) {
  const { shape, cap, fig } = b
  if (!b.seg.length) return []
  if (cap) b.seg[0].w = Math.max(0, b.seg[0].w - cap.normal.style.width(b.text.slice(0, cap.len)))
  const build = (taper = null) => {
    const lines = []
    let y = 0,
      second = 0
    for (let i = 0; i < b.seg.length; i = lines.at(-1).next) {
      const k = lines.length
      let start = 0,
        end = 0
      if (cap && y < cap.h - FIT) start += cap.w
      if (fig && y < fig.h - FIT) fig.atStart ? (start += fig.w) : (end += fig.w)
      if (secondAt(shape, k)) start += second
      if (taper && k >= taper.n - taper.k && k < taper.n) {
        const part = (taper.w * (k - taper.n + taper.k + 1)) / taper.k
        start += part
        end += part
      }
      const line = m.sized(b, m.lineFrom(b, i, m.width, start, end))
      if (!k) {
        if (cap) line.cap = cap
        if (shape.second) second = secondIndent(m, b, line, m.width)
      }
      lines.push(line)
      y += line.h
    }
    return { lines, y }
  }
  let got = build()
  if (shape.goblet) got = goblet(b, got, build)
  if (cap && shape.hold && got.y < cap.h) got.lines.at(-1).h += cap.h - got.y
  if (cap?.style.background) {
    // אות במסגרת לא נשארת בתחתית העמוד בלי השורות שלידה
    let y = 0
    b.glue = got.lines.filter(l => (y += l.h) - l.h < cap.h - FIT).length
  }
  if (fig) {
    // הפסקה גבוהה לפחות כמו התמונה, ולא נחתכת לידה
    let y = 0
    b.glue = got.lines.filter(l => (y += l.h) - l.h < fig.h - FIT).length
    if (got.y < fig.h) got.lines.at(-1).h += fig.h - got.y
  }
  return got.lines
}

// השורות האחרונות הולכות וצרות משני הצדדים, והאחרונה באמצע. מספר השורות משתנה עם הצורה, ולכן מנסים עד שהוא יציב
function goblet(b, plain, build) {
  const width = b.lineWidth,
    least = b.cap ? 3 : b.shape.second ? 2 : 1,
    taper = n => Math.min(4, n - least),
    n0 = plain.lines.length
  if (n0 < 3 || taper(n0) < 2) return plain
  for (const part of [0.3, 0.27, 0.33, 0.24, 0.36, 0.21, 0.39]) {
    let n = n0
    for (let i = 0; i < 5 && taper(n) >= 2; i++) {
      const got = build({ n, k: taper(n), w: width * part })
      if (got.lines.length === n) return got
      n = got.lines.length
    }
  }
  return plain
}

/** האם השורה ה־k (מ־0) מוזחת: רק השנייה, ובהזחה תלויה לפי הטקסט – כל השורות מהשנייה ואילך */
export const secondAt = (shape, k) => k === 1 || (k > 1 && !!hangOf(shape?.second))

/** ההזחה של השורה השנייה: עד תחילת המילה השנייה בשורה הראשונה, או ('label') עד המילה שאחרי האות שבראש הביאור.
 * 0 – כשאין מה להזיח */
export function secondIndent(m, b, line, width) {
  if (line.next >= b.seg.length) return 0
  const hang = hangOf(b.shape.second)
  // שורה אחרונה באמצע בפסקה של שתי שורות: המרכוז גובר. בהזחה תלויה השורה במרכז הרוחב שנשאר
  if (!hang && b.style.lastAlign === 'center' && m.lineFrom(b, line.next, width).next >= b.seg.length) return 0
  const at = hang ? hangAt(b) : wordStart(b, b.shape.second === 'label' ? 1 : 2)
  if (at == null || at >= line.z) return 0
  const room = width - b.style.sides - b.style.indent - line.start - line.end,
    gaps = s => (s.match(/[ \t\n\r]+|\u00a0/g) || []).length,
    shown = b.text.slice(line.a, line.z).trimEnd()
  let x = 0
  for (const s of b.seg) {
    if (s.to <= at) x += s.w + s.sp
    else {
      if (s.from < at) x += m.runAt(b.runs, 0, s.from).style.style.width(b.text.slice(s.from, at))
      break
    }
  }
  if ((!line.last || line.squeeze) && b.style.align === 'justify' && gaps(shown))
    x += ((line.squeeze ? room - line.w : Math.max(0, room - line.w)) * gaps(b.text.slice(line.a, at))) / gaps(shown)
  const indent = b.style.indent + line.start + x
  if (indent > width * 0.65) return 0
  // מילה שלא נכנסת ברוחב שנשאר הייתה יוצאת מהטור
  if (hang && b.seg.some(s => s.w > width - b.style.sides - indent)) return 0
  return Math.max(0, indent)
}

// הטקסט שההזחה נקבעת לפיו, בלי ציונים ובלי האות שבראש הביאור: המקום של כל תו בפסקה, וסוף דיבור המתחיל
function hangAt(b) {
  let text = '',
    leadEnd = 0
  const at = []
  for (const r of b.runs) {
    if (r.br || r.style.obj) continue
    const own = r.n.parentElement
    if (own.closest('.nmark,.sl,.hnum')) continue
    for (let i = 0; i < r.len; i++) at.push(r.start + i)
    text += r.n.data.slice(0, r.len)
    if (own.closest('.lead')) leadEnd = text.length
  }
  return at[hangStart(text, b.shape.second, leadEnd)] ?? null
}

// תחילת המילה ה־count בטקסט, בלי ציונים ובלי האות שבראש הביאור
function wordStart(b, count) {
  let words = 0,
    inWord = false
  for (const r of b.runs) {
    if (r.br || r.style.obj) continue
    const mark = r.n.parentElement.closest('.nmark,.sl,.hnum')
    if (mark && !mark.classList.contains('snum')) continue
    for (let i = 0; i < r.len; i++) {
      if (/\s/u.test(r.n.data[i])) inWord = false
      else if (!inWord) {
        inWord = true
        if (++words === count) return r.start + i
      }
    }
  }
  return null
}
