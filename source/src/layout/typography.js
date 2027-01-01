import { hangStart } from '../doc/hangindent.js'
import { fitTabsIn, tabRules } from './tabfit.js'

// A float with a rectangular exclusion on line two only.
// the exclusion starts at 1.5lh (mid line two), not at 1lh. A note marker in another font makes line one
// slightly taller than 1lh; with a cut at exactly 1lh line one entered the exclusion, was pushed inward, and the
// measured indent grew on every measurement. The browser keeps ownership
// of shaping, selection and justification. No manufactured characters enter the tree.
// פסקה שממשיכה לטור הבא או לעמוד הבא מתפצלת לכמה קופסאות. המסגרת הכוללת שלה מתפרשת על שני הטורים,
// ומדידה לפיה הוסיפה להזחה את רוחב הטור כולו. מודדים מול הקופסה שבה נמצאת השורה הראשונה.
function firstLineBox(p, first) {
  const boxes = [...p.getClientRects()]
  if (boxes.length < 2 || !first) return p.getBoundingClientRect()
  const mid = (first.top + first.bottom) / 2
  return (
    boxes.find(b => mid >= b.top && mid <= b.bottom && first.left >= b.left - 1 && first.right <= b.right + 1) ||
    boxes[0]
  )
}

export function measureIndent(p, apply = true) {
  const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT, {
    acceptNode(n) {
      const excluded = n.parentElement.closest('.nref,.nmark,.sl,.hnum,.ProseMirror-widget,.note-pop')
      // מספר סעיף אוטומטי נחשב מילה (כמו מספר שהוקלד), כדי שההזחה תתיישר אחריו
      if (excluded && excluded.classList.contains('snum')) return NodeFilter.FILTER_ACCEPT
      return excluded && p.contains(excluded) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    }
  })
  // הזחה עד המילה שאחרי האות שבראש הביאור, במקום עד המילה השנייה
  const count = p.dataset.indent === 'label' ? 1 : 2
  let first,
    second,
    words = 0,
    inWord = false,
    n
  const range = document.createRange()
  while (!second && (n = walker.nextNode())) {
    for (let i = 0; i < n.length; i++) {
      if (/\s/u.test(n.data[i])) {
        inWord = false
        continue
      }
      if (inWord) continue
      inWord = true
      words++
      range.setStart(n, i)
      range.setEnd(n, i + 1)
      if (words === 1) first = range.getBoundingClientRect()
      if (words === count) {
        second = range.getBoundingClientRect()
        break
      }
    }
  }
  const style = getComputedStyle(p),
    rect = firstLineBox(p, first)
  const zoom = rect.width / (parseFloat(style.width) || rect.width)
  const lh = parseFloat(style.lineHeight)
  let w = 0
  if (second && Math.abs(first.top - second.top) < lh * zoom * 0.54) {
    w =
      (rect.right - second.right) / zoom - parseFloat(style.paddingRight || 0) - parseFloat(style.borderRightWidth || 0)
    if (w > (rect.width / zoom) * 0.65) w = 0
  }
  // פסקה של שורה אחת – אין שורה שנייה להזיח. הצף (‎1.75lh) היה בולט מתחת לפסקה ומזיח את השורה הראשונה של הפסקה הבאה.
  if (w > 0) {
    const range = document.createRange()
    range.selectNodeContents(p)
    const ys = [...range.getClientRects()]
      .filter(r => r.width > 0 && r.height > 0)
      .map(r => (r.top + r.bottom) / 2)
      .sort((a, b) => a - b)
    if (!ys.length || ys[ys.length - 1] - ys[0] < lh * zoom * 0.55) w = 0
  }
  // פסקה של שתי שורות עם "אחרונה במרכז": השורה השנייה היא גם השורה הממורכזת.
  // ההזחה דוחפת את המרכוז הצידה ובטור צר השניים מתנגשים, לכן המרכוז גובר והשורה מתמרכזת על כל הרוחב.
  // לא נוגעים ב־DOM כאן: בעורך שינוי סגנון בפסקה גורם ל־ProseMirror לצייר אותה מחדש ולסגור ביאור פתוח.
  // מודדים את הגובה הנוכחי. ההזחה רק מוסיפה שורות, לכן אם עכשיו יש עד שתי שורות, גם בלעדיה יהיו עד שתיים.
  if (w > 0 && style.textAlignLast === 'center') {
    const range = document.createRange()
    range.selectNodeContents(p)
    const ys = [...range.getClientRects()]
      .filter(r => r.width > 0 && r.height > 0)
      .map(r => (r.top + r.bottom) / 2)
      .sort((a, b) => a - b)
    let lines = 0,
      last = -Infinity
    for (const y of ys)
      if (y - last > lh * zoom * 0.55) {
        lines++
        last = y
      }
    if (lines <= 2) w = 0
  }
  const width = Math.max(0, w || 0)
  if (apply) p.style.setProperty('--ky-indent', width + 'px')
  return width
}
// הזחה תלויה לפי הטקסט (doc/hangindent.js): רווח פנימי ברוחב שנמדד בשורה הראשונה, והיא עצמה יוצאת ממנו בחזרה.
// השורה הראשונה לא זזה, ולכן המידה לא תלויה בהזחה שכבר הוחלה.
const HANG_MARKS = '.nref,.nmark,.sl,.hnum,.ProseMirror-widget,.note-pop'
/** @param {HTMLElement} p @returns {{ hang: number, pad: number }} ההזחה, והרווח הפנימי של הפסקה בלעדיה */
function measureHang(p) {
  const style = getComputedStyle(p),
    rtl = style.direction !== 'ltr',
    now = parseFloat(style.getPropertyValue('--ky-hang')) || 0,
    pad = Math.max(0, parseFloat(style.paddingInlineStart) - now) || 0,
    walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT),
    nodes = []
  let text = '',
    leadEnd = 0
  for (let n; (n = /** @type {Text} */ (walker.nextNode()));) {
    const mark = n.parentElement.closest(HANG_MARKS)
    if (mark && p.contains(mark)) continue
    nodes.push({ n, from: text.length })
    text += n.data
    if (n.parentElement.closest('.lead')) leadEnd = text.length
  }
  const at = hangStart(text, p.dataset.hang, leadEnd)
  if (at < 0) return { hang: 0, pad }
  const boxOf = i => {
    const { n, from } = nodes.findLast(x => x.from <= i),
      range = document.createRange(),
      // המילה כולה: בלועזית שבתוך עברית האות הראשונה היא בצד השני של המילה
      word = /^\S+/.exec(n.data.slice(i - from))
    range.setStart(n, i - from)
    range.setEnd(n, i - from + (word ? word[0].length : 1))
    return range.getClientRects()[0] || range.getBoundingClientRect()
  }
  const first = boxOf(text.search(/\S/)),
    after = boxOf(at),
    rect = firstLineBox(p, first),
    sum = keys => keys.reduce((a, k) => a + (parseFloat(style[k]) || 0), 0),
    frame = sum(['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth']),
    // הרווח הפנימי משתנה עם ההזחה, ולכן הרוחב נלקח כולו
    zoom = rect.width / ((parseFloat(style.width) || 0) + (style.boxSizing === 'border-box' ? 0 : frame) || rect.width),
    lh = parseFloat(style.lineHeight),
    middle = r => (r.top + r.bottom) / 2
  // דיבור המתחיל שנמשך לשורה השנייה, או שממלא כמעט את כל הראשונה
  if (Math.abs(middle(first) - middle(after)) >= lh * zoom * 0.54) return { hang: 0, pad }
  const edge = rtl ? rect.right - after.right : after.left - rect.left,
    hang = edge / zoom - pad - parseFloat(style.borderInlineStartWidth || '0')
  return { hang: hang > 0 && hang <= (rect.width / zoom) * 0.65 ? hang : 0, pad }
}
const hangCss = ({ hang, pad }) =>
  `--ky-hang:${hang}px;padding-inline-start:${pad + hang}px !important;text-indent:${-hang}px !important`
// פסקה שנחתכת בין עמודים: החלק הבא שלה מוזח כמו שנמדד בחלק שפותח אותה
const hangs = new Map()
function setHang(p) {
  const key = p.dataset.bid
  if (p.classList.contains('hang-rest')) {
    const was = hangs.get(key)
    if (was?.hang) p.style.cssText += ';' + hangCss(was) + ';text-indent:0 !important'
    return
  }
  const got = measureHang(p)
  hangs.set(key, got)
  if (got.hang) p.style.cssText += ';' + hangCss(got)
}
export function installTypography(app) {
  let frame = 0
  const style = document.createElement('style')
  document.head.append(style)
  const tabStyle = document.createElement('style')
  document.head.append(tabStyle)
  // הדפסה מסתירה את דף הכתיבה (display:none), וה־ResizeObserver מפעיל מדידה שבה כל ההזחות יוצאות 0 –
  // והעותקים שבגיליונות ההדפסה איבדו את ההזחה. פסקה שאינה מוצגת שומרת את הערך הקודם שלה.
  const last = new Map()
  // בחיבור גדול כל הקשה מפעילה את המדידה: פסקה שתחילתה ורוחבה לא השתנו שומרת את המידה הקודמת.
  // שינוי עיצוב, לשונית או גודל החלון – מדידה מחדש של הכל
  const seen = new Map()
  let tabSeen = new Map() // מזהה פסקה ← רוחבי הטאבים שלה
  let docOnly = false
  function update() {
    frame = 0
    if (!docOnly) {
      seen.clear()
      for (const t of tabSeen.values()) t.node = null
    }
    docOnly = false
    // פסקה בחיבור – לפי הצומת שלה (כל שינוי בתוכן או בעיצוב יוצר צומת חדש); אחרת – לפי הטקסט
    const nodes = new Map()
    app.view?.state.doc.forEach(n => n.attrs.id && nodes.set(n.attrs.id, n))
    const rules = []
    for (const p of document.querySelectorAll('.paper p.smart-indent,.paper p.hang-indent,.note-editor.smart-indent')) {
      const key = p.dataset.bid ? 'b:' + p.dataset.bid : 'n:' + p.dataset.noteId
      if (!p.getClientRects().length) {
        if (last.has(key)) rules.push(last.get(key))
        continue
      }
      const selector = p.dataset.bid
        ? '[data-bid="' + CSS.escape(p.dataset.bid) + '"]'
        : '.note-editor[data-note-id="' + CSS.escape(p.dataset.noteId) + '"]'
      const node = p.dataset.bid ? nodes.get(p.dataset.bid) : null
      const sig = p.className + '|' + p.clientWidth + '|' + (node ? '' : p.textContent)
      const was = seen.get(key)
      const isHang = p.classList.contains('hang-indent')
      const rule =
        was && was.sig === sig && (!node || was.node === node)
          ? was.rule
          : isHang
            ? '.ProseMirror ' + selector + '{' + hangCss(measureHang(p)) + '}'
            : '.ProseMirror ' +
              selector +
              ',.ProseMirror' +
              selector +
              '{--ky-indent:' +
              measureIndent(p, false) +
              'px}'
      seen.set(key, { sig, node, rule })
      last.set(key, rule)
      rules.push(rule)
    }
    const css = rules.join('\n')
    if (style.textContent !== css) style.textContent = css
    // הטאבים בעורך: כלל CSS לכל טאב (לא נוגעים ב־DOM של ProseMirror). פסקה שלא השתנתה שומרת את הכללים שלה
    const tabs = new Map()
    const missing = /** @type {HTMLElement[]} */ ([])
    for (const p of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('.paper .blk.tabfit'))) {
      const { bid } = p.dataset
      if (!bid || tabs.has(bid)) continue
      const node = nodes.get(bid),
        width = p.clientWidth,
        was = tabSeen.get(bid)
      // פסקה שאינה מוצגת, ופסקה שלא השתנתה
      if (was && (!width || (node && was.node === node && was.width === width))) tabs.set(bid, was)
      else if (width) {
        tabs.set(bid, { node, width, rule: '' })
        missing.push(p)
      }
    }
    tabRules(missing).forEach((rule, i) => (tabs.get(missing[i].dataset.bid).rule = rule))
    tabSeen = tabs
    const tabCss = [...tabs.values()].map(t => t.rule).join('\n')
    if (tabStyle.textContent !== tabCss) tabStyle.textContent = tabCss
  }
  function schedule() {
    docOnly = false
    if (!frame) frame = requestAnimationFrame(update)
  }
  function scheduleDoc() {
    if (!frame) {
      docOnly = true
      frame = requestAnimationFrame(update)
    }
  }
  // הקלדה ובחירה – רק פסקאות שהשתנו
  for (const event of ['doc', 'selection']) app.on(event, scheduleDoc)
  for (const event of ['meta', 'tab', 'noteOpen']) app.on(event, schedule)
  new ResizeObserver(schedule).observe(document.querySelector('.paper'))
  document.fonts.ready.then(schedule)
  schedule()
}

// סיום פסקה בצורת "כוס הפוכה" – השורות האחרונות הולכות וצרות, והאחרונה ממורכזת.
// שני צפים בכל צד: מרווח בגובה החלק הרגיל, ומשולש (shape-outside) בגובה השורות המצטמצמות.
// הגובה נמדד שוב עד שמספר השורות יציב, כך שהמשולש נגמר בשורה האחרונה.
function textLines(p) {
  const range = document.createRange()
  range.selectNodeContents(p)
  const lh = parseFloat(getComputedStyle(p).lineHeight) || 16
  const ys = [...range.getClientRects()]
    .filter(r => r.width > 0.5 && r.height > 0)
    .map(r => (r.top + r.bottom) / 2)
    .sort((a, b) => a - b)
  let n = 0,
    last = -Infinity
  for (const y of ys)
    if (y - last > lh * 0.55) {
      n++
      last = y
    }
  return n
}
export function measureGoblet(p, opts = {}) {
  let f = p.querySelectorAll(':scope > .gb-f')
  if (f.length !== 4) {
    f.forEach(x => x.remove())
    const mk = c => {
      const s = document.createElement('span')
      s.className = 'gb-f ' + c
      s.setAttribute('aria-hidden', 'true')
      return s
    }
    // הצפים נכנסים אחרי המילה הראשונה (ולא בתחילת הפסקה), כדי שאות פתיחה (שהיא צף של האות הראשונה) תישאר בשורה הראשונה
    const spans = [mk('gb-s r'), mk('gb-s l'), mk('gb-t r'), mk('gb-t l')]
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT, {
      acceptNode: n =>
        n.parentElement.closest('.hnum,.sl,.nmark') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    })
    let t = walker.nextNode()
    while (t && !t.data.trim()) t = walker.nextNode()
    if (t && t.parentNode === p) {
      const m = t.data.match(/^\s*\S+\s?/)
      if (m && m[0].length < t.data.length) t.splitText(m[0].length)
      t.after(...spans)
    } else if (t) {
      let a = t
      while (a.parentNode && a.parentNode !== p) a = a.parentNode
      a.after(...spans)
    } else p.prepend(...spans)
    f = p.querySelectorAll(':scope > .gb-f')
  }
  const [sr, sl, tr, tl] = f
  const set = (h0, h, w) => {
    for (const s of [sr, sl]) s.style.height = h0 + 'px'
    for (const t of [tr, tl]) {
      t.style.height = h + 'px'
      t.style.width = (h ? w : 0) + 'px'
    }
  }
  set(0, 0, 0)
  const cs = getComputedStyle(p),
    lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4
  const width = p.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0)
  const n0 = textLines(p)
  const minTop = p.classList.contains('dropcap') ? 3 : p.classList.contains('smart-indent') ? 2 : 1
  const taper = n => Math.min(opts.lines || 4, n - minTop)
  if (n0 < 3 || taper(n0) < 2 || !width) return 0
  // לפעמים הצורה מתנדנדת (עם המשולש הטקסט תופס שורה אחת יותר, ובלעדיו פחות). אז מנסים רוחב משולש קצת אחר
  for (const fr of opts.narrow ? [opts.narrow] : [0.3, 0.27, 0.33, 0.24, 0.36, 0.21, 0.39]) {
    const W = width * fr
    let n = n0,
      k = taper(n)
    for (let i = 0; i < 5; i++) {
      set((n - k) * lh, k * lh, W)
      const m = textLines(p)
      if (m === n) return k
      n = m
      k = taper(n)
      if (k < 2) break
    }
  }
  set(0, 0, 0)
  return 0
}
export function typeset(root) {
  fitTabsIn(root)
  for (const p of root.querySelectorAll('.hang-indent,.hang-rest')) setHang(p)
  for (const p of root.querySelectorAll('.smart-indent')) {
    p.classList.remove('one-line')
    measureIndent(p)
    // בלי שורה שנייה הרכיב הצף של ההזחה בולט מתחת לפסקה, והעמוד מוסיף שם רווח
    if (textLines(p) < 2) p.classList.add('one-line')
  }
  for (const p of root.querySelectorAll('.goblet')) measureGoblet(p)
  if (root.classList?.contains('goblet')) measureGoblet(root)
}
