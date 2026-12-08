// מנוע העימוד של ״כתביא״
// שיטה: גוף החיבור וכל מדור הערות מוצגים פעם אחת כ״זרם״ רציף ברוחב הטור שלהם.
// העמודים הם חלונות חיתוך לתוך הזרמים, בגבולות שורה, כך ששבירת השורות והיישור זהים לחלוטין
// בכל מקום, והמדידה נעשית פעם אחת.
import { DOMSerializer } from 'prosemirror-model'
import { schema } from '../doc/schema.js'
import { computeNumbering, listLabels, leadRange, styleOf } from '../editor/plugins.js'
import { MM, gematria, formatNumber } from '../util.js'
import { docCSS } from '../doc/docstyles.js'
import { templateLayout, ensureSystemsAssigned } from '../doc/model.js'
import { decorateRule, ruleStyle, sideConf, sideIsLeft, styleSide } from '../doc/notelook.js'
import { ImageFigure } from '../editor/figure.js'

const PT = 96 / 72

// ---------- סידור (serialization) ----------
export function makeSerializer(ctx) {
  const nodes = DOMSerializer.nodesFromSchema(schema)
  const marks = DOMSerializer.marksFromSchema(schema)
  let ser
  const o = {
    ...nodes,
    paragraph(node) {
      const spec = schema.nodes.paragraph.spec.toDOM(node)
      const { dom, contentDOM } = DOMSerializer.renderSpec(document, spec)
      const st = styleOf(ctx.meta, node) || {}
      const n = node.attrs.lead != null ? node.attrs.lead : (st.lead || 0)
      const r = leadRange(node, n, node.attrs.leadEnd)
      if (node.attrs.indent2 != null ? node.attrs.indent2 : st.indent2) {
        dom.classList.add('i2')
        const f1 = document.createElement('span'); f1.className = 'i2a'
        const f2 = document.createElement('span'); f2.className = 'i2b'
        contentDOM.append(f1, f2)
      }
      if (node.attrs.dropcap) dom.classList.add('dropcap')
      if (r && r.to > 0) {
        const lead = document.createElement('span'); lead.className = 'lead'
        lead.append(ser.serializeFragment(node.content.cut(0, r.to)))
        contentDOM.append(lead, ser.serializeFragment(node.content.cut(r.to)))
      } else contentDOM.append(ser.serializeFragment(node.content))
      if (!node.content.size) contentDOM.append(document.createElement('br'))
      return { dom }
    },
    heading(node) {
      const spec = schema.nodes.heading.spec.toDOM(node)
      const { dom, contentDOM } = DOMSerializer.renderSpec(document, spec)
      const deco = node.attrs.deco || (ctx.meta.styles.heading[node.attrs.level] || {}).deco
      if (deco) dom.classList.add('deco-' + deco)
      const pre = ctx.num.heads.get(node.attrs.id)
      if (pre) { const s = document.createElement('span'); s.className = 'hnum'; s.textContent = pre; contentDOM.append(s) }
      const t = document.createElement('span'); t.className = 'ht'
      t.append(ser.serializeFragment(node.content))
      contentDOM.append(t)
      ctx.headings.push({ id: node.attrs.id, level: node.attrs.level, text: (pre ? pre + ' ' : '') + node.textContent })
      return { dom }
    },
    note(node) {
      const sec = ctx.secOf(node.attrs.sys)
      if (ctx.sys(node.attrs.sys).nestedOnly) {
        const span = document.createElement('span'); span.className = 'pw-nested-text'
        span.append((ctx.num.labels.get(node.attrs.id)?.mark || '‹›') + ' (', ser.serializeFragment(node.content), ')')
        return { dom: span }
      }
      const pos = sec ? sec.position : 'hidden'
      if (pos === 'hidden') { const s = document.createElement('span'); s.className = 'nhid'; return { dom: s } }
      if (pos === 'inline') {
        const s = document.createElement('span'); s.className = 'inl-note'; s.dataset.nid = node.attrs.id
        s.append('(', ser.serializeFragment(node.content), ')')
        return { dom: s }
      }
      const sys = ctx.sys(node.attrs.sys)
      const l = ctx.num.labels.get(node.attrs.id)
      const s = document.createElement('span')
      s.className = 'nmark' + (sys.raise ? ' raise' : '')
      s.dataset.nid = node.attrs.id
      s.dataset.sys = node.attrs.sys
      s.textContent = l ? l.mark : ''
      s.style.fontSize = (sys.markSize || 0.75) + 'em'
      return { dom: s }
    },
    toc(node) {
      const d = document.createElement('div'); d.className = 'toc'; d.dataset.bid = node.attrs.id
      const h = document.createElement('div'); h.className = 'toc-title'; h.textContent = node.attrs.title || 'תוכן העניינים'
      d.append(h)
      for (const e of ctx.tocEntries) {
        if (e.level > (node.attrs.depth || 2)) continue
        const row = document.createElement('div'); row.className = 'toc-row toc-l' + e.level; row.dataset.target = e.id
        const t = document.createElement('span'); t.className = 'toc-t'; t.textContent = e.text
        const dots = document.createElement('span'); dots.className = 'toc-dots'
        const p = document.createElement('span'); p.className = 'tocp'; p.dataset.target = e.id; p.textContent = '000'
        row.append(t, dots, p); d.append(row)
      }
      return { dom: d }
    },
    page_break(node) { const d = document.createElement('div'); d.className = 'pagebreak'; d.dataset.bid = node.attrs.id; return { dom: d } },
    image(node) { return DOMSerializer.renderSpec(document, ImageFigure.spec(node.attrs)) },
  }
  ser = new DOMSerializer(o, marks)
  return ser
}

// ---------- מבנה הפריסה ----------
export function geometry(meta, pageIndex) {
  const L = meta.layout, P = L.page
  const pw = P.w * MM, ph = P.h * MM
  const odd = (pageIndex + (P.firstPage || 1)) % 2 === 1
  // ספר עברי: עמוד אי-זוגי הוא עמוד שמאלי, השדרה בצד ימין
  const spineRight = odd
  // תוספת כריכה (gutter) נוספת לשוליים הפנימיים (מ־1.9)
  const inner = P.inner + (P.gutter || 0)
  const mR = (P.mirror ? (spineRight ? inner : P.outer) : inner) * MM
  const mL = (P.mirror ? (spineRight ? P.outer : inner) : P.outer) * MM
  const cw = pw - mR - mL
  const ch = ph - P.top * MM - P.bottom * MM
  return { pw, ph, mR, mL, cw, ch, top: P.top * MM, bottom: P.bottom * MM, odd, spineRight }
}

function sectionSide(sec, g) {
  if (sec.position === 'right') return 'right'
  if (sec.position === 'left') return 'left'
  if (sec.position === 'inner') return g.spineRight ? 'right' : 'left'
  if (sec.position === 'outer') return g.spineRight ? 'left' : 'right'
  return null
}

// ---------- בניית הזרמים ומדידה ----------
export async function measure(doc, meta, root) {
  const L = meta.layout
  const prof = (meta.profiles || []).find(p => p.id === meta.profile) || { hide: [] }
  const sections = L.sections.map(s => ({ ...s, position: (prof.hide || []).includes(s.id) ? 'hidden' : s.position }))
  const secBySys = new Map()
  for (const s of sections) for (const id of s.systems) secBySys.set(id, s)
  const sysMap = new Map(meta.systems.map(s => [s.id, s]))
  const num = computeNumbering(doc, meta)
  // רשומות תוכן עניינים
  const tocEntries = []
  doc.forEach(n => { if (n.type.name === 'heading') { const pre = num.heads.get(n.attrs.id); tocEntries.push({ id: n.attrs.id, level: n.attrs.level, text: (pre ? pre + ' ' : '') + n.textContent }) } })
  const ctx = { meta, num, headings: [], tocEntries, secOf: id => secBySys.get(id), sys: id => sysMap.get(id) || { markSize: 0.75 } }
  const ser = makeSerializer(ctx)

  root.innerHTML = ''
  const style = document.createElement('style')
  style.textContent = docCSS(meta, '.pv')
  root.append(style)

  const g = geometry(meta, 0)
  const sides = sections.filter(s => ['inner', 'outer', 'right', 'left'].includes(s.position) && s.systems.length)
  const hasSides = new Set(sides.map(s => s.position === 'inner' || s.position === 'outer' ? s.position : s.position)).size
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
  doc.descendants(n => { if (n.type.name === 'note') nodeById.set(n.attrs.id, n); return true })
  for (const sec of sections.filter(s => s.position === 'end')) {
    const ids = order.filter(id => sec.systems.includes(num.labels.get(id).sys))
    if (!ids.length) continue
    const t = document.createElement('div'); t.className = 'endtitle'; t.textContent = sec.title
    body.append(t)
    for (const id of ids) body.append(renderNote(id, sec, 'p'))
  }
  root.append(body)
  // תוויות רשימות
  const ll = listLabels(doc)
  const lis = body.querySelectorAll('li')
  lis.forEach((li, i) => { if (ll[i]) li.dataset.label = ll[i].label })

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
      const r = leadRange(node, sec.lead === 'words' ? (sec.leadN || 2) : 0, sec.lead === 'until' ? '.' : null)
      if (r && r.to > 0) {
        const lead = document.createElement('span'); lead.className = 'nlead'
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
    const customRules = meta.systems.some(s => s.separator || s.ruleWidth || s.ruleColor || s.ruleThickness || s.ruleSpace) && sec.position !== 'margin'
    let previous = null, run = null
    for (const id of ids) {
      const sid = nodeById.get(id).attrs.sys
      if (customRules && sid !== previous) {
        const rule = document.createElement('div')
        rule.className = 'pw-sep series-rule'; rule.dataset.k = ruleStyle(meta, sid)
        rule.style.height = rule.dataset.k === 'none' ? '0' : lh + 'px'
        decorateRule(rule,meta.systems.find(s => s.id===sid))
        el.append(rule); run = null
      }
      if (sec.runIn && !run) { run = document.createElement('p'); run.className = 'secp'; el.append(run) }
      if (run?.childNodes.length) run.append(' ')
      const host = run || el
      host.append(renderNote(id, sec, run ? 'span' : 'div'))
      previous = sid
    }
    root.append(el)
    streams.push({ sec, el, ids, cols, w, lh, gap, isSide, margin: sec.position === 'margin' })
  }

  // המתנה לגופנים
  try { await document.fonts.ready } catch (e) { }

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
    const top = Math.round((kr.top - bRect.top) * 100) / 100, h = kr.height
    blocks.push({ el, top, bottom: top + h })
    if (el.classList.contains('pagebreak')) { forced.add(top); cands.add(top); continue }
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
      const wo = meta.layout.widows || 2, or = meta.layout.orphans || 2
      for (let k = or; k <= lines - wo; k++) cands.add(Math.round((ttop + k * lh) * 100) / 100)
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
  for (const st of streams) {
    const r0 = st.el.getBoundingClientRect()
    st.total = Math.ceil((st.el.scrollHeight - 0.5) / st.lh)
    st.el.querySelectorAll('.sn[data-nid]').forEach(n => {
      if (!st.ids.includes(n.dataset.nid)) return
      const rects = [...n.getClientRects()]
      if (!rects.length) return
      let top = Infinity, bot = -Infinity
      for (const r of rects) { if (r.height === 0) continue; top = Math.min(top, r.top); bot = Math.max(bot, r.bottom) }
      if (top === Infinity) return
      const fr = rects.find(r => r.height > 0)
      const startLine = Math.floor((fr.top - r0.top) / st.lh + 0.05)
      if (!st.sec.runIn || fr.right >= r0.right - 3) (st.lineStarts = st.lineStarts || new Set()).add(startLine)
      top -= r0.top; bot -= r0.top
      const info = { st, el: n, start: Math.floor(top / st.lh + 0.05), end: Math.min(st.total, Math.ceil(bot / st.lh - 0.05)) }
      noteInfo.set(n.dataset.nid, info)
      ;(st.noteList = st.noteList || []).push(info)
    })
  }
  // הערות מקוננות: שייכות לעמוד של ההערה העליונה
  const rootOf = id => { let l = num.labels.get(id); let cur = id; while (l && l.parent) { cur = l.parent; l = num.labels.get(cur) } return cur }
  const descendants = new Map()
  for (const id of order) { const r = rootOf(id); if (!descendants.has(r)) descendants.set(r, []); descendants.get(r).push(id) }

  cacheGeo(body)
  for (const st of streams) cacheGeo(st.el)
  const heads = [...body.querySelectorAll('h1,h2,h3,h4')].map(h => ({ top: h.getBoundingClientRect().top - bRect.top, id: h.dataset.bid, level: +h.tagName[1], text: h.textContent.trim() }))

  return { body, bodyW, bodyEnd, blocks, candList, forced, markers, streams, noteInfo, descendants, sections, sideW, sideGap, heads, num, issues, root }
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
  let seenWord = false, node
  const firstLineBottom = pr.top + parseFloat(cs.paddingTop) + lh + 1
  const startEdge = pr.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth || 0)
  while ((node = walker.nextNode())) {
    if (node.parentElement.closest('.nmark')) { continue }
    const t = node.data
    for (let i = 0; i < t.length; i++) {
      const isSpace = /\s/.test(t[i])
      if (!seenWord) { if (!isSpace) seenWord = true; continue }
      if (isSpace) continue
      // i: התו הראשון של המילה השנייה
      const prev = t[i - 1]
      if (i > 0 && !/\s/.test(prev)) continue
      const rng = document.createRange()
      rng.setStart(node, i); rng.setEnd(node, i + 1)
      const r = rng.getBoundingClientRect()
      if (r.top > firstLineBottom) return 0 // המילה השנייה בשורה הבאה – שורה ראשונה עם מילה אחת
      const off = startEdge - r.right
      // אם לא נשאר רוחב שימושי – ללא הזחה
      if (off > (pr.width * 0.6)) return 0
      return off
    }
  }
  return 0
}

// ---------- חלוקה לעמודים ----------
export function paginate(meta, M) {
  const L = meta.layout
  const g = geometry(meta, 0)
  const H = g.ch
  const streams = M.streams.filter(s => !s.margin)
  const bottom = streams.filter(s => !s.isSide)
  const side = streams.filter(s => s.isSide)
  const gapNotes = (L.notesGap || 3) * MM
  // קבוצות מדורים בתחתית (צד לצד)
  const groups = []
  for (const s of bottom) {
    if (s.sec.sideBySide && groups.length) groups[groups.length - 1].push(s)
    else groups.push([s])
  }
  const titleH = s => s.sec.showTitle ? s.lh * 1.15 : 0
  const secH = (s, lines) => lines > 0 ? titleH(s) + Math.ceil(lines / s.cols) * s.lh : 0
  const gapGroup = 2 * MM

  const cur = new Map(streams.map(s => [s, 0]))
  const pend = new Map(streams.map(s => [s, 0]))

  function heightFor(bodyH, need) {
    let bottomH = 0
    for (const grp of groups) {
      let gh = 0
      for (const s of grp) gh = Math.max(gh, secH(s, need.get(s) - cur.get(s)))
      if (gh > 0) bottomH += gh + (bottomH ? gapGroup : 0)
    }
    let sideH = 0
    for (const s of side) sideH = Math.max(sideH, secH(s, need.get(s) - cur.get(s)))
    const areaH = Math.max(bodyH, sideH)
    return areaH + (bottomH ? bottomH + gapNotes : 0)
  }
  function applyMarker(need, mk) {
    const ids = M.descendants.get(mk.id) || [mk.id]
    for (const id of ids) {
      const ni = M.noteInfo.get(id)
      if (ni && !ni.st.margin) need.set(ni.st, Math.max(need.get(ni.st), ni.end))
    }
  }

  const pages = []
  let y0 = 0, mi = 0
  const cands = M.candList
  let guard = 0
  while (guard++ < 5000) {
    const bodyLeft = y0 < M.bodyEnd - 1
    const notesLeft = streams.some(s => cur.get(s) < (bodyLeft ? pend.get(s) : s.total))
    if (!bodyLeft && !notesLeft) break
    let best = null
    const need = new Map(pend)
    if (!bodyLeft) for (const s of streams) need.set(s, s.total)
    let j = mi
    let firstC = null
    if (bodyLeft) {
      for (const c of cands) {
        if (c <= y0 + 0.5) continue
        if (firstC == null) firstC = c
        while (j < M.markers.length && M.markers[j].y < c) { applyMarker(need, M.markers[j]); j++ }
        const bodyH = c - y0
        if (bodyH > H + 0.5) break
        if (heightFor(bodyH, need) <= H + 0.5) best = { c, need: new Map(need), j }
        if (M.forced.has(c)) break
      }
      // אחרי הגוף – כל ההערות שנותרו
    } else {
      if (heightFor(0, need) <= H + 0.5) best = { c: y0, need: new Map(need), j }
    }
    const page = { y0, y1: y0, secs: new Map(), partial: false }
    if (best) {
      page.y1 = best.c
      for (const s of streams) { page.secs.set(s, [cur.get(s), best.need.get(s)]); cur.set(s, best.need.get(s)); pend.set(s, best.need.get(s)) }
      mi = best.j
    } else {
      // חלוקה חלקית: מעט גוף, ההערות ממשיכות לעמוד הבא
      page.partial = true
      let c = bodyLeft ? firstC : y0
      if (c != null && c - y0 > H) { c = y0 + H; M.issues.push({ kind: 'clip', page: pages.length, msg: 'רכיב גבוה מגובה העמוד נחתך' }) }
      if (c == null) c = M.bodyEnd
      const need2 = new Map(pend)
      if (!bodyLeft) for (const s of streams) need2.set(s, s.total)
      let k = mi
      while (k < M.markers.length && M.markers[k].y < c) { applyMarker(need2, M.markers[k]); k++ }
      mi = k
      const bodyH = c - y0
      let remaining = H - bodyH - gapNotes
      for (const grp of groups) {
        let gh = 0
        for (const s of grp) {
          const want = need2.get(s) - cur.get(s)
          if (want <= 0) { page.secs.set(s, [cur.get(s), cur.get(s)]); continue }
          const fitLines = Math.max(0, Math.floor((remaining - titleH(s) + 0.5) / s.lh)) * s.cols
          const show = Math.max(0, Math.min(want, fitLines))
          page.secs.set(s, [cur.get(s), cur.get(s) + show])
          gh = Math.max(gh, secH(s, show))
        }
        if (gh > 0) remaining -= gh + gapGroup
      }
      const bottomUsed = H - remaining - gapNotes
      for (const s of side) {
        const want = need2.get(s) - cur.get(s)
        const cap = Math.max(0, Math.floor((H - Math.max(0, bottomUsed - bodyH) - titleH(s)) / s.lh))
        const show = Math.max(0, Math.min(want, cap))
        page.secs.set(s, [cur.get(s), cur.get(s) + show])
      }
      for (const s of streams) { const [, b] = page.secs.get(s) || [cur.get(s), cur.get(s)]; cur.set(s, b); pend.set(s, Math.max(pend.get(s), need2.get(s))) }
      page.y1 = c
      // מניעת לולאה אינסופית
      if (page.y1 <= y0 && ![...page.secs.values()].some(([a, b]) => b > a)) {
        for (const s of streams) { const t = bodyLeft ? pend.get(s) : s.total; page.secs.set(s, [cur.get(s), t]); cur.set(s, t) }
        M.issues.push({ kind: 'overflow', page: pages.length, msg: 'לא נמצא מקום להערות – הוצגו בחריגה' })
      }
    }
    pages.push(page)
    y0 = page.y1
  }
  return pages
}

// ---------- בניית עמודים ----------
export function buildPages(meta, M, pages, container, opts = {}) {
  const L = meta.layout, P = L.page
  container.innerHTML = ''
  const style = document.createElement('style')
  style.textContent = docCSS(meta, '.pv')
  container.append(style)
  // מספרי עמודים לתוכן העניינים
  const headPage = new Map()
  for (const h of M.heads) {
    const i = pages.findIndex(p => h.top >= p.y0 - 0.5 && h.top < p.y1 - 0.5)
    if (i >= 0) headPage.set(h.id, i)
  }
  M.body.querySelectorAll('.tocp').forEach(t => {
    const i = headPage.get(t.dataset.target)
    t.textContent = i != null ? pageLabel(meta, i) : ''
  })
  const out = []
  pages.forEach((pg, i) => {
    const g = geometry(meta, i)
    const page = document.createElement('div')
    page.className = 'page ' + (g.odd ? 'odd' : 'even')
    page.dataset.page = i
    page.style.width = g.pw + 'px'
    page.style.height = g.ph + 'px'
    // צדדים
    const sidesHere = M.streams.filter(s => s.isSide)
    let rightOff = g.mR, leftOff = g.mL
    const sideLayout = []
    for (const s of sidesHere) {
      const side = sectionSide(s.sec, g)
      if (side === 'right') { sideLayout.push({ s, right: rightOff }); rightOff += M.sideW + M.sideGap }
      else { sideLayout.push({ s, left: leftOff }); leftOff += M.sideW + M.sideGap }
    }
    const bodyH = pg.y1 - pg.y0
    let areaH = bodyH
    for (const { s } of sideLayout) { const [a, b] = pg.secs.get(s) || [0, 0]; if (b > a) areaH = Math.max(areaH, (s.sec.showTitle ? s.lh * 1.15 : 0) + (b - a) * s.lh) }
    // גוף
    if (bodyH > 0) {
      const win = windowClone(M.body, pg.y0, pg.y1, M.bodyW)
      win.style.top = g.top + 'px'
      win.style.right = rightOff + 'px'
      win.classList.add('bodywin')
      page.append(win)
    }
    // פירושי צד
    for (const L2 of sideLayout) {
      const s = L2.s
      const [a, b] = pg.secs.get(s) || [0, 0]
      if (b <= a) continue
      let y = g.top
      if (s.sec.showTitle) {
        const t = document.createElement('div'); t.className = 'sec-title'
        t.textContent = s.sec.title + (s.sec.contMark && !startsNote(s, a) ? ' (המשך)' : '')
        t.style.cssText = `position:absolute;top:${y}px;width:${s.w}px;${L2.right != null ? 'right:' + L2.right : 'left:' + L2.left}px;height:${s.lh * 1.15}px;font-size:${s.sec.fontSize}pt`
        page.append(t); y += s.lh * 1.15
      }
      const win = windowClone(s.el, a * s.lh, b * s.lh, s.w, s)
      win.style.top = y + 'px'
      if (L2.right != null) win.style.right = L2.right + 'px'; else win.style.left = L2.left + 'px'
      page.append(win)
    }
    // מדורים בתחתית
    const bottomStreams = M.streams.filter(s => !s.isSide && !s.margin)
    let y = g.top + areaH
    const anyBottom = bottomStreams.some(s => { const r = pg.secs.get(s); return r && r[1] > r[0] })
    if (anyBottom) {
      y += (L.notesGap || 3) * MM
      const rule = document.createElement('div'); rule.className = 'notes-rule'
      const rk = meta.systems.some(s => s.separator || s.ruleWidth || s.ruleColor || s.ruleThickness || s.ruleSpace) ? 'none' : ruleStyle(meta); rule.dataset.k = rk
      const rw = ['full', 'thickthin', 'orn', 'stars', 'dots'].includes(rk) ? g.cw : g.cw * (L.ruleWidth || 0.33)
      rule.style.cssText = `top:${y - (L.notesGap || 3) * MM / 2}px;right:${g.mR + (rk === 'short' ? 0 : (g.cw - rw) / 2)}px;width:${rw}px`
      page.append(rule)
      // קבוצות
      const groups = []
      for (const s of bottomStreams) { if (s.sec.sideBySide && groups.length) groups[groups.length - 1].push(s); else groups.push([s]) }
      let firstGroup = true
      for (const grp of groups) {
        let gh = 0, x = g.mR
        for (const s of grp) {
          const [a, b] = pg.secs.get(s) || [0, 0]
          const width = g.cw * (s.sec.widthFrac || 1)
          if (b > a) {
            if (!firstGroup && s === grp[0]) y += 2 * MM
            let yy = y
            if (s.sec.showTitle) {
              const t = document.createElement('div'); t.className = 'sec-title'
              t.textContent = s.sec.title + (s.sec.contMark && !startsNote(s, a) ? ' (המשך)' : '')
              t.style.cssText = `position:absolute;top:${yy}px;right:${x}px;width:${width}px;height:${s.lh * 1.15}px;font-size:${s.sec.fontSize}pt`
              page.append(t); yy += s.lh * 1.15
            }
            const n = b - a
            const per = Math.ceil(n / s.cols)
            for (let c = 0; c < s.cols; c++) {
              const la = a + c * per, lb = Math.min(b, la + per)
              if (lb <= la) continue
              const win = windowClone(s.el, la * s.lh, lb * s.lh, s.w, s)
              win.style.top = yy + 'px'
              win.style.right = (x + c * (s.w + s.gap)) + 'px'
              page.append(win)
              if (c > 0 && s.sec.colRule !== false) {
                const cr = document.createElement('div'); cr.className = 'col-rule'
                cr.style.cssText = `top:${yy}px;height:${per * s.lh}px;right:${x + c * (s.w + s.gap) - s.gap / 2}px`
                page.append(cr)
              }
            }
            gh = Math.max(gh, yy - y + per * s.lh)
            firstGroup = false
          }
          x += width + (grp.length > 1 ? 4 * MM : 0)
        }
        y += gh
      }
      if (y > g.top + g.ch + 2) M.issues.push({ kind: 'overflow', page: i, msg: 'חריגה בגובה המדורים' })
    }
    // כותרות צד
    for (const s of M.streams.filter(s => s.margin)) {
      const look = sideConf(meta)
      const leftSide = sideIsLeft(look.side, g.spineRight)
      let lastBottom = 0
      for (const mk of M.markers) {
        if (mk.y < pg.y0 || mk.y >= pg.y1) continue
        const ids = (M.descendants.get(mk.id) || [mk.id]).filter(id => M.noteInfo.get(id) && M.noteInfo.get(id).st === s)
        for (const id of ids) {
          const src = s.el.querySelector(`.sn[data-nid="${id}"]`)
          if (!src) continue
          const c = src.cloneNode(true)
          c.classList.add('margin-note', 'ky-doc', 'pv')
          let top = g.top + (mk.y - pg.y0) - s.lh / 2
          top = Math.max(top, lastBottom + 2)
          c.style.cssText = `position:absolute;top:${top}px;width:${s.w}px;${leftSide ? 'left:' + (3 * MM) : 'right:' + (3 * MM)}px;font-size:${s.sec.fontSize}pt;line-height:${s.lh}px;font-family:"${s.sec.font}","Noto Serif Hebrew",serif`
          c.dataset.side = leftSide ? 'l' : 'r'
          styleSide(c, look, (meta.systems.find(x => (s.sec.systems || []).includes(x.id)) || {}).color || '#555')
          page.append(c)
          const h = measureHeight(c, s)
          lastBottom = top + h
          if (lastBottom > g.ph - 4 * MM) M.issues.push({ kind: 'margin', page: i, msg: 'כותרת צד חורגת מהעמוד' })
        }
      }
    }
    // כותרת רצה ומספר עמוד
    if (P.header) {
      const txt = headerText(meta, M, pg)
      if (txt) {
        const h = document.createElement('div'); h.className = 'phead' + (P.headerRule ? ' rule' : '')
        h.style.cssText = `top:${Math.max(4 * MM, g.top - 11 * MM)}px;right:${g.mR}px;width:${g.cw}px`
        const t = document.createElement('span'); t.textContent = txt
        h.append(t)
        if (P.pageNum && P.pageNum.startsWith('top')) { const n = document.createElement('span'); n.className = 'phnum'; n.textContent = pageLabel(meta, i); h.append(n) }
        page.append(h)
      }
    }
    if (P.pageNum && P.pageNum.startsWith('bottom')) {
      const n = document.createElement('div'); n.className = 'pnum'
      n.textContent = pageLabel(meta, i)
      const outer = P.pageNum === 'bottom-outer'
      n.style.cssText = `top:${g.ph - g.bottom + 5 * MM}px;` + (outer ? (g.spineRight ? `left:${g.mL}px` : `right:${g.mR}px`) : `right:0;width:100%;text-align:center`)
      page.append(n)
    }
    container.append(page)
    out.push(page)
  })
  return out
}

function measureHeight(el, s) { return Math.max(s.lh, el.offsetHeight || s.lh) }

function startsNote(s, line) {
  if (line === 0) return true
  return !!(s.lineStarts && s.lineStarts.has(line))
}

export function pageLabel(meta, i) {
  const n = i + (meta.layout.page.firstPage || 1)
  return meta.layout.page.pageNumFmt === 'num' ? String(n) : gematria(n)
}

function headerText(meta, M, pg) {
  const P = meta.layout.page
  if (P.headerText && P.headerText !== 'auto' && P.headerText !== 'title') return P.headerText
  if (P.headerText === 'title') return meta.title || ''
  let h = null, first = null
  for (const x of M.heads) {
    if (x.level > 2) continue
    if (x.top <= pg.y0 + 1) h = x
    else if (x.top < pg.y1 && !first) first = x
  }
  const pick = h || first
  return pick ? pick.text : (meta.title || '')
}

// מדידה מוקדמת של מיקומי הילדים בזרם (מספרים שבריים, ללא עיגול)
function cacheGeo(stream) {
  const sr = stream.getBoundingClientRect()
  stream._geo = []
  for (const el of stream.children) {
    if (el.tagName === 'STYLE') continue
    const r = el.getBoundingClientRect()
    const g = { el, top: r.top - sr.top, bottom: r.bottom - sr.top, right: sr.right - r.right, width: r.width, kids: null }
    if (el.classList.contains('secp')) g.kids = [...el.children].map(k => { const kr = k.getClientRects()[0]; return kr ? kr.top - sr.top : 0 })
    stream._geo.push(g)
  }
}

// חלון חיתוך לתוך זרם: משכפל רק את הילדים החופפים לטווח
function windowClone(stream, ya, yb, width, st) {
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
        if (g.kids[k] > yb + st.lh) { extra++; if (extra > 1) ck[k].remove() }
      }
    }
    c.style.position = 'absolute'
    c.style.top = (g.top - ya) + 'px'
    c.style.right = g.right + 'px'
    c.style.width = (g.width + 0.02) + 'px'
    c.style.margin = '0'
    inner.append(c)
  }
  win.append(inner)
  return win
}


// ---------- תחילות שורה בזרם רציף ----------
// בזרם רציף (כמו משנה ברורה) כל העמוד מציג רק את השורות שלו: משכפלים את הטקסט מתחילת השורה
// הראשונה בחלון. שבירת השורות מנקודה זו זהה לזו שבזרם המקורי, ולכן גם המראה זהה.
export function computeLineStarts(M, pages) {
  for (const st of M.streams) {
    if (!st.sec.runIn || st.margin) continue
    const p = st.el.querySelector('p.secp')
    if (!p) continue
    st.secp = p
    const need = new Set()
    for (const pg of pages) {
      const r = pg.secs.get(st)
      if (!r || r[1] <= r[0]) continue
      const per = Math.ceil((r[1] - r[0]) / st.cols)
      for (let c = 0; c < st.cols; c++) {
        const a = r[0] + c * per, b = Math.min(r[1], a + per)
        if (b <= a) continue
        need.add(a); need.add(b + 1)
      }
    }
    st.lineStart = new Map()
    const sr = p.getBoundingClientRect()
    const notes = (st.noteList || []).slice().sort((x, y) => x.start - y.start)
    for (const L of need) {
      if (L <= 0) st.lineStart.set(L, { atStart: true })
      else if (L >= st.total) st.lineStart.set(L, { atEnd: true })
      else st.lineStart.set(L, findLineStart(st, notes, L, sr))
    }
  }
}

function findLineStart(st, notes, L, sr) {
  const lineTop = sr.top + L * st.lh
  let lo = 0, hi = notes.length
  while (lo < hi) { const m = (lo + hi) >> 1; if (notes[m].start <= L) lo = m + 1; else hi = m }
  let k = lo - 1
  if (k >= 0 && notes[k].start === L && st.lineStarts && st.lineStarts.has(L)) return { before: notes[k].el }
  while (k >= 0 && notes[k].start >= L) k--
  if (k < 0) return { atStart: true }
  const el = notes[k].el
  const chars = []
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  let tn
  while ((tn = w.nextNode())) for (let i = 0; i < tn.data.length; i++) chars.push(tn, i)
  const n = chars.length / 2
  const rng = document.createRange()
  const topOf = i => {
    rng.setStart(chars[2 * i], chars[2 * i + 1]); rng.setEnd(chars[2 * i], chars[2 * i + 1] + 1)
    const rs = rng.getClientRects()
    for (const r of rs) if (r.height > 0) return r.top + r.height / 2
    return -Infinity
  }
  // חיפוש בינארי: התו הראשון שמרכזו מתחת לתחילת השורה
  let a = 0, b = n
  while (a < b) { const m = (a + b) >> 1; if (topOf(m) >= lineTop) b = m; else a = m + 1 }
  // דילוג על רווחים בתחילת השורה
  while (a < n && /\s/.test(chars[2 * a].data[chars[2 * a + 1]])) a++
  if (a >= n) {
    // השורה מתחילה אחרי ההערה הזו
    const next = notes[k + 1]
    return next ? { before: next.el } : { atEnd: true }
  }
  return { node: chars[2 * a], offset: chars[2 * a + 1] }
}

function runInClone(st, la, lb) {
  const p = st.secp
  const rng = document.createRange()
  const s = st.lineStart.get(la) || { atStart: true }
  const e = st.lineStart.get(lb + 1) || { atEnd: true }
  if (s.atStart) rng.setStart(p, 0)
  else if (s.atEnd) rng.setStart(p, p.childNodes.length)
  else if (s.before) rng.setStartBefore(s.before)
  else rng.setStart(s.node, s.offset)
  if (e.atEnd) rng.setEnd(p, p.childNodes.length)
  else if (e.atStart) rng.setEnd(p, 0)
  else if (e.before) rng.setEndBefore(e.before)
  else rng.setEnd(e.node, e.offset)
  const c = p.cloneNode(false)
  c.append(rng.cloneContents())
  c.style.cssText = 'position:absolute;top:0;right:0;margin:0;width:100%'
  return c
}

// ---------- ממשק פשוט ----------
export async function layoutDocument(doc, meta, measureRoot, pagesRoot, opts = {}) {
  if(meta.layout.body.engine !== 'classic'){
    const {adaptiveLayout}=await import('./adaptive.js')
    const segs=chapterSegments(doc,meta)
    const {PageFinish}=await import('./flow/pagefinish.js')
    if(segs.length<2){const r=await adaptiveLayout(doc,meta,measureRoot,pagesRoot,{stale:opts.stale,progress:opts.progress,reuse:opts.reuse});PageFinish.runningHeads(r.pages,meta);return r}
    // תבנית שונה לפרק: כל פרק מתחיל בעמוד חדש ומעומד בתבנית שלו, ומספור העמודים ממשיך
    const start=performance.now(),all=[],issues=[],ledger=[]
    let style=null
    for(const s of segs){
      const tmp=document.createElement('div')
      const r=await adaptiveLayout(doc,s.meta,measureRoot,tmp,{range:[s.from,s.to],pageOffset:all.length,stale:opts.stale,progress:n=>opts.progress?.(all.length+n)})
      if(!style)style=tmp.querySelector(':scope > style')
      all.push(...r.pages);issues.push(...r.issues);ledger.push(...r.ledger)
    }
    const headPages=new Map()
    all.forEach((p,i)=>{for(const h of p.querySelectorAll('h1,h2,h3,h4'))if(!headPages.has(h.dataset.bid))headPages.set(h.dataset.bid,i)})
    for(const x of all.flatMap(p=>[...p.querySelectorAll('.tocp')]))x.textContent=headPages.has(x.dataset.target)?pageLabel(meta,headPages.get(x.dataset.target)):''
    PageFinish.runningHeads(all,meta)
    pagesRoot.replaceChildren(...(style?[style]:[]),...all)
    return {pages:all,els:all,issues,timing:{measure:performance.now()-start,paginate:0,build:0},ledger}
  }
  const t0 = performance.now()
  const M = await measure(doc, meta, measureRoot)
  const t1 = performance.now()
  const pages = paginate(meta, M)
  computeLineStarts(M, pages)
  const t2 = performance.now()
  const els = buildPages(meta, M, pages, pagesRoot)
  const t3 = performance.now()
  return { M, pages, els, timing: { measure: t1 - t0, paginate: t2 - t1, build: t3 - t2 }, issues: M.issues }
}

// פרקים בתבנית משלהם: כותרת עם המאפיין tpl פותחת קטע חדש. 'doc' חוזר לתבנית החיבור.
export function segmentMeta(meta, tpl) {
  if (!tpl || tpl === 'doc' || tpl === meta.layout.template) return meta
  const m = JSON.parse(JSON.stringify(meta))
  const saved = meta.layouts && meta.layouts[tpl]
  m.layout = saved ? JSON.parse(JSON.stringify(saved)) : templateLayout(tpl, meta.systems)
  m.layout.page = JSON.parse(JSON.stringify(meta.layout.page))
  m.layout.body.engine = meta.layout.body.engine
  ensureSystemsAssigned(m)
  return m
}
export function chapterSegments(doc, meta) {
  const segs = [{ from: 0, tpl: null }]
  doc.forEach((n, pos, i) => { if (n.type.name === 'heading' && n.attrs.tpl && i > 0) segs.push({ from: i, tpl: n.attrs.tpl }); else if (n.type.name === 'heading' && n.attrs.tpl && i === 0) segs[0].tpl = n.attrs.tpl })
  return segs.map((s, k) => ({ ...s, to: k + 1 < segs.length ? segs[k + 1].from : doc.childCount, meta: segmentMeta(meta, s.tpl) }))
}
