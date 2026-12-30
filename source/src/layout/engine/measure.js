// מבנה הפריסה (geometry) ובניית הזרמים ומדידתם
import { computeNumbering, listLabels, leadRange } from '../../editor/plugins.js'
import { MM } from '../../util.js'
import { measureCSS } from '../pagecss.js'
import { decorateRule, ruleStyle } from '../../doc/notelook.js'
import { borderJoins } from '../../doc/borderjoin.js'
import { PT, makeSerializer } from './serialize.js'
import { fitTabsIn } from '../tabfit.js'
import { cacheGeo } from './lines.js'

// ---------- מבנה הפריסה ----------
export function geometry(meta, pageIndex) {
  const L = meta.layout,
    P = L.page
  const pw = P.w * MM,
    ph = P.h * MM
  const odd = (pageIndex + (P.firstPage || 1)) % 2 === 1
  // ספר עברי: עמוד אי-זוגי הוא עמוד שמאלי, השדרה בצד ימין
  const spineRight = odd
  // תוספת כריכה (gutter) נוספת לשוליים הפנימיים
  const inner = P.inner + (P.gutter || 0)
  const mR = (P.mirror ? (spineRight ? inner : P.outer) : inner) * MM
  const mL = (P.mirror ? (spineRight ? P.outer : inner) : P.outer) * MM
  const cw = pw - mR - mL
  const ch = ph - P.top * MM - P.bottom * MM
  return { pw, ph, mR, mL, cw, ch, top: P.top * MM, bottom: P.bottom * MM, odd, spineRight }
}

export function sectionSide(sec, g) {
  if (sec.position === 'right') return 'right'
  if (sec.position === 'left') return 'left'
  if (sec.position === 'inner') return g.spineRight ? 'right' : 'left'
  if (sec.position === 'outer') return g.spineRight ? 'left' : 'right'
  return null
}

// ---------- בניית הזרמים ומדידה ----------
export async function measure(doc, meta, measureRoot) {
  const L = meta.layout
  const prof = (meta.profiles || []).find(p => p.id === meta.profile) || { hide: [] }
  const sections = L.sections.map(s => ({ ...s, position: (prof.hide || []).includes(s.id) ? 'hidden' : s.position }))
  const secBySys = new Map()
  for (const s of sections) for (const id of s.systems) secBySys.set(id, s)
  const sysMap = new Map(meta.systems.map(s => [s.id, s]))
  const num = computeNumbering(doc, meta)
  // רשומות תוכן עניינים
  const tocEntries = []
  doc.forEach(n => {
    if (n.type.name === 'heading') {
      const pre = num.heads.get(n.attrs.id)
      tocEntries.push({ id: n.attrs.id, level: n.attrs.level, text: (pre ? pre + ' ' : '') + n.textContent })
    }
  })
  const ctx = {
    meta,
    num,
    headings: [],
    tocEntries,
    joins: borderJoins(doc, meta),
    secOf: id => secBySys.get(id),
    sys: id => sysMap.get(id) || { markSize: 0.75 }
  }
  const ser = makeSerializer(ctx)

  const root = document.createElement('div')
  measureRoot.replaceChildren(root)
  const style = document.createElement('style')
  style.textContent = measureCSS(meta, root)
  root.append(style)

  const g = geometry(meta, 0)
  const sides = sections.filter(s => ['inner', 'outer', 'right', 'left'].includes(s.position) && s.systems.length)
  const hasSides = new Set(sides.map(s => (s.position === 'inner' || s.position === 'outer' ? s.position : s.position)))
    .size
  const sideW = g.cw * (L.body.sideWidth || 0.26)
  const sideGap = (L.body.sideGap || 5) * MM
  const nSides = Math.min(2, sides.length)
  const bodyW = g.cw - nSides * (sideW + sideGap)

  // זרם הגוף
  const body = document.createElement('div')
  body.className = 'ky-doc pv stream body-stream'
  body.style.width = bodyW + 'px'
  body.append(ser.serializeFragment(doc.content))
  // הערות סוף בסוף הגוף
  const order = num.order
  const nodeById = new Map()
  doc.descendants(n => {
    if (n.type.name === 'note') nodeById.set(n.attrs.id, n)
    return true
  })
  for (const sec of sections.filter(s => s.position === 'end')) {
    const ids = order.filter(id => sec.systems.includes(num.labels.get(id).sys))
    if (!ids.length) continue
    const t = document.createElement('div')
    t.className = 'endtitle'
    t.textContent = sec.title
    body.append(t)
    for (const id of ids) body.append(renderNote(id, sec, 'p'))
  }
  root.append(body)
  // תוויות רשימות
  const labels = listLabels(doc)
  const lis = body.querySelectorAll('li')
  lis.forEach((li, i) => {
    if (labels[i]) li.dataset.label = labels[i].label
  })
  fitTabsIn(body)

  function renderNote(id, sec, tag) {
    const node = nodeById.get(id)
    const l = num.labels.get(id)
    const e = document.createElement(tag)
    e.className = 'sn'
    e.dataset.nid = id
    const lab = document.createElement('span')
    lab.className = 'sl' + (sec.labelBold ? ' b' : '')
    lab.textContent = l ? l.label : ''
    if (lab.textContent) e.append(lab, ' ')
    const frag = ser.serializeFragment(node.content)
    if (sec.lead && sec.lead !== 'none') {
      const r = leadRange(
        node,
        sec.lead === 'words' ? sec.leadN || 2 : 0,
        sec.lead === 'until' ? sec.leadTo || '.' : null
      )
      if (r && r.to > 0) {
        const lead = document.createElement('span')
        lead.className = 'nlead'
        lead.append(ser.serializeFragment(node.content.cut(0, r.to)))
        e.append(lead, ser.serializeFragment(node.content.cut(r.to)))
      } else e.append(frag)
    } else e.append(frag)
    return e
  }

  // זרמי מדורים
  const streams = []
  for (const sec of sections) {
    if (!['bottom', 'inner', 'outer', 'right', 'left', 'margin'].includes(sec.position)) continue
    const ids = order.filter(id => sec.systems.includes(num.labels.get(id).sys))
    const isSide = ['inner', 'outer', 'right', 'left'].includes(sec.position)
    const cols = isSide || sec.position === 'margin' ? 1 : Math.max(1, sec.columns || 1)
    const gap = 5 * MM
    let w
    if (isSide) w = sideW
    else if (sec.position === 'margin') w = Math.max(40, Math.min(g.mR, g.mL) - 6 * MM)
    else w = (g.cw * (sec.widthFrac || 1) - (cols - 1) * gap) / cols
    const lh = Math.round(sec.fontSize * PT * sec.lh * 100) / 100
    const el = document.createElement('div')
    el.className = 'ky-doc pv stream sec-stream' + (sec.runIn ? ' runin' : ' sep')
    el.style.cssText = `width:${w}px;font-size:${sec.fontSize}pt;line-height:${lh}px;font-family:"${sec.font}","Noto Serif Hebrew",serif`
    if (sec.position === 'margin') el.classList.add('margin-stream')
    if (sec.align && sec.align !== 'justify') el.style.textAlign = sec.align
    const customRules =
      meta.systems.some(
        s => s.separator || s.ruleWidth || s.ruleColor || s.ruleThickness || s.ruleSpace || s.sepLabel
      ) && sec.position !== 'margin'
    let previous = null,
      run = null
    for (const id of ids) {
      const sysId = nodeById.get(id).attrs.sys
      if (customRules && sysId !== previous) {
        const rule = document.createElement('div')
        rule.className = 'pw-sep series-rule'
        rule.dataset.k = ruleStyle(meta, sysId)
        rule.style.height = rule.dataset.k === 'none' ? '0' : lh + 'px'
        decorateRule(
          rule,
          meta.systems.find(s => s.id === sysId)
        )
        el.append(rule)
        run = null
      }
      if (sec.runIn && !run) {
        run = document.createElement('p')
        run.className = 'secp'
        el.append(run)
      }
      if (run?.childNodes.length) run.append(' ')
      const host = run || el
      host.append(renderNote(id, sec, run ? 'span' : 'div'))
      previous = sysId
    }
    root.append(el)
    streams.push({ sec, el, ids, cols, w, lh, gap, isSide, margin: sec.position === 'margin' })
  }

  // המתנה לגופנים
  try {
    await document.fonts.ready
  } catch (e) {}

  // הזחת שורה שנייה: מודדים את מיקום המילה השנייה בשורה הראשונה
  applyIndent2(root)

  // ---- מדידת הגוף ----
  const bRect = body.getBoundingClientRect()
  const blocks = []
  const cands = new Set()
  const forced = new Set()
  const keepRanges = []
  const bodyEnd = bRect.height
  const kids = [...body.children]
  const issues = []
  for (let i = 0; i < kids.length; i++) {
    const el = kids[i]
    const kr = el.getBoundingClientRect()
    const top = Math.round((kr.top - bRect.top) * 100) / 100,
      h = kr.height
    blocks.push({ el, top, bottom: top + h })
    if (el.classList.contains('pagebreak')) {
      forced.add(top)
      cands.add(top)
      continue
    }
    cands.add(top)
    // שורות בתוך פסקאות (גם ברשימות)
    const tbs = el.matches('p,.sn') ? [el] : [...el.querySelectorAll(':scope li > p, :scope > blockquote > p')]
    for (const tb of tbs) {
      const cs = getComputedStyle(tb)
      const lh = parseFloat(cs.lineHeight)
      if (!lh) continue
      const r = tb.getBoundingClientRect()
      const ttop = r.top - bRect.top + parseFloat(cs.paddingTop)
      const hh = r.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)
      const lines = Math.round(hh / lh)
      if (Math.abs(lines * lh - hh) > 2) continue // שורות בגובה לא אחיד – שוברים רק בין פסקאות
      const wd = tb.dataset.widow // לפסקה
      const widowLines = wd === '0' ? 1 : wd === '1' ? Math.max(2, meta.layout.widows || 2) : meta.layout.widows || 2,
        orphanLines = wd === '0' ? 1 : wd === '1' ? Math.max(2, meta.layout.orphans || 2) : meta.layout.orphans || 2
      for (let k = orphanLines; k <= lines - widowLines; k++) cands.add(Math.round((ttop + k * lh) * 100) / 100)
    }
    // כותרת נשמרת עם מה שאחריה
    if (/^H[1-4]$/.test(el.tagName) || el.dataset.keepnext || el.classList.contains('endtitle')) {
      const next = kids[i + 1]
      if (next) {
        const nl = parseFloat(getComputedStyle(next).lineHeight) || 20
        const nr = next.getBoundingClientRect()
        keepRanges.push([top + 0.5, nr.top - bRect.top + Math.min(nr.height, 2 * nl) + 0.5])
      }
    }
  }
  cands.add(bodyEnd)
  let candList = [...cands].filter(y => !keepRanges.some(([a, b]) => y > a && y < b)).sort((a, b) => a - b)

  // ציונים בגוף
  const markers = []
  body.querySelectorAll('.nmark[data-nid]').forEach(m => {
    const r = m.getBoundingClientRect()
    if (!r.height && !r.width) return
    markers.push({ id: m.dataset.nid, y: r.top + r.height / 2 - bRect.top })
  })
  markers.sort((a, b) => a.y - b.y)

  // ---- מדידת זרמי המדורים ----
  const noteInfo = new Map() // nid -> {stream, start, end}
  for (const stream of streams) {
    const r0 = stream.el.getBoundingClientRect()
    stream.total = Math.ceil((stream.el.scrollHeight - 0.5) / stream.lh)
    stream.el.querySelectorAll('.sn[data-nid]').forEach(n => {
      if (!stream.ids.includes(n.dataset.nid)) return
      const rects = [...n.getClientRects()]
      if (!rects.length) return
      let top = Infinity,
        bot = -Infinity
      for (const r of rects) {
        if (r.height === 0) continue
        top = Math.min(top, r.top)
        bot = Math.max(bot, r.bottom)
      }
      if (top === Infinity) return
      const fr = rects.find(r => r.height > 0)
      const startLine = Math.floor((fr.top - r0.top) / stream.lh + 0.05)
      if (!stream.sec.runIn || fr.right >= r0.right - 3)
        (stream.lineStarts = stream.lineStarts || new Set()).add(startLine)
      top -= r0.top
      bot -= r0.top
      const info = {
        st: stream,
        el: n,
        start: Math.floor(top / stream.lh + 0.05),
        end: Math.min(stream.total, Math.ceil(bot / stream.lh - 0.05))
      }
      noteInfo.set(n.dataset.nid, info)
      ;(stream.noteList = stream.noteList || []).push(info)
    })
  }
  // הערות מקוננות: שייכות לעמוד של ההערה העליונה
  const rootOf = id => {
    let l = num.labels.get(id)
    let cur = id
    while (l && l.parent) {
      cur = l.parent
      l = num.labels.get(cur)
    }
    return cur
  }
  const descendants = new Map()
  for (const id of order) {
    const r = rootOf(id)
    if (!descendants.has(r)) descendants.set(r, [])
    descendants.get(r).push(id)
  }

  cacheGeo(body)
  for (const stream of streams) cacheGeo(stream.el)
  const heads = [...body.querySelectorAll('h1,h2,h3,h4')].map(h => ({
    top: h.getBoundingClientRect().top - bRect.top,
    id: h.dataset.bid,
    level: +h.tagName[1],
    text: h.textContent.trim()
  }))

  return {
    body,
    bodyW,
    bodyEnd,
    blocks,
    candList,
    forced,
    markers,
    streams,
    noteInfo,
    descendants,
    sections,
    sideW,
    sideGap,
    heads,
    num,
    issues,
    root
  }
}

function applyIndent2(root) {
  const ps = root.querySelectorAll('p.i2')
  // קריאה אחת, כתיבה אחת – למניעת חישובים חוזרים
  const ws = []
  ps.forEach(p => {
    const f2 = p.querySelector(':scope > .i2b')
    if (!f2) return
    const pr = p.getBoundingClientRect()
    const cs = getComputedStyle(p)
    const lh = parseFloat(cs.lineHeight)
    // מציאת המילה השנייה: התחלת התו שאחרי הרווח הראשון בשורה הראשונה
    const w = secondWordOffset(p, pr, cs, lh)
    ws.push([f2, w, lh])
  })
  for (const [f2, w, lh] of ws) {
    f2.style.width = (w > 0 ? w : 0) + 'px'
    f2.style.height = lh + 'px'
    f2.previousSibling.style.height = lh + 'px'
  }
}

function secondWordOffset(p, pr, cs, lh) {
  const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT)
  let seenWord = false,
    node
  const firstLineBottom = pr.top + parseFloat(cs.paddingTop) + lh + 1
  const startEdge = pr.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth || 0)
  while ((node = walker.nextNode())) {
    if (node.parentElement.closest('.nmark')) {
      continue
    }
    const t = node.data
    for (let i = 0; i < t.length; i++) {
      const isSpace = /\s/.test(t[i])
      if (!seenWord) {
        if (!isSpace) seenWord = true
        continue
      }
      if (isSpace) continue
      // i: התו הראשון של המילה השנייה
      const prev = t[i - 1]
      if (i > 0 && !/\s/.test(prev)) continue
      const rng = document.createRange()
      rng.setStart(node, i)
      rng.setEnd(node, i + 1)
      const r = rng.getBoundingClientRect()
      if (r.top > firstLineBottom) return 0 // המילה השנייה בשורה הבאה – שורה ראשונה עם מילה אחת
      const off = startEdge - r.right
      // אם לא נשאר רוחב שימושי – ללא הזחה
      if (off > pr.width * 0.6) return 0
      return off
    }
  }
  return 0
}
