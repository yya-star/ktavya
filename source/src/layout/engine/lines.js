// מיקומי שורות בזרם, תחילת שורה בחלון, שכפול לחלון

// מדידה מוקדמת של מיקומי הילדים בזרם (מספרים שבריים, ללא עיגול)
export function cacheGeo(stream) {
  const sr = stream.getBoundingClientRect()
  stream._geo = []
  for (const el of stream.children) {
    if (el.tagName === 'STYLE') continue
    const r = el.getBoundingClientRect()
    const g = {
      el,
      top: r.top - sr.top,
      bottom: r.bottom - sr.top,
      right: sr.right - r.right,
      width: r.width,
      kids: null
    }
    if (el.classList.contains('secp'))
      g.kids = [...el.children].map(k => {
        const kr = k.getClientRects()[0]
        return kr ? kr.top - sr.top : 0
      })
    stream._geo.push(g)
  }
}

// חלון חיתוך לתוך זרם: משכפל רק את הילדים החופפים לטווח
export function windowClone(stream, ya, yb, width, st) {
  const win = document.createElement('div')
  win.className = 'win'
  win.style.cssText = `position:absolute;width:${width}px;height:${Math.max(0, yb - ya)}px;overflow:hidden`
  const inner = document.createElement('div')
  inner.className = stream.className
  inner.style.cssText = stream.style.cssText
  inner.style.position = 'relative'
  inner.style.height = Math.max(0, yb - ya) + 'px'
  if (st && st.lineStart && st.secp) {
    inner.append(runInClone(st, Math.round(ya / st.lh), Math.round(yb / st.lh)))
    win.append(inner)
    return win
  }
  if (!stream._geo) cacheGeo(stream)
  for (const g of stream._geo) {
    const el = g.el
    if (g.bottom <= ya + 0.5 || g.top >= yb - 0.5) continue
    if (el.classList.contains('pagebreak')) continue
    const c = el.cloneNode(true)
    // אופטימיזציה לזרם רציף ארוך: הסרת הערות שמתחילות הרבה אחרי סוף החלון
    if (st && g.kids) {
      const ck = [...c.children]
      let extra = 0
      for (let k = 0; k < g.kids.length; k++) {
        if (g.kids[k] > yb + st.lh) {
          extra++
          if (extra > 1) ck[k].remove()
        }
      }
    }
    c.style.position = 'absolute'
    c.style.top = g.top - ya + 'px'
    c.style.right = g.right + 'px'
    c.style.width = g.width + 0.02 + 'px'
    c.style.margin = '0'
    inner.append(c)
  }
  win.append(inner)
  return win
}

// ---------- תחילות שורה בזרם רציף ----------
// בזרם רציף (כמו משנה ברורה) כל העמוד מציג רק את השורות שלו: משכפלים את הטקסט מתחילת השורה
// הראשונה בחלון. שבירת השורות מנקודה זו זהה לזו שבזרם המקורי, ולכן גם המראה זהה.
export function computeLineStarts(measured, pages) {
  for (const stream of measured.streams) {
    if (!stream.sec.runIn || stream.margin) continue
    const p = stream.el.querySelector('p.secp')
    if (!p) continue
    stream.secp = p
    const need = new Set()
    for (const pg of pages) {
      const r = pg.secs.get(stream)
      if (!r || r[1] <= r[0]) continue
      const per = Math.ceil((r[1] - r[0]) / stream.cols)
      for (let c = 0; c < stream.cols; c++) {
        const a = r[0] + c * per,
          b = Math.min(r[1], a + per)
        if (b <= a) continue
        need.add(a)
        need.add(b + 1)
      }
    }
    stream.lineStart = new Map()
    const sr = p.getBoundingClientRect()
    const notes = (stream.noteList || []).slice().sort((x, y) => x.start - y.start)
    for (const L of need) {
      if (L <= 0) stream.lineStart.set(L, { atStart: true })
      else if (L >= stream.total) stream.lineStart.set(L, { atEnd: true })
      else stream.lineStart.set(L, findLineStart(stream, notes, L, sr))
    }
  }
}

function findLineStart(stream, notes, lineIndex, sr) {
  const lineTop = sr.top + lineIndex * stream.lh
  let lo = 0,
    hi = notes.length
  while (lo < hi) {
    const m = (lo + hi) >> 1
    if (notes[m].start <= lineIndex) lo = m + 1
    else hi = m
  }
  let k = lo - 1
  if (k >= 0 && notes[k].start === lineIndex && stream.lineStarts && stream.lineStarts.has(lineIndex))
    return { before: notes[k].el }
  while (k >= 0 && notes[k].start >= lineIndex) k--
  if (k < 0) return { atStart: true }
  const el = notes[k].el
  const chars = []
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  let tn
  while ((tn = w.nextNode())) for (let i = 0; i < tn.data.length; i++) chars.push(tn, i)
  const n = chars.length / 2
  const rng = document.createRange()
  const topOf = i => {
    rng.setStart(chars[2 * i], chars[2 * i + 1])
    rng.setEnd(chars[2 * i], chars[2 * i + 1] + 1)
    const rs = rng.getClientRects()
    for (const r of rs) if (r.height > 0) return r.top + r.height / 2
    return -Infinity
  }
  // חיפוש בינארי: התו הראשון שמרכזו מתחת לתחילת השורה
  let a = 0,
    b = n
  while (a < b) {
    const m = (a + b) >> 1
    if (topOf(m) >= lineTop) b = m
    else a = m + 1
  }
  // דילוג על רווחים בתחילת השורה
  while (a < n && /\s/.test(chars[2 * a].data[chars[2 * a + 1]])) a++
  if (a >= n) {
    // השורה מתחילה אחרי ההערה הזו
    const next = notes[k + 1]
    return next ? { before: next.el } : { atEnd: true }
  }
  return { node: chars[2 * a], offset: chars[2 * a + 1] }
}

function runInClone(stream, la, lb) {
  const p = stream.secp
  const range = document.createRange()
  const s = stream.lineStart.get(la) || { atStart: true }
  const e = stream.lineStart.get(lb + 1) || { atEnd: true }
  if (s.atStart) range.setStart(p, 0)
  else if (s.atEnd) range.setStart(p, p.childNodes.length)
  else if (s.before) range.setStartBefore(s.before)
  else range.setStart(s.node, s.offset)
  if (e.atEnd) range.setEnd(p, p.childNodes.length)
  else if (e.atStart) range.setEnd(p, 0)
  else if (e.before) range.setEndBefore(e.before)
  else range.setEnd(e.node, e.offset)
  const c = p.cloneNode(false)
  c.append(range.cloneContents())
  c.style.cssText = 'position:absolute;top:0;right:0;margin:0;width:100%'
  return c
}
