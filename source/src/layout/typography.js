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
// תחנת טאב בסוף השורה (תוכן עניינים, מפתח). הפסקה רגילה (לא flex, שבה בפסקה של כמה שורות
// המספר שאחרי הטאב נדבק לשורה הראשונה), והמוליך (span.tabch.last, inline-block)
// מקבל רוחב מחושב: מסוף הטקסט שלפניו ועד שהטקסט שאחריו מגיע בדיוק לסוף השורה. מודדים כשהרוחב שלו 0.
// אם אין מקום (הטקסט שאחרי לא נכנס בשורה) – רוחב 0, והטקסט יורד לשורה הבאה כרגיל.
export function endTabWidth(p, tab) {
  const cs = getComputedStyle(p),
    rect = p.getBoundingClientRect(),
    zoom = rect.width / (parseFloat(cs.width) || rect.width) || 1
  const pad = k => (parseFloat(cs['padding' + k]) || 0) + (parseFloat(cs['border' + k + 'Width']) || 0)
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
function fitEndTabs(root) {
  const tabs = [...root.querySelectorAll('.blk[data-tabend] .tabch.last')]
  for (const t of tabs) t.style.width = '0px'
  const ws = tabs.map(t => endTabWidth(t.closest('.blk'), t))
  tabs.forEach((t, i) => {
    t.style.width = ws[i] + 'px'
  })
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
  let docOnly = false
  function update() {
    frame = 0
    if (!docOnly) seen.clear()
    docOnly = false
    // פסקה בחיבור – לפי הצומת שלה (כל שינוי בתוכן או בעיצוב יוצר צומת חדש); אחרת – לפי הטקסט
    const nodes = new Map()
    app.view?.state.doc.forEach(n => n.attrs.id && nodes.set(n.attrs.id, n))
    const rules = []
    for (const p of document.querySelectorAll('.paper p.smart-indent,.note-editor.smart-indent')) {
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
      const rule =
        was && was.sig === sig && (!node || was.node === node)
          ? was.rule
          : '.ProseMirror ' + selector + ',.ProseMirror' + selector + '{--ky-indent:' + measureIndent(p, false) + 'px}'
      seen.set(key, { sig, node, rule })
      last.set(key, rule)
      rules.push(rule)
    }
    const css = rules.join('\n')
    if (style.textContent !== css) style.textContent = css
    // מוליך לסוף השורה בעורך – כלל CSS לכל פסקה (לא נוגעים ב־DOM של ProseMirror)
    const tabPs = [...document.querySelectorAll('.paper .blk[data-tabend],.note-editor .blk[data-tabend]')].filter(
      p => p.dataset.bid && p.getClientRects().length
    )
    if (tabPs.length || tabStyle.textContent) {
      tabStyle.textContent = ''
      const tr = tabPs
        .map(p => {
          const t = p.querySelector('.tabch.last')
          return t
            ? '.ProseMirror .blk[data-bid="' +
                CSS.escape(p.dataset.bid) +
                '"][data-tabend] .tabch.last{width:' +
                endTabWidth(p, t) +
                'px}'
            : ''
        })
        .filter(Boolean)
        .join('\n')
      tabStyle.textContent = tr
    }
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
  fitEndTabs(root.matches?.('.blk[data-tabend]') ? root.parentNode || root : root)
  for (const p of root.querySelectorAll('.smart-indent')) {
    p.classList.remove('one-line')
    measureIndent(p)
    // בלי שורה שנייה הרכיב הצף של ההזחה בולט מתחת לפסקה, והעמוד מוסיף שם רווח
    if (textLines(p) < 2) p.classList.add('one-line')
  }
  for (const p of root.querySelectorAll('.goblet')) measureGoblet(p)
  if (root.classList?.contains('goblet')) measureGoblet(root)
}
