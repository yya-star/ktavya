// סרגל אופקי מעל חלון הכתיבה, כמו ב־Word: סמני ההזחה של הפסקה שבסמן (שורה ראשונה, התחלה, שניהם, סוף) בגרירה,
// ובפריסת הדפסה גם קצוות השוליים (ימין/שמאל – גם רוחב כותרות הצד, שיושבות בשוליים) והרווח בין טורי החיבור.
// כל גרירה היא פעולה אחת: ההזחות – טרנזקציה אחת (Ctrl+Z), השוליים והרווח – כמו שינוי בחלון ההגדרות.
// תחנות הטאב – rulertabs.js.
// בסוף הסרגל בפריסת הדפסה – תיבת "מראה" (שוליים מראה: בעמוד זוגי הצדדים מתחלפים).
// מוצג כש־prefs.ruler הוא true (תצוגה › סרגל); כברירת מחדל מוסתר.
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { events } from '../../ctx/events.js'
import { editorHooks } from '../../ctx/editor.js'
import { el } from '../../util.js'
import { colsActive } from '../../doc/sections.js'
import { printLayoutOn } from './printlayout.js'
import { RulerTabs } from './rulertabs.js'
import { SideRuler } from './sideruler.js'

const MM = 96 / 25.4
const INDENT_TYPES = new Set(['paragraph', 'heading'])
const round = (v, step) => Math.round(v / step) * step
const cm = mm => (Math.round(mm) / 10).toLocaleString('he-IL', { maximumFractionDigits: 1 }) + ' ס״מ'

export const rulerOn = () => userPrefs.prefs?.ruler === true

/** הפסקאות שבבחירה שיש להן הזחות: [{ node, pos }] – הראשונה היא זו שהסמן בה */
function selectedBlocks(state) {
  const { from, to, $from } = state.selection
  const out = []
  // סמן אחרי הבלוק האחרון (תמונה או טבלה בסוף המסמך) – אין אחריו כלום
  const end = Math.min(Math.max(to, from + 1), state.doc.content.size)
  state.doc.nodesBetween(from, end, (n, pos) => {
    if (n.isTextblock) {
      if (INDENT_TYPES.has(n.type.name)) out.push({ node: n, pos })
      return false
    }
    return true
  })
  if (!out.length)
    for (let d = $from.depth; d > 0; d--) {
      const n = $from.node(d)
      if (INDENT_TYPES.has(n.type.name)) return [{ node: n, pos: $from.before(d) }]
    }
  return out
}

export class Ruler {
  constructor(ws) {
    this.ws = ws
    this.el = el('div', { class: 'ruler', role: 'toolbar', 'aria-label': 'סרגל', hidden: true })
    this.track = el('div', { class: 'ruler-track' })
    this.guide = el('div', { class: 'ruler-guide', hidden: true })
    this.tip = el('div', { class: 'ruler-tip', hidden: true })
    this.mirrorBox = el('input', {
      type: 'checkbox',
      onchange: e => {
        docState.meta.layout.page.mirror = e.target.checked
        editorHooks.metaChanged()
      }
    })
    this.mirror = el(
      'label',
      { class: 'ruler-mirror', title: 'שוליים מראה: בעמודים הזוגיים השוליים הפנימיים והחיצוניים מתחלפים, כמו בספר' },
      this.mirrorBox,
      'מראה'
    )
    this.el.append(this.track, this.tip, this.mirror)
    this.tabs = new RulerTabs(this)
    ws.editorPane.prepend(this.el)
    ws.editorPane.append(this.guide)
    new SideRuler(ws, rulerOn)
    this.queued = false
    const later = () => this.queue()
    for (const e of ['selection', 'doc', 'meta', 'pagewrite', 'tab', 'tabs', 'ribbon']) events.on(e, later)
    window.addEventListener('resize', later)
    new ResizeObserver(later).observe(ws.paper)
    this.queue()
  }

  queue() {
    if (this.queued || this.drag) return
    this.queued = true
    requestAnimationFrame(() => {
      this.queued = false
      this.draw()
    })
  }

  // מיקום אופקי ביחס לסרגל (הסרגל נגלל לרוחב עם החלון)
  x(clientX) {
    return clientX - this.el.getBoundingClientRect().left
  }

  geometry() {
    const v = docState.view
    if (!v || docState.activeInner) return null
    const pl = printLayoutOn() && this.ws.paper.classList.contains('pw-pl')
    const blocks = selectedBlocks(v.state)
    const g = { pl, blocks, scale: 1 }
    const pr = this.ws.paper.getBoundingClientRect()
    if (pl) {
      const ratio = pr.width / (this.ws.paper.offsetWidth || pr.width) || 1
      const P = docState.meta.layout.page
      g.scale = ratio
      g.pageL = this.x(pr.left)
      g.pageR = this.x(pr.right)
      g.inner = (P.inner || 0) + (P.gutter || 0)
      g.outer = P.outer || 0
      g.textR = g.pageR - g.inner * MM * ratio
      g.textL = g.pageL + g.outer * MM * ratio
    }
    const b = blocks[0]
    const dom = b && v.nodeDOM(b.pos)
    if (dom?.nodeType === 1) {
      const cs = getComputedStyle(dom)
      const r = dom.getClientRects()[0] || dom.getBoundingClientRect()
      const s = r.width / (dom.offsetWidth || r.width) || 1
      g.scale = pl ? g.scale : s
      g.rtl = cs.direction !== 'ltr'
      g.unit = parseFloat(cs.fontSize) * s // פיקסלים במסך ל־em אחד
      g.boxR = this.x(r.right) + parseFloat(cs.marginRight) * s
      g.boxL = this.x(r.left) - parseFloat(cs.marginLeft) * s
      const a = b.node.attrs
      g.indent = a.indent ?? parseFloat(cs.marginInlineStart) / parseFloat(cs.fontSize)
      g.first = a.firstIndent ?? parseFloat(cs.textIndent) / parseFloat(cs.fontSize)
      g.end = a.indentEnd ?? parseFloat(cs.marginInlineEnd) / parseFloat(cs.fontSize)
      g.startEdge = g.rtl ? g.boxR : g.boxL
      g.endEdge = g.rtl ? g.boxL : g.boxR
      g.dir = g.rtl ? -1 : 1 // כיוון ההזחה מקצה ההתחלה פנימה
    } else if (!pl) {
      // לא בפסקה (מפריד, תמונה…): הסרגל נשאר במקומו בלי סמני הזחה, כדי שהטקסט לא יקפוץ
      const cs = getComputedStyle(this.ws.paper)
      g.boxR = this.x(pr.right) - parseFloat(cs.paddingRight)
      g.boxL = this.x(pr.left) + parseFloat(cs.paddingLeft)
    }
    return g
  }

  draw() {
    const show = rulerOn() && !!docState.view
    const g = show ? this.geometry() : null
    this.el.hidden = !g
    if (!g) return
    this.g = g
    this.mirror.hidden = !g.pl
    if (g.pl) this.mirrorBox.checked = !!docState.meta.layout.page.mirror
    const parts = []
    // הדף: השוליים אפורים, אזור הטקסט לבן, ושנתות לכל ס״מ מקצה הטקסט
    const L = g.pl ? g.textL : (g.boxL ?? 0),
      R = g.pl ? g.textR : (g.boxR ?? 0)
    if (g.pl) {
      parts.push(el('div', { class: 'ruler-page', style: { left: g.pageL + 'px', width: g.pageR - g.pageL + 'px' } }))
      parts.push(el('div', { class: 'ruler-text', style: { left: L + 'px', width: Math.max(0, R - L) + 'px' } }))
    } else parts.push(el('div', { class: 'ruler-text', style: { left: L + 'px', width: Math.max(0, R - L) + 'px' } }))
    const step = 10 * MM * g.scale
    const from = g.pl ? g.pageL : L,
      to = g.pl ? g.pageR : R
    if (step > 4)
      for (let i = 0, x = R; x >= from - 1; i++, x = R - (i * step) / 2)
        parts.push(
          el(
            'span',
            { class: 'ruler-tick' + (i % 2 ? ' half' : ''), style: { left: x + 'px' } },
            i && !(i % 2) ? String(i / 2) : ''
          )
        )
    for (let i = 1, x = R + step / 2; x <= to + 1; i++, x = R + (i * step) / 2) {
      parts.push(el('span', { class: 'ruler-tick' + (i % 2 ? ' half' : ''), style: { left: x + 'px' } }))
    }
    if (g.pl) {
      parts.push(this.handle('margin-r', R, 'גבול השוליים מימין (גם רוחב כותרות הצד כשהן מימין)'))
      parts.push(this.handle('margin-l', L, 'גבול השוליים משמאל (גם רוחב כותרות הצד כשהן משמאל)'))
      parts.push(...this.columnGaps(g, L, R))
    }
    if (g.unit) {
      const sx = g.startEdge + g.dir * g.indent * g.unit
      const fx = sx + g.dir * g.first * g.unit
      const ex = g.endEdge - g.dir * g.end * g.unit
      parts.push(this.handle('first', fx, 'הזחת שורה ראשונה'))
      parts.push(this.handle('start', sx, 'הזחה מההתחלה (השורה הראשונה נשארת במקומה)'))
      parts.push(this.handle('both', sx, 'הזחה מההתחלה – כל הפסקה'))
      parts.push(this.handle('end', ex, 'הזחה מהסוף'))
    }
    parts.push(...this.tabs.marks(g))
    this.track.replaceChildren(...parts)
  }

  // הרווח בין טורי החיבור (layout.body.colGap) – רק כשהחיבור כולו בטורים
  columnGaps(g, L, R) {
    const M = docState.meta,
      n = colsActive(M) ? M.layout.body.columns || 1 : 1
    if (n < 2) return []
    const gap = (M.layout.body.colGap ?? 4) * MM * g.scale
    const w = (R - L - (n - 1) * gap) / n
    const out = []
    for (let i = 1; i < n; i++) {
      const left = R - i * w - i * gap
      const box = el('div', {
        class: 'ruler-gap',
        style: { left: left + 'px', width: gap + 'px' },
        title: 'הרווח בין הטורים – גרירה',
        'data-kind': 'gap',
        'data-i': String(i)
      })
      box.addEventListener('pointerdown', e => this.start(e, 'gap'))
      out.push(box)
    }
    return out
  }

  handle(kind, x, title) {
    const h = el('div', {
      class: 'ruler-h ruler-' + kind,
      style: { left: x + 'px' },
      title,
      'aria-label': title,
      'data-kind': kind
    })
    h.addEventListener('pointerdown', e => this.start(e, kind))
    return h
  }

  start(e, kind) {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const g = this.g
    const tgt = e.currentTarget
    const r = tgt.getBoundingClientRect()
    this.drag = { kind, x0: this.x(e.clientX), center: this.x(r.left + r.width / 2), g }
    try {
      tgt.setPointerCapture(e.pointerId)
    } catch {
      // אירוע בלי מצביע פעיל (למשל מבדיקה) – הגרירה עובדת גם בלי לכידה
    }
    const move = ev => this.move(ev, tgt)
    const up = ev => {
      tgt.removeEventListener('pointermove', move)
      tgt.removeEventListener('pointerup', up)
      tgt.removeEventListener('pointercancel', up)
      this.finish(ev)
    }
    tgt.addEventListener('pointermove', move)
    tgt.addEventListener('pointerup', up)
    tgt.addEventListener('pointercancel', up)
  }

  // הערך החדש לפי מיקום העכבר; מוחזר { apply, label }
  valueAt(kind, x) {
    const g = this.drag.g
    if (kind === 'margin-r' || kind === 'margin-l') {
      const mm =
        kind === 'margin-r'
          ? (g.pageR - x) / (MM * g.scale) - (g.inner - (docState.meta.layout.page.inner || 0))
          : (x - g.pageL) / (MM * g.scale)
      const v = Math.max(5, Math.min(80, round(mm, 0.5)))
      return { v, label: cm(v) }
    }
    if (kind === 'gap') {
      // הרווח גדל כשמתרחקים ממרכז הפס וקטן כשמתקרבים
      const { center, x0 } = this.drag
      const old = docState.meta.layout.body.colGap ?? 4
      const px = 2 * (Math.abs(x - center) - Math.abs(x0 - center))
      const v = Math.max(0, Math.min(30, round(old + px / (MM * g.scale), 0.5)))
      return { v, label: cm(v) }
    }
    const fromStart = ((x - g.startEdge) * g.dir) / g.unit // em מקצה ההתחלה פנימה
    const fromEnd = ((g.endEdge - x) * g.dir) / g.unit // em מקצה הסוף פנימה
    const toMm = em => (em * g.unit) / g.scale / MM
    if (kind === 'end') {
      const v = Math.max(0, round(fromEnd, 0.1))
      return { v, label: cm(toMm(v)) }
    }
    if (kind === 'first') {
      const v = round(Math.max(0, fromStart) - g.indent, 0.1)
      return { v, label: cm(toMm(v + g.indent)) }
    }
    const v = Math.max(0, round(fromStart, 0.1))
    return { v, label: cm(toMm(v)) }
  }

  move(e, tgt) {
    const d = this.drag
    if (!d) return
    const x = this.x(e.clientX)
    const val = this.valueAt(d.kind, x)
    d.val = val
    tgt.style.left = d.kind === 'gap' ? tgt.style.left : x + 'px'
    this.showAt(x, val.label)
  }

  /** הקו שיורד על הדף והמידה שלידו @param {number} x ביחס לסרגל @param {string} label */
  showAt(x, label) {
    const { editorPane } = this.ws,
      left = this.el.getBoundingClientRect().left + x - editorPane.getBoundingClientRect().left + editorPane.scrollLeft
    Object.assign(this.guide.style, { left: left + 'px', top: editorPane.scrollTop + 'px' })
    this.guide.hidden = false
    this.tip.textContent = label
    this.tip.style.left = x + 'px'
    this.tip.hidden = false
  }
  hideGuide() {
    this.guide.hidden = this.tip.hidden = true
  }

  finish() {
    const d = this.drag
    this.drag = null
    this.hideGuide()
    if (!d?.val) return this.queue()
    const v = d.val.v
    const M = docState.meta
    if (d.kind === 'margin-r') {
      M.layout.page.inner = v
      editorHooks.metaChanged()
    } else if (d.kind === 'margin-l') {
      M.layout.page.outer = v
      editorHooks.metaChanged()
    } else if (d.kind === 'gap') {
      M.layout.body.colGap = v
      editorHooks.metaChanged()
    } else this.setIndents(d.kind, v, d.g)
    this.queue()
  }

  // ההזחות לכל הפסקאות שבבחירה – טרנזקציה אחת
  setIndents(kind, v, g) {
    const view = docState.view
    const tr = view.state.tr
    for (const { node, pos } of selectedBlocks(view.state)) {
      const a = { ...node.attrs }
      const indent = a.indent ?? g.indent,
        first = a.firstIndent ?? g.first
      if (kind === 'end') a.indentEnd = v || null
      else if (kind === 'both') a.indent = v || null
      else if (kind === 'first') a.firstIndent = v || null
      else {
        // התחלה בלבד: השורה הראשונה נשארת במקומה
        a.indent = v || null
        a.firstIndent = round(indent + first - v, 0.1) || null
      }
      tr.setNodeMarkup(pos, null, a)
    }
    if (tr.docChanged) view.dispatch(tr)
    view.focus()
  }
}

export function toggleRuler() {
  const p = userPrefs.prefs
  p.ruler = !rulerOn()
  userPrefs.savePrefs?.()
  events.emit('ribbon')
  return true
}
