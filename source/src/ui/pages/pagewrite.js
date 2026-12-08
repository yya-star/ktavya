// תצוגת דפים לכתיבה (מ־2.8). התכנון המלא: docs/PAGEWRITE.md
// הגוף נשאר עורך אחד. כל גבול עמוד הוא widget אחד (.pw-w) שמכיל את סוף העמוד: מילוי, בלוק הביאורים של העמוד
// (כל מערכת בבלוק משלה, ביאור מתחת לביאור, הכול ניתן לעריכה), השוליים התחתונים, רווח בין עמודים והשוליים העליונים של הבא.
// כותרות צד (תפקיד side) מוצגות בשוליים החיצוניים מול השורה שלהן.
import { Plugin, PluginKey, EditorState, TextSelection } from 'prosemirror-state'
import { EditorView, Decoration, DecorationSet } from 'prosemirror-view'
import { DOMSerializer } from 'prosemirror-model'
import { StepMap } from 'prosemirror-transform'
import { undo, redo } from 'prosemirror-history'
import { keydownHandler } from 'prosemirror-keymap'
import { baseKeymap } from 'prosemirror-commands'
import { schema, cssFont } from '../../doc/schema.js'
import { app } from '../../ctx.js'
import { el } from '../../util.js'
import { NoteView, closeNote, createNote } from '../../editor/notes.js'
import { refreshNoteLabels } from '../../editor/plugins.js'
import { sideHeadsDialog } from '../notes/sideheads.js'
import { placeFloating } from '../float.js'
import { RULE_STYLES, decorateRule, ruleStyle, setRuleStyle, sideConf, sideIsLeft, styleSide } from '../../doc/notelook.js'

export const pwKey = new PluginKey('pagewrite')
export const pageWritePlugin = new Plugin({
  key: pwKey,
  // set: הגבולות; dirty: הטווח (במסמך הנוכחי) שהשתנה מאז מעבר העימוד האחרון
  state: {
    init: () => ({ set: DecorationSet.empty, dirty: null }),
    apply(tr, v) {
      const m = tr.getMeta(pwKey)
      if (m) return { set: m.set, dirty: null }
      if (!tr.docChanged) return v
      // 2.11: תקלה בתצוגת הדפים לעולם לא עוצרת את הכתיבה – הגבולות מתאפסים ומחושבים מחדש
      try { return pwApply(tr, v) } catch (e) { app.logError?.(e, 'pagewrite.apply'); return { set: DecorationSet.empty, dirty: { from: 0, to: tr.doc.content.size } } }
    },
  },
  props: {
    decorations: state => pwKey.getState(state).set,
    handleKeyDown: (view, e) => { try { return !!app.pageWrite?.vertical(view, e) } catch (e2) { app.logError?.(e2, 'pagewrite.key'); return false } },
  },
})
function pwApply(tr, v) {
  {
      let from = Infinity, to = -Infinity
      tr.mapping.maps.forEach((map, i) => map.forEach((oS, oE, nS, nE) => {
        const rest = tr.mapping.slice(i + 1)
        from = Math.min(from, rest.map(nS, -1)); to = Math.max(to, rest.map(nE, 1))
      }))
      if (v.dirty) { from = Math.min(from, tr.mapping.map(v.dirty.from, -1)); to = Math.max(to, tr.mapping.map(v.dirty.to, 1)) }
      return { set: v.set.map(tr.mapping, tr.doc), dirty: from <= to ? { from, to } : v.dirty }
  }
}

const MM = 96 / 25.4
const ORPHANS = 2, WIDOWS = 2
// מ־2.15 אותה רשימה ואותה הגדרה כמו המפריד בעמודים (ברירת מחדל: תורני)
export const PW_SEPS = RULE_STYLES

// הערות הנמצאות ישירות בגוף (לא ביאור בתוך ביאור), לפי הסדר
function topNotes(doc) {
  const out = []
  doc.descendants((n, pos) => {
    if (n.type.name === 'note') { out.push({ pos, id: n.attrs.id, sys: n.attrs.sys, node: n }); return false }
    return !n.isLeaf
  })
  return out
}
const carrySig = c => c ? '|' + c.n.id + '@' + c.from : ''
// חיפוש בינארי: האינדקס הראשון שמיקומו >= pos
function lowerBound(arr, pos) { let a = 0, b = arr.length; while (a < b) { const m = (a + b) >> 1; if (arr[m].pos < pos) a = m + 1; else b = m } return a }

export class PageWrite {
  constructor(ws) {
    this.ws = ws
    this.paper = ws.paper
    this.active = false
    this.pageEls = new Map() // אלמנט קבוע לכל עמוד (לפי זהות העמוד)
    this.uidSeq = 0
    this.needFull = true
    this.rows = new Map()   // nid -> { el, lab, txt, node, live }
    this.hcache = new WeakMap() // צומת ביאור -> { key, h }
    this.headCache = new Map()
    this.pages = []
    this.live = null        // הביאור שנערך עכשיו (אובייקט בצורת NoteView)
    this.npos = new Map()
    this.markW = new Map()
    this.timer = 0
    this.firstHeader = el('div',{class:'pw-first-header'})
    this.margin = el('div', { class: 'pw-margin', 'aria-label': 'כותרות צד' })
    this.ghost = el('button', { class: 'pw-ghost', title: 'הוספת כותרת צד לשורה זו', tabindex: '-1' }, '+ כותרת צד')
    this.margin.append(this.ghost)
    this.measurer = el('div', { class: 'pw-measurer', 'aria-hidden': 'true' })
    this.probe = el('div', { class: 'pw-probe' })
    this.mnotes = el('div', { class: 'pw-notes' })
    this.measurer.append(this.probe, this.mnotes)
    this.styleEl = el('style', { id: 'pw-css' })
    document.head.append(this.styleEl)
    this.serializer = null
    app.on('doc', () => { this.syncLive(); this.schedule() })
    app.on('meta', () => { this.headCache.clear(); this.padH = null; this.hcache = new WeakMap(); this.needFull = true; this.schedule(30) })
    app.on('tab', () => { this.unmount(); this.needFull = true; this.schedule(30) })
    document.fonts?.addEventListener?.('loadingdone', () => { this.needFull = true; this.schedule(60) })
    this.paper.addEventListener('load', e => { if (e.target.tagName === 'IMG') { this.needFull = true; this.schedule(60) } }, true)
    this.installMargin()
    this.installArrowWatch()
  }

  get wanted() { if (app.meta?.leaflet) return false; if (app.meta?.word) return true; return app.prefs.writeLayout === 'pages' && ['write', 'split'].includes(app.prefs.view) }
  // האם ביאור זה נערך בתחתית העמוד (ולא בצורת העריכה הרגילה)
  handles(nv) { return this.active && nv.outerView === app.view }

  // נקרא מ־Workspace.applyLayout
  sync() {
    const on = this.wanted
    if (on === this.active) { if (on) this.schedule(30); return }
    this.active = on
    this.paper.classList.toggle('pw-on', on)
    this.ws.editorPane.classList.toggle('pw-pane', on)
    if (on) {
      this.paper.append(this.firstHeader, this.margin, this.measurer)
      app.refreshNodeViews?.()
      this.paginate(true)
    } else {
      this.unmount()
      clearTimeout(this.timer)
      this.firstHeader.remove(); this.margin.remove(); this.measurer.remove()
      if (app.view) app.view.dispatch(app.view.state.tr.setMeta(pwKey, { set: DecorationSet.empty }))
      this.pages = []; this.pageEls.clear(); this.needFull = true
      app.refreshNodeViews?.()
    }
  }

  schedule(ms = 350) {
    if (!this.active) return
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.paginate(), ms)
  }

  // ---------- גאומטריה ----------
  geom() {
    const P = app.meta?.layout?.page || { w: 210, h: 297, top: 20, bottom: 20, inner: 22, outer: 18 }
    const g = { W: P.w * MM, H: P.h * MM, top: P.top * MM, bottom: P.bottom * MM, inn: P.inner * MM, out: P.outer * MM }
    g.contentH = g.H - g.top - g.bottom
    g.cw = g.W - g.inn - g.out
    return g
  }
  applyGeom(g) {
    const s = this.paper.style
    s.setProperty('--pw-w', g.W + 'px'); s.setProperty('--pw-top', g.top + 'px'); s.setProperty('--pw-bottom', g.bottom + 'px')
    s.setProperty('--pw-in', g.inn + 'px'); s.setProperty('--pw-out', g.out + 'px')
    this.placeMargin()
    this.styleEl.textContent = this.css()
  }
  css() {
    const P = app.meta?.styles?.para || {}
    const N = P.note || P[app.meta?.settings?.defaultStyle] || P.body || { font: 'Frank Ruhl Libre', size: 11 }
    const size = Math.max(9, N.size || 11)
    const out = [`.pw-row{font-family:${cssFont(N.font)}, "Noto Serif Hebrew", serif;font-size:${size}pt;line-height:calc(${size}pt * 1.4)}`]
    for (const s of app.meta?.systems || []) out.push(`.pw-sys[data-sys="${s.id}"],.pw-side[data-sys="${s.id}"]{--nc:${s.color || '#777'}}`)
    return out.join('\n')
  }
  ratio() { const h = this.probe.getBoundingClientRect().height; return h > 0 ? h / 100 : 1 }

  // ---------- מעבר עימוד ----------
  // full: מדידה מלאה (הפעלה, החלפת לשונית, שינוי הגדרות/גופנים). אחרת: מהעמוד שלפני השינוי, ועד שהחלוקה "מתכנסת"
  // (גבול עמוד חדש שווה לגבול ישן ואחריו לא השתנה דבר) – ומשם העמודים הישנים נשארים כמו שהם.
  invalidate() { this.needFull = true }
  paginate(force = false) {
    clearTimeout(this.timer)
    if (!this.active || !app.view || !app.meta) return
    // לא באמצע הקלדה מורכבת (IME): הזזת העורך תשבור אותה
    if (app.view.composing || this.live?.innerView?.composing) { this.schedule(); return }
    const view = app.view, doc = view.state.doc
    const pst = pwKey.getState(view.state)
    const g = this.geom()
    const gsig = [g.W, g.H, g.top, g.bottom, g.inn, g.out].join(',')
    let full = force || this.needFull || !this.pages.length || gsig !== this.gsig || this.doc0 == null
    if (!full && !pst.dirty) return
    const t0 = performance.now()
    this.applyGeom(g)
    this.gsig = gsig
    const settings = app.meta.settings || {}
    const sideIds = new Set(app.meta.systems.filter(s => s.role === 'side').map(s => s.id))
    const all = topNotes(doc)
    this.npos = new Map(all.map(n => [n.id, n.pos]))
    this.noteById = new Map(all.map(n => [n.id, n]))
    const notes = all.filter(n => !sideIds.has(n.sys))
    const sides = all.filter(n => sideIds.has(n.sys))
    this.mnotes.style.width = g.W + 'px'
    const heights = this.measureNotes(notes, settings)
    this.lastHeights = heights
    const anchor = this.scrollAnchor()
    const ratio = this.ratio()
    const base = () => view.dom.getBoundingClientRect().top
    const ctx = { view, doc, ratio, g, notes, heights, rects: new Map(), lineCache: new Map(), Y: null }
    ctx.leaves = this.leaves(doc)
    // הגבולות הישנים אחרי מיפוי דרך השינויים
    const old = this.pages
    const mapped = new Map()
    for (const d of pst.set.find()) if (d.spec.pwUid != null) mapped.set(d.spec.pwUid, d.from)
    let startPage = 0, state = null
    // מספור מחדש (ביאור נוסף או נמחק) משנה ציונים בגוף אחרי השינוי; ציון שרוחבו השתנה מסמן גם את הפסקה שלו כמשתנה
    let dirty = pst.dirty ? { ...pst.dirty } : null
    if (!full && dirty) {
      for (const n of all) {
        const m = this.markW.get(n.id), mark = app.labels.get(n.id)?.mark || ''
        if (!m || m.mark === mark) continue
        const w = this.markWidth(n.pos, ratio)
        if (w == null || Math.abs(w - m.w) > 0.05) { const $p = doc.resolve(n.pos); dirty.from = Math.min(dirty.from, $p.start()); dirty.to = Math.max(dirty.to, $p.end()) }
        else this.markW.set(n.id, { mark, w })
      }
    }
    if (!full) {
      const df = dirty.from
      let k = 0
      for (let j = 0; j < old.length - 1; j++) {
        const b = mapped.get(old[j].uid)
        if (b == null) { full = true; break }
        if (b <= df) k = j + 1
      }
      startPage = Math.max(0, k - 1)
    }
    const pane = this.ws.editorPane, st = pane.scrollTop
    let fresh, tail = []
    const win = { from: full ? 0 : Math.max(0, startPage - 1), to: full ? old.length : startPage - 1, all: full }
    try {
      if (full) this.paper.classList.add('pw-measure')
      else this.extendWindow(win, old, startPage + 3)
      const b0 = base()
      ctx.Y = v => (v - b0) / ratio
      if (!full && startPage > 0) {
        state = this.stateAt(ctx, old[startPage - 1].brk.kind, mapped.get(old[startPage - 1].uid))
        const co = old[startPage - 1].carryOut
        if (state && co) { const n = this.noteById.get(co.n.id); if (n) state.carry = { n, from: co.from }; else state = null }
        if (!state) { full = true; win.all = true; this.paper.classList.add('pw-measure'); ctx.rects.clear(); ctx.lineCache.clear(); const b1 = base(); ctx.Y = v => (v - b1) / ratio; startPage = 0 }
      }
      if (!state) { const L0 = ctx.leaves[0]; state = { i: 0, li: 0, y0: L0 ? this.rect(ctx, L0).top - this.rect(ctx, L0).mt : 0 } }
      const oldIdx = new Map()
      if (!full) old.forEach((p, j) => { if (p.brk && j >= startPage) { const b = mapped.get(p.uid); if (b != null) oldIdx.set(p.brk.kind + ':' + b + carrySig(p.carryOut), j) } })
      const dirtyTo = full ? Infinity : dirty.to
      fresh = []
      let guard = 0
      while (state && guard++ < 100000) {
        let page, next
        for (let tries = 0; ; tries++) {
          ctx.maxEnd = 0
          ;({ page, next } = this.onePage(ctx, state))
          if (win.all || ctx.maxEnd <= this.windowEndPos(win, old, mapped) || tries > 40) break
          this.extendWindow(win, old, win.to + 4, ctx)
        }
        fresh.push(page)
        if (!page.brk) break
        if (!full && page.brk.pos > dirtyTo) {
          const j = oldIdx.get(page.brk.kind + ':' + page.brk.pos + carrySig(page.carryOut))
          if (j != null && this.tailSame(old, j + 1, heights)) { tail = old.slice(j + 1); break }
        }
        state = next
      }
    } finally {
      this.paper.classList.remove('pw-measure')
      for (const p of this.pageEls.values()) p.el.parentElement?.classList.remove('pw-m')
      pane.scrollTop = st
    }
    for (const p of tail) { if (p.brk) p.brk.pos = mapped.get(p.uid); p.notes = p.notes.map(n => this.noteById.has(n.id) ? { ...this.noteById.get(n.id), from: n.from, count: n.count } : n) }
    for (const p of old.slice(0, startPage)) { if (p.brk) p.brk.pos = mapped.get(p.uid); p.notes = p.notes.map(n => this.noteById.has(n.id) ? { ...this.noteById.get(n.id), from: n.from, count: n.count } : n) }
    const pages = [...old.slice(0, startPage), ...fresh, ...tail]
    this.needFull = false
    this.doc0 = doc
    this.recordMarks(all, ratio, full)
    this.render(pages, g, sides, settings, new Set(fresh))
    this.restoreAnchor(anchor)
    this.lastMs = performance.now() - t0
    this.lastInfo = { full, from: startPage, fresh: fresh.length, reused: pages.length - fresh.length }
    app.emit('pagewrite', { pages: pages.length, ms: this.lastMs })
  }

  markWidth(pos, ratio) {
    const d = app.view.nodeDOM(pos)
    const nl = d?.querySelector?.(':scope > .nl')
    return nl ? nl.getBoundingClientRect().width / ratio : null
  }
  // רוחב כל ציון בגוף (לזיהוי מספור מחדש שמשנה שורות)
  recordMarks(all, ratio, full) {
    if (full) this.markW = new Map()
    for (const n of all) {
      const mark = app.labels.get(n.id)?.mark || ''
      const m = this.markW.get(n.id)
      if (m && m.mark === mark) continue
      const w = this.markWidth(n.pos, ratio)
      if (w != null) this.markW.set(n.id, { mark, w })
    }
  }
  // חלון מדידה: גבולות העמודים win.from..win.to יוצאים מהזרימה; מה שאחריהם נשאר במקומו (הוא מתחת, ולא משפיע)
  extendWindow(win, old, to, ctx) {
    if (win.all) return
    const prevTo = win.to
    win.to = Math.min(old.length - 1, Math.max(win.to, to))
    for (let j = win.from; j <= win.to; j++) this.pageEls.get(old[j]?.uid)?.el.parentElement?.classList.add('pw-m')
    if (win.to >= old.length - 1) win.all = true
    if (ctx && win.to !== prevTo) { ctx.rects.clear(); ctx.lineCache.clear(); const b = app.view.dom.getBoundingClientRect().top; ctx.Y = v => (v - b) / ctx.ratio }
  }
  windowEndPos(win, old, mapped) {
    if (win.all) return Infinity
    const p = old[win.to + 1]
    if (!p || !p.brk) return Infinity
    const b = mapped.get(p.uid)
    return b == null ? Infinity : b
  }
  // העמודים הישנים מ־j והלאה: האם גובה הביאורים שלהם לא השתנה (למשל מספור חדש שמשנה רוחב תווית)
  tailSame(old, j, heights) {
    for (let q = j; q < old.length; q++) {
      const acc = new NotesAcc(heights); acc.addItems(old[q].notes)
      if (Math.abs(acc.h - (old[q].est || 0)) > 0.5) return false
    }
    return true
  }
  // מצב ההתחלה של עמוד שמתחיל בגבול ישן (במיקום pos)
  stateAt(ctx, kind, pos) {
    if (pos == null) return null
    const { leaves } = ctx
    if (kind === 'block') {
      const i = leaves.findIndex(L => L.blockPos === pos || L.pos >= pos)
      if (i < 0) return null
      const e = this.blockEdges(ctx, leaves[i].blockPos)
      return e ? { i, li: 0, y0: e.top } : null
    }
    const i = lowerBound(leaves, pos + 1) - 1
    const L = leaves[i]
    if (!L || !L.text || pos <= L.pos || pos >= L.end) return null
    const lines = this.linesOf(ctx, L)
    for (let li = 1; li < lines.length; li++) {
      const s = this.lineStart(ctx, L, lines, li)
      if (s === pos) { L.lineStarts = L.lineStarts || []; L.lineStarts[li] = s; return { i, li, y0: (lines[li - 1].b + lines[li].t) / 2 } }
      if (s != null && s > pos) break
    }
    return null
  }

  // היחידות שאפשר לשבור ביניהן: פסקה/כותרת (נחתכת בין שורות) או בלוק אטומי (תמונה, טבלה, מפריד, דף שער)
  leaves(doc) {
    const out = []
    const visit = (node, pos, blockPos, depth) => {
      const name = node.type.name
      if (node.isTextblock || node.isAtom || node.isLeaf || node.type.spec.tableRole === 'table' || name === 'title_page') {
        out.push({ pos, end: pos + node.nodeSize, node, blockPos, depth, text: node.isTextblock, heading: name === 'heading',
          forceBefore: name === 'title_page', forceAfter: name === 'page_break' || name === 'title_page' })
        return
      }
      let first = true
      node.forEach((child, off) => { const cp = pos + 1 + off; visit(child, cp, first ? blockPos : cp, depth + 1); first = false })
    }
    doc.forEach((node, off) => visit(node, off, off, 1))
    return out
  }
  // מדידת יחידה (בעצלות, רק כשצריך)
  rect(ctx, L) {
    if (L.end > ctx.maxEnd) ctx.maxEnd = L.end
    let r = ctx.rects.get(L)
    if (r) return r
    const dom = ctx.view.nodeDOM(L.pos)
    if (!(dom instanceof HTMLElement)) r = { top: 0, bottom: 0, mt: 0, mb: 0, rtl: true, dom: null, missing: true }
    else {
      const b = dom.getBoundingClientRect(), cs = getComputedStyle(dom)
      r = { dom, top: ctx.Y(b.top), bottom: ctx.Y(b.bottom), mt: parseFloat(cs.marginTop) || 0, mb: parseFloat(cs.marginBottom) || 0, rtl: cs.direction !== 'ltr' }
    }
    ctx.rects.set(L, r)
    return r
  }

  // שורות של פסקה (במצב מדידה): מקבצים את המלבנים לפי גובה
  linesOf(ctx, L) {
    if (ctx.lineCache.has(L)) return ctx.lineCache.get(L)
    const R = this.rect(ctx, L)
    const lines = []
    if (R.dom) {
      // רק צומתי טקסט של הפסקה עצמה (לא תוכן של גבול עמוד שנמצא בתוכה)
      const range = document.createRange(), rects = []
      const tw = document.createTreeWalker(R.dom, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: n => n.nodeType === 1 ? (n.classList.contains('pw-w') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP) : NodeFilter.FILTER_ACCEPT })
      for (let t = tw.nextNode(); t; t = tw.nextNode()) { range.selectNodeContents(t); for (const r of range.getClientRects()) if (r.height > 0) rects.push({ t: ctx.Y(r.top), b: ctx.Y(r.bottom) }) }
      rects.sort((a, b) => a.t - b.t)
      for (const r of rects) {
        const last = lines[lines.length - 1]
        if (last && r.t < last.b - 2) { last.b = Math.max(last.b, r.b); last.t = Math.min(last.t, r.t) }
        else lines.push({ ...r })
      }
    }
    ctx.lineCache.set(L, lines)
    return lines
  }

  // המיקום שבו מתחילה שורה j של הפסקה: חיפוש בינארי על המיקומים (סדר השורות עולה עם המיקום)
  lineStart(ctx, L, lines, j) {
    const { view, doc, Y } = ctx
    const line = lines[j]
    const out = p => { const $p = doc.resolve(p); return $p.depth > L.depth ? $p.before(L.depth + 1) : p }
    const after = p => { const $p = doc.resolve(p); return $p.depth > L.depth ? $p.after(L.depth + 1) : p }
    const midY = p => { try { const c = view.coordsAtPos(p, 1); return Y((c.top + c.bottom) / 2) } catch (e) { return null } }
    const pred = p => { const y = midY(p); return y != null && y >= line.t - 0.5 }
    let lo = L.pos + 1, hi = L.end - 1
    for (let guard = 0; lo < hi && guard < 64; guard++) {
      const m = (lo + hi) >> 1, a = out(m)
      if (pred(a)) hi = a; else lo = after(m + 1)
    }
    lo = out(lo)
    const y = midY(lo)
    if (y == null || y < line.t - 0.5 || y > line.b + 0.5 || lo <= L.pos + 1) return null
    return lo
  }

  // גבולות מדויקים לשבירה לפני בלוק: סוף העמוד (תחתית האח הקודם + השוליים שלו) ותחילת העמוד הבא
  blockEdges(ctx, blockPos) {
    const { view, Y } = ctx
    const dom = view.nodeDOM(blockPos)
    if (!(dom instanceof HTMLElement)) return null
    const bn = ctx.doc.nodeAt(blockPos); if (bn && blockPos + bn.nodeSize > ctx.maxEnd) ctx.maxEnd = blockPos + bn.nodeSize
    const cs = getComputedStyle(dom)
    const top = Y(dom.getBoundingClientRect().top) - (parseFloat(cs.marginTop) || 0)
    let prev = dom.previousElementSibling
    while (prev && prev.classList.contains('pw-w')) prev = prev.previousElementSibling
    let end = top
    if (prev) end = Y(prev.getBoundingClientRect().bottom) + (parseFloat(getComputedStyle(prev).marginBottom) || 0)
    return { end, top }
  }

  // עמוד אחד: מוסיפים כל עוד הגוף והביאורים שעוגנו בו נכנסים
  onePage(ctx, { i, li, y0, carry }) {
    const { leaves, notes, heights, g } = ctx
    const cap = g.contentH
    const notesIn = (a, b) => notes.slice(lowerBound(notes, a), lowerBound(notes, b))
    const acc = new NotesAcc(heights)
    // המשך ביאור מהעמוד הקודם: עד 60% מהעמוד, והשאר ממשיך הלאה
    if (carry && heights.lh) {
      const rest = acc.lines(carry.n) - carry.from
      const max = Math.max(2, Math.floor((cap * 0.6 - heights.pad - (heights.head.get(carry.n.sys) || 0) - heights.rowPad) / heights.lh))
      acc.addPart(carry.n, carry.from, rest > max ? max : null)
    }
    let endY = y0, brk = null, any = false, nextY0 = null
    const hist = []
    const blockBreak = idx => { const e = this.blockEdges(ctx, leaves[idx].blockPos); brk = { kind: 'block', pos: leaves[idx].blockPos }; if (e) { endY = e.end; nextY0 = e.top } }
    while (i < leaves.length) {
      const L = leaves[i], R = this.rect(ctx, L)
      if (R.missing) { i++; li = 0; continue }
      if (L.forceBefore && any) { blockBreak(i); break }
      const from = li ? (L.lineStarts?.[li] ?? L.pos) : L.pos
      const ns = notesIn(from, L.end)
      const whole = R.bottom + R.mb
      const fitW = acc.fit(ns, cap + 0.5 - (whole - y0))
      if (fitW) {
        hist.push({ i, endY, snap: acc.snap() })
        acc.add(ns, fitW); endY = whole; any = true; i++; li = 0
        if (L.forceAfter && i < leaves.length) { blockBreak(i); break }
        continue
      }
      let split = L.text ? this.trySplit(ctx, L, li, y0, acc, cap, notesIn, true) : null
      if (!split && !any && L.text) split = this.trySplit(ctx, L, li, y0, acc, cap, notesIn, false)
      if (split) { acc.add(split.notes, split.res); endY = split.endY; brk = { kind: 'inline', pos: split.pos }; li = split.next; nextY0 = split.nextTop; any = true; break }
      if (!any) {
        // שום דבר לא נכנס והעמוד ריק: לוקחים את היחידה כולה (העמוד מתארך) כדי לא להיתקע
        acc.add(ns); endY = whole; any = true; i++; li = 0
        if (i < leaves.length) blockBreak(i)
        break
      }
      // כותרת לא נשארת אחרונה בעמוד
      if (li === 0 && hist.length > 1 && leaves[i - 1]?.heading && hist[hist.length - 1].i === i - 1) {
        const h = hist[hist.length - 1]
        i = h.i; acc.restore(h.snap); endY = h.endY
      }
      blockBreak(i)
      break
    }
    if (!brk) acc.unsplit()
    const carryOut = brk ? acc.carryOut() : null
    const page = { uid: ++this.uidSeq, y0, endY, notes: acc.list, est: acc.h, brk, carryIn: carry || null, carryOut }
    if (!brk) return { page, next: null }
    if (nextY0 == null) { const R = leaves[i] && this.rect(ctx, leaves[i]); nextY0 = R ? R.top - R.mt : endY }
    return { page, next: { i, li, y0: nextY0, carry: carryOut } }
  }

  // החיתוך הגדול ביותר בתוך פסקה שנכנס עם הביאורים שלו. strict: כללי אלמנה ויתומה וביאורים
  trySplit(ctx, L, li, y0, acc, cap, notesIn, strict) {
    const lines = this.linesOf(ctx, L)
    const n = lines.length
    if (n - li < 2) return null
    L.lineStarts = L.lineStarts || []
    const from = li ? (L.lineStarts[li] ?? L.pos) : L.pos
    for (let k = n - 2; k >= li; k--) {
      const onPage = k - li + 1, rest = n - 1 - k
      if (strict && li === 0 && onPage < ORPHANS && n > ORPHANS) continue
      if (strict && rest < WIDOWS && n > WIDOWS) continue
      // גבול תיבת השורה: באמצע בין המלבנים של שתי השורות (המלבן של הטקסט קטן מגובה השורה)
      const mid = (lines[k].b + lines[k + 1].t) / 2
      if (mid - y0 + acc.minH() > cap + 0.5) continue
      let pos = L.lineStarts[k + 1]
      if (pos == null) { pos = this.lineStart(ctx, L, lines, k + 1); if (pos == null) continue; L.lineStarts[k + 1] = pos }
      if (pos <= from) continue
      const ns = notesIn(from, pos)
      const res = acc.fit(ns, cap + 0.5 - (mid - y0))
      if (res || !strict) return { pos, endY: mid, notes: ns, res: res || null, next: k + 1, nextTop: mid }
    }
    return null
  }

  // ---------- מדידת ביאורים ----------
  sysSig(sysId, settings) { const s = app.sys(sysId); return [s.name, s.color, s.ruleWidth, s.ruleColor, s.ruleThickness, s.ruleSpace, ruleStyle(app.meta, sysId), settings.pwTitles !== false].join('|') }
  labelOf(n) { const l = app.labels.get(n.id); return l ? (l.label || l.mark || '') : '' }
  measureNotes(notes, settings) {
    const todo = [], heads = new Map()
    const res = { row: new Map(), head: new Map(), pad: 0 }
    for (const n of notes) {
      const key = n.sys + '|' + this.labelOf(n) + '|' + this.sysSig(n.sys, settings) + '|' + this.mnotes.style.width
      const c = this.hcache.get(n.node)
      if (c && c.key === key) res.row.set(n.id, c.h)
      else todo.push({ n, key })
      if (!heads.has(n.sys)) heads.set(n.sys, this.sysSig(n.sys, settings) + '|' + this.mnotes.style.width)
    }
    const headTodo = [...heads].filter(([s, k]) => this.headCache.get(s)?.key !== k)
    if (todo.length || headTodo.length || this.padH == null) {
      const els = []
      this.mnotes.replaceChildren()
      const box = el('div', { class: 'pw-sys' })
      this.mnotes.append(box)
      for (const t of todo) { const r = this.buildRow(t.n, false); box.append(r.el); els.push([t, r.el]) }
      const hEls = headTodo.map(([s, k]) => { const h = this.buildHead(s, settings); box.append(h); return [s, k, h] })
      const ratio = this.ratio()
      const padTop = parseFloat(getComputedStyle(this.mnotes).paddingTop) || 0, padBot = parseFloat(getComputedStyle(this.mnotes).paddingBottom) || 0
      this.padH = padTop + padBot
      // גובה שורה בביאור ומרווח השורה (לחלוקת ביאור ארוך בין עמודים)
      const probeRow = this.buildRow({ id: '_', sys: notes[0]?.sys || 's1', node: schema.nodes.note.create({ id: '_' }, schema.text('א')) }, false)
      box.append(probeRow.el)
      const lh = parseFloat(getComputedStyle(probeRow.txt).lineHeight)
      const rcs = getComputedStyle(probeRow.el)
      this.lhPx = lh > 0 ? lh : 0
      this.rowPadPx = (parseFloat(rcs.paddingTop) || 0) + (parseFloat(rcs.paddingBottom) || 0)
      for (const [t, e] of els) { const h = e.getBoundingClientRect().height / ratio; this.hcache.set(t.n.node, { key: t.key, h }); res.row.set(t.n.id, h) }
      for (const [s, k, e] of hEls) this.headCache.set(s, { key: k, h: e.getBoundingClientRect().height / ratio })
      this.mnotes.replaceChildren()
    }
    for (const s of heads.keys()) res.head.set(s, this.headCache.get(s)?.h || 0)
    res.pad = this.padH || 0
    res.lh = this.lhPx || 0; res.rowPad = this.rowPadPx || 0
    return res
  }

  // ---------- שורת ביאור (סטטית או עורך חי) ----------
  ser() {
    if (this.serializer) return this.serializer
    const nodes = { ...DOMSerializer.nodesFromSchema(schema) }
    nodes.note = n => { const l = app.labels.get(n.attrs.id); return el('span', { class: 'nref pw-nested', 'data-sys': n.attrs.sys, 'data-nid': n.attrs.id }, el('span', { class: 'nl' }, l?.mark || '◦')) }
    return (this.serializer = new DOMSerializer(nodes, DOMSerializer.marksFromSchema(schema)))
  }
  staticContent(node) {
    const frag = this.ser().serializeFragment(node.content)
    return frag.childNodes.length ? frag : el('span', { class: 'pw-empty' }, 'ביאור ריק')
  }
  // measureOnly=true: אלמנט חד־פעמי למדידה
  buildRow(n, persist = true) {
    if (persist && this.rows.has(n.id)) return this.rows.get(n.id)
    const lab = el('button', { type: 'button', class: 'pw-lab', title: 'חזרה לציון בגוף החיבור', 'aria-label': 'חזרה לציון בגוף החיבור' }, this.labelOf(n) || '↩')
    const txt = el('div', { class: 'pw-txt ky-doc', dir: 'rtl' }, this.staticContent(n.node))
    const row = { id: n.id, el: el('div', { class: 'pw-row', 'data-nid': n.id, 'data-sys': n.sys }, lab, txt), lab, txt, node: n.node, labText: lab.textContent }
    if (persist) {
      lab.addEventListener('mousedown', e => e.preventDefault())
      lab.addEventListener('click', e => {
        e.preventDefault(); e.stopPropagation()
        if (this.live?.row === row) closeNote(this.live)
        else {
          const pos = this.posOf(n.id)
          if (pos == null) return
          this.unmount()
          const v = app.view
          v.dispatch(v.state.tr.setSelection(TextSelection.near(v.state.doc.resolve(pos + v.state.doc.nodeAt(pos).nodeSize))).scrollIntoView())
          v.focus()
        }
      })
      row.el.addEventListener('mousedown', e => {
        if (lab.contains(e.target)) return
        if (row.live && row.txt.contains(e.target)) return
        e.preventDefault(); e.stopPropagation()
        this.mount(row, { x: e.clientX, y: e.clientY })
      })
      this.rows.set(n.id, row)
    }
    return row
  }
  updateRow(row, n) {
    row.el.dataset.sys = n.sys
    const lt = this.labelOf(n)
    if (lt !== row.labText) { row.lab.textContent = lt; row.labText = lt }
    if (row.live) return
    if (row.node !== n.node) { row.node = n.node; row.txt.replaceChildren(this.staticContent(n.node)) }
  }
  buildHead(sysId, settings) {
    const s = app.sys(sysId)
    const sep = el('div', { class: 'pw-sep', 'data-k': ruleStyle(app.meta, sysId) })
    decorateRule(sep,s)
    const head = el('div', { class: 'pw-shead' }, sep)
    if (settings.pwTitles !== false) {
      const name = el('span', { class: 'pw-sname', title: 'לחיצה לשינוי שם המערכת' }, s.name)
      const menu = el('button', { class: 'pw-smenu', title: 'מפריד וכותרות', 'aria-label': 'המפריד של ' + s.name }, '⋯')
      head.append(el('div', { class: 'pw-stitle' }, name, menu))
      name.addEventListener('mousedown', e => { e.stopPropagation(); if (name.isContentEditable) return; e.preventDefault(); this.editName(name, sysId) })
      menu.addEventListener('mousedown', e => { e.preventDefault(); e.stopPropagation() }); menu.onclick = () => this.sepMenu(menu, sysId)
    }
    return head
  }

  // ---------- ציור ----------
  pageEl(uid) {
    if (this.pageEls.has(uid)) return this.pageEls.get(uid)
    const fill = el('div', { class: 'pw-fill', title: 'לחיצה: סוף הטקסט בעמוד' })
    const notesBox = el('div', { class: 'pw-notes' })
    const num = el('span', { class: 'pw-num' })
    const foot = el('div', { class: 'pw-foot' }, num)
    const gap = el('div', { class: 'pw-gap' })
    const top = el('div', { class: 'pw-top', title: 'לחיצה: תחילת העמוד' })
    const p = { uid, el: el('div', { class: 'pw-end' }, fill, notesBox, foot, gap, top), fill, notesBox, num, foot, gap, top, sig: null }
    const pg = () => this.pageByUid?.get(uid)
    fill.addEventListener('mousedown', e => { e.preventDefault(); this.toBody(pg(), -1) })
    foot.addEventListener('mousedown', e => { e.preventDefault(); this.toBody(pg(), -1) })
    top.addEventListener('mousedown', e => { e.preventDefault(); this.toBody(pg(), 1) })
    gap.addEventListener('mousedown', e => e.preventDefault())
    this.pageEls.set(uid, p)
    return p
  }

  render(pages, g, sides, settings, fresh) {
    const view = app.view
    const hadFocus = this.live?.innerView?.hasFocus()
    const sysOrder = app.meta.systems.map(s => s.id)
    const seen = new Set()
    const all = !this.renderedSig || this.renderedSig !== this.sysSig('', settings) + sysOrder.join(',')
    this.renderedSig = this.sysSig('', settings) + sysOrder.join(',')
    const header = app.meta.word ? '' : settings.standardHeader || ''
    this.firstHeader.textContent = header; this.firstHeader.hidden = !header
    this.pageByUid = new Map(pages.map(p => [p.uid, p]))
    const acc0 = new NotesAcc(this.lastHeights || { row: new Map(), head: new Map(), pad: 0, lh: 0, rowPad: 0 })
    pages.forEach((pg, k) => {
      const p = this.pageEl(pg.uid)
      p.el.classList.toggle('last', !pg.brk)
      p.top.textContent = header
      const num = settings.standardNumbers === false || app.meta.word ? '' : String(k + 1)
      if (p.num.textContent !== num) p.num.textContent = num
      for (const n of pg.notes) { seen.add(n.id); this.updateRow(this.buildRow(n), n) }
      if (!fresh.has(pg) && !all && p.sig != null) return
      // בלוק הביאורים של העמוד
      const bySys = new Map()
      for (const n of pg.notes) { if (!bySys.has(n.sys)) bySys.set(n.sys, []); bySys.get(n.sys).push(n) }
      const order = [...bySys.keys()].sort((a, b) => sysOrder.indexOf(a) - sysOrder.indexOf(b))
      pg.order = order.flatMap(s => bySys.get(s))
      const isPart = n => !!n.from || n.count != null
      const sig = order.map(s => this.sysSig(s, settings) + ':' + bySys.get(s).map(n => n.id + (isPart(n) ? '@' + (n.from || 0) + '+' + n.count + '/' + Math.round(acc0.partH(n, n.from || 0, n.count ?? null)) : '')).join(',')).join(';')
      if (sig !== p.sig) {
        p.sig = sig
        const blocks = order.map(s => el('div', { class: 'pw-sys', 'data-sys': s }, this.buildHead(s, settings), ...bySys.get(s).map(n => isPart(n) ? this.clipEl(n, acc0) : this.wholeEl(n))))
        p.notesBox.replaceChildren(...blocks)
      }
      p.notesBox.hidden = !pg.notes.length
    })
    for (const uid of [...this.pageEls.keys()]) if (!this.pageByUid.has(uid)) this.pageEls.delete(uid)
    // שורות של ביאורים שנמחקו
    const sideSet = new Set(sides.map(n => n.id))
    for (const [id, row] of this.rows) if (!seen.has(id) && !sideSet.has(id)) { if (row.live) this.unmount(); row.el.remove(); this.rows.delete(id) }
    this.pages = pages
    // הגבולות (המפתח לפי זהות העמוד: עמוד שלא השתנה שומר על אותו widget)
    const decos = []
    const spec = (pg, side) => ({ key: 'pw' + pg.uid, pwUid: pg.uid, side, marks: [], stopEvent: () => true, ignoreSelection: true })
    for (const pg of pages) if (pg.brk) decos.push(Decoration.widget(pg.brk.pos, () => this.wrap(pg.uid, pg.brk.kind), spec(pg, -1)))
    const last = pages[pages.length - 1]
    decos.push(Decoration.widget(view.state.doc.content.size, () => this.wrap(last.uid, 'end'), { ...spec(last, 1), key: 'pwend' + last.uid, pwUid: null }))
    view.dispatch(view.state.tr.setMeta(pwKey, { set: DecorationSet.create(view.state.doc, decos) }).setMeta('addToHistory', false))
    // קריאות ואחריהן כתיבות: יישור הגבולות לרוחב הדף והמילוי – רק בעמודים חדשים או בגבול חדש
    const ratio = this.ratio()
    const pr = this.paper.getBoundingClientRect()
    const fixes = []
    for (const pg of pages) {
      const p = this.pageEls.get(pg.uid), w = p.el.parentElement
      if (!w) continue
      const isNew = fresh.has(pg) || all || !w.dataset.fixed
      if (!isNew) continue
      const r = w.getBoundingClientRect(), cs = getComputedStyle(w)
      const rtl = getComputedStyle(w.parentElement || w).direction !== 'ltr'
      const nh = p.notesBox.hidden ? 0 : p.notesBox.getBoundingClientRect().height / ratio
      fixes.push({ w, p, pg, rtl, mr: parseFloat(cs.marginRight) || 0, ml: parseFloat(cs.marginLeft) || 0, dr: (pr.right - r.right) / ratio, dl: (r.left - pr.left) / ratio, nh, recalc: fresh.has(pg) || all })
    }
    for (const f of fixes) {
      if (f.rtl) { f.w.style.marginRight = (f.mr - f.dr) + 'px'; f.w.style.marginLeft = '0px' } else { f.w.style.marginLeft = (f.ml - f.dl) + 'px'; f.w.style.marginRight = '0px' }
      f.w.dataset.fixed = '1'
      if (f.recalc || f.pg.fill == null) f.pg.fill = Math.max(0, g.contentH - (f.pg.endY - f.pg.y0) - f.nh)
      f.p.fill.style.height = f.pg.fill + 'px'
    }
    this.assignHomes()
    this.renderSides(sides, g)
    if (hadFocus && this.live?.innerView && !this.live.innerView.hasFocus()) this.live.innerView.focus()
  }

  // ---------- ביאור שמתחלק בין עמודים (2.9) ----------
  // כל חלק הוא חלון (.pw-clip) בגובה השורות שלו. בחלון "הבית" נמצאת השורה עצמה (וגם העורך כשעורכים), בשאר – העתק,
  // מוזז למעלה בשורות שכבר הוצגו. כשהסמן עובר לשורה שבחלק אחר, השורה עוברת לחלון ההוא.
  wholeEl(n) { const row = this.rows.get(n.id); row.el.style.marginTop = ''; row.homeClip = null; return row.el }
  clipEl(n, acc0) {
    const from = n.from || 0
    const clip = el('div', { class: 'pw-clip', 'data-nid': n.id, 'data-from': String(from), 'data-count': n.count == null ? '' : String(n.count) })
    clip.style.height = acc0.partH(n, from, n.count ?? null) + 'px'
    if (from) clip.classList.add('pw-cont')
    clip.addEventListener('mousedown', e => {
      const row = this.rows.get(n.id)
      if (!row || row.el.parentElement === clip && (row.live || e.target.closest('.pw-lab'))) return
      if (e.target.closest('.pw-lab')) {
        e.preventDefault(); e.stopPropagation(); row.lab.click(); return
      }
      e.preventDefault(); e.stopPropagation()
      this.setHome(row, clip)
      this.mount(row, { x: e.clientX, y: e.clientY })
    })
    return clip
  }
  clipsOf(id) { return [...this.paper.querySelectorAll(`.pw-clip[data-nid="${CSS.escape(id)}"]`)].sort((a, b) => a.dataset.from - b.dataset.from) }
  cloneRow(row, from) {
    const c = row.el.cloneNode(true)
    c.classList.remove('live'); c.classList.add('pw-clone')
    c.querySelectorAll('[contenteditable]').forEach(x => x.removeAttribute('contenteditable'))
    c.style.marginTop = -(from * (this.lhPx || 0)) + 'px'
    return c
  }
  setHome(row, clip) {
    const clips = this.clipsOf(row.id)
    if (!clips.includes(clip)) return
    const had = row.live?.innerView?.hasFocus()
    if (row.el.parentElement !== clip) {
      clip.replaceChildren(row.el)
      row.el.style.marginTop = -(+clip.dataset.from * (this.lhPx || 0)) + 'px'
    }
    row.homeClip = clip
    for (const c of clips) if (c !== clip) c.replaceChildren(this.cloneRow(row, +c.dataset.from))
    if (had) row.live.innerView.focus()
  }
  assignHomes() {
    const ids = new Set([...this.paper.querySelectorAll('.pw-clip')].map(c => c.dataset.nid))
    for (const id of ids) {
      const row = this.rows.get(id), clips = this.clipsOf(id)
      if (!row || !clips.length) continue
      const home = row.live && row.homeClip && clips.find(c => c.dataset.from === row.homeClip.dataset.from) || clips[0]
      this.setHome(row, home)
    }
  }
  relocateLive() {
    const nv = this.live
    if (!nv?.innerView || !nv.row.homeClip) return
    const clips = this.clipsOf(nv.row.id)
    if (clips.length < 2) return
    const ratio = this.ratio(), lh = (this.lhPx || 0) * ratio
    if (!lh) return
    let c
    try { c = nv.innerView.coordsAtPos(nv.innerView.state.selection.head) } catch (e) { return }
    const top = nv.row.el.getBoundingClientRect().top + (this.rowPadPx || 0) / 2 * ratio
    const line = Math.floor(((c.top + c.bottom) / 2 - top) / lh)
    const target = clips.find(k => line >= +k.dataset.from && (k.dataset.count === '' || line < +k.dataset.from + +k.dataset.count)) || (line < 0 ? clips[0] : clips[clips.length - 1])
    if (target !== nv.row.el.parentElement) { this.setHome(nv.row, target); nv.innerView.focus(); target.scrollIntoView({ block: 'nearest' }) }
  }

  wrap(uid, kind) {
    const w = document.createElement(kind === 'inline' ? 'span' : 'div')
    w.className = 'pw-w pw-' + kind
    w.contentEditable = 'false'
    const p = this.pageEl(uid)
    w.append(p.el)
    return w
  }

  // כותרות צד בשוליים החיצוניים, מול השורה של הציון
  renderSides(sides, g) {
    const view = app.view
    const keep = new Set([this.ghost])
    this.placeMargin()
    const items = []
    for (const n of sides) {
      const row = this.buildRow(n)
      this.updateRow(row, n)
      row.el.classList.add('pw-side')
      this.lookSide(row, n)
      if (row.el.parentElement !== this.margin) this.margin.append(row.el)
      keep.add(row.el)
      items.push({ n, row })
    }
    for (const c of [...this.margin.children]) if (!keep.has(c)) c.remove()
    if (!items.length) return
    const ratio = this.ratio(), pr = this.paper.getBoundingClientRect()
    const ys = items.map(({ n }) => { try { return (view.coordsAtPos(n.pos).top - pr.top) / ratio } catch (e) { return 0 } })
    const hs = items.map(({ row }) => row.el.getBoundingClientRect().height / ratio)
    let bottom = -Infinity
    items.forEach(({ row }, i) => { const y = Math.max(ys[i], bottom + 3); row.el.style.top = y + 'px'; bottom = y + hs[i] })
  }

  // כותרות צד: בתצוגה זו הצד הפנימי מימין והחיצוני משמאל
  placeMargin() { this.sideLook = sideConf(app.meta); this.margin.dataset.side = sideIsLeft(this.sideLook.side, true) ? 'l' : 'r' }
  lookSide(row, n) {
    const t = row.txt, look = this.sideLook || sideConf(app.meta)
    const sig = JSON.stringify(look) + n.sys
    if (t.dataset.look === sig) return
    t.className = 'pw-txt ky-doc'; for (const k of ['font-weight', 'color', 'font-family', 'font-size']) t.style.removeProperty(k)
    styleSide(t, look, app.sys(n.sys)?.color || '#555'); t.dataset.look = sig
  }

  // ---------- גלילה יציבה ----------
  scrollAnchor() {
    const view = app.view, pane = this.ws.editorPane
    const pr = pane.getBoundingClientRect()
    try {
      const target = this.live?.innerView?.hasFocus() ? this.live.row.el : null
      if (target) return { el: target, y: target.getBoundingClientRect().top }
      const head = view.state.selection.head
      const c = view.coordsAtPos(head)
      if (c.top >= pr.top && c.top <= pr.bottom) return { pos: head, y: c.top }
      const hit = view.posAtCoords({ left: pr.left + pr.width / 2, top: pr.top + 40 })
      if (hit) return { pos: hit.pos, y: view.coordsAtPos(hit.pos).top }
    } catch (e) { }
    return null
  }
  restoreAnchor(a) {
    if (!a) return
    try {
      const y = a.el ? a.el.getBoundingClientRect().top : app.view.coordsAtPos(Math.min(a.pos, app.view.state.doc.content.size)).top
      const d = y - a.y
      if (Math.abs(d) > 0.5) this.ws.editorPane.scrollTop += d
    } catch (e) { }
  }

  // ---------- מעבר בין הגוף לביאורים ----------
  posOf(id) {
    const doc = app.view.state.doc
    let p = this.npos.get(id)
    if (p != null && p < doc.content.size) { const n = doc.nodeAt(p); if (n && n.type.name === 'note' && n.attrs.id === id) return p }
    this.npos = new Map(topNotes(doc).map(n => [n.id, n.pos]))
    return this.npos.get(id) ?? null
  }

  // נקרא מ־NoteView (לחיצה על ציון, קיצור מערכת, ביאור חדש)
  focusNote(id, where = 'end') {
    if (!this.active) return false
    let row = this.rows.get(id)
    const pos = this.posOf(id)
    if (pos == null) return false
    if (!row || !row.el.isConnected || row.node !== app.view.state.doc.nodeAt(pos)) { this.paginate(); row = this.rows.get(id); if (!row) { this.paginate(true); row = this.rows.get(id) } }
    if (!row) return false
    this.mount(row, where)
    return true
  }

  mount(row, where = 'end') {
    if (this.live && this.live.row === row) { this.live.innerView.focus(); if (where && where.x != null) this.placeAt(this.live.innerView, where); return }
    this.unmount()
    const id = row.id
    const pos = this.posOf(id)
    if (pos == null) return
    const node = app.view.state.doc.nodeAt(pos)
    const self = this
    const nv = {
      isPage: true, row, node, outerView: app.view, innerView: null, keptOpen: false,
      getPos: () => self.posOf(id),
      sysCfg: () => app.sys(nv.node.attrs.sys),
      close: () => self.unmount(),
      render() { },
    }
    if (app.pendingReturn && app.pendingReturn.id === id) {
      nv.returnDelta = app.pendingReturn.delta ?? null; nv.returnAfter = !!app.pendingReturn.before; nv.returnGap = app.pendingReturn.gap ?? null; nv.isNew = !!app.pendingReturn.isNew
      app.pendingReturn = null
    } else { nv.returnDelta = null; nv.returnGap = 0; nv.isNew = false }
    const outer = () => app.view
    const keys = keydownHandler({
      'Escape': () => { closeNote(nv); return true },
      'Mod-z': () => undo(outer().state, outer().dispatch),
      'Mod-y': () => redo(outer().state, outer().dispatch),
      'Shift-Mod-z': () => redo(outer().state, outer().dispatch),
      'Enter': (state, dispatch) => { dispatch(state.tr.replaceSelectionWith(schema.nodes.hard_break.create()).scrollIntoView()); return true },
      'Shift-Enter': (state, dispatch) => { dispatch(state.tr.replaceSelectionWith(schema.nodes.hard_break.create()).scrollIntoView()); return true },
      'ArrowUp': (state, dispatch, v) => this.arrow(nv, v, -1),
      'ArrowDown': (state, dispatch, v) => this.arrow(nv, v, 1),
    })
    const base = keydownHandler(baseKeymap)
    row.txt.replaceChildren()
    const s = app.sys(node.attrs.sys)
    nv.innerView = new EditorView(row.txt, {
      state: EditorState.create({ doc: node, plugins: [new Plugin({ props: { handleKeyDown: (v, e) => app.handleKey(v, e) || keys(v, e) || base(v, e) } })] }),
      dispatchTransaction: tr => this.dispatchInner(nv, tr),
      nodeViews: { note: (n, v, gp) => new NoteView(n, v, gp) },
      attributes: { class: 'pw-ed' + (s.smartIndent ? ' smart-indent' : ''), dir: 'rtl', spellcheck: app.prefs?.spellcheck ? 'true' : 'false', 'data-sys': node.attrs.sys, 'data-note-id': id },
      handleTextInput(view, from, to, text) {
        const cfg = nv.sysCfg()
        if (app.tab.meta.settings.triggers && cfg.close && text === cfg.close) { closeNote(nv); return true }
        return app.triggerInput(view, text)
      },
      handleDOMEvents: { focus: () => { app.activeInner = nv; app.emit('selection'); return false } },
      handlePaste: app.handlePaste,
      transformPasted: app.transformPasted,
    })
    row.live = nv
    row.el.classList.add('live')
    this.live = nv
    app.activeInner = nv
    const iv = nv.innerView
    if (where === 'start') iv.dispatch(iv.state.tr.setSelection(TextSelection.atStart(iv.state.doc)))
    else if (where && where.x != null) this.placeAt(iv, where)
    else iv.dispatch(iv.state.tr.setSelection(TextSelection.atEnd(iv.state.doc)))
    iv.focus()
    refreshNoteLabels(row.txt)
    row.el.scrollIntoView({ block: 'nearest' })
    app.emit('noteOpen', nv)
  }
  placeAt(iv, { x, y }) {
    const hit = iv.posAtCoords({ left: x, top: y })
    if (hit) iv.dispatch(iv.state.tr.setSelection(TextSelection.near(iv.state.doc.resolve(hit.pos))))
  }
  unmount() {
    const nv = this.live
    if (!nv) return
    this.live = null
    const row = nv.row
    const iv = nv.innerView
    nv.innerView = null
    iv?.destroy()
    row.live = null
    row.el.classList.remove('live')
    const pos = this.posOf(row.id)
    const node = pos != null ? app.view.state.doc.nodeAt(pos) : null
    if (node) { row.node = node; row.txt.replaceChildren(this.staticContent(node)) }
    if (app.activeInner === nv) app.activeInner = null
    app.emit('noteClose', nv)
  }
  dispatchInner(nv, tr) {
    const { state, transactions } = nv.innerView.state.applyTransaction(tr)
    nv.innerView.updateState(state)
    if (!tr.getMeta('fromOutside')) {
      const pos = nv.getPos()
      if (pos == null) return
      const outerTr = app.view.state.tr
      const map = StepMap.offset(pos + 1)
      for (const t of transactions) for (const step of t.steps) outerTr.step(step.map(map))
      if (outerTr.docChanged) app.view.dispatch(outerTr)
    }
    this.relocateLive()
    app.emit('selection')
  }
  // שינוי בגוף מבחוץ (ביטול, החלפה) מתעדכן בביאור הפתוח
  syncLive() {
    const nv = this.live
    if (!nv || !nv.innerView) return
    const pos = this.posOf(nv.row.id)
    if (pos == null) { this.unmount(); return }
    const node = app.view.state.doc.nodeAt(pos)
    nv.node = node
    const state = nv.innerView.state
    const start = node.content.findDiffStart(state.doc.content)
    if (start != null) {
      let { a: endA, b: endB } = node.content.findDiffEnd(state.doc.content)
      const overlap = start - Math.min(endA, endB)
      if (overlap > 0) { endA += overlap; endB += overlap }
      nv.innerView.dispatch(state.tr.replace(start, endB, node.slice(start, endA)).setMeta('fromOutside', true))
    }
  }
  // חץ למעלה/למטה בקצה הביאור: לביאור הסמוך בעמוד, ומהקצה – לגוף
  arrow(nv, v, dir) {
    if (!v.endOfTextblock(dir < 0 ? 'up' : 'down')) return false
    const k = this.pages.findIndex(p => p.order?.some(n => n.id === nv.row.id))
    if (k < 0) return false
    const list = this.pages[k].order, i = list.findIndex(n => n.id === nv.row.id)
    const next = list[i + dir]
    if (next && this.rows.get(next.id)) { this.mount(this.rows.get(next.id), dir < 0 ? 'end' : 'start'); return true }
    this.toBody(this.pages[k], dir)
    return true
  }
  // dir<0: סוף הגוף בעמוד; dir>0: תחילת העמוד הבא
  toBody(pg, dir) {
    if (!pg) return
    const view = app.view, doc = view.state.doc
    this.unmount()
    let pos
    if (!pg.brk) pos = dir < 0 ? doc.content.size : doc.content.size
    else pos = pg.brk.kind === 'inline' && dir < 0 ? pg.brk.pos - 1 : pg.brk.pos
    pos = Math.max(0, Math.min(pos, doc.content.size))
    const sel = TextSelection.near(doc.resolve(pos), dir < 0 ? -1 : 1)
    view.dispatch(view.state.tr.setSelection(sel).scrollIntoView())
    view.focus()
  }

  // ---------- שם מערכת ומפריד ----------
  editName(span, sysId) {
    const old = span.textContent
    span.contentEditable = 'plaintext-only'
    if (span.contentEditable !== 'plaintext-only') span.contentEditable = 'true'
    span.classList.add('editing')
    span.focus()
    const r = document.createRange(); r.selectNodeContents(span); const s = getSelection(); s.removeAllRanges(); s.addRange(r)
    const done = save => {
      span.removeEventListener('blur', onBlur); span.removeEventListener('keydown', onKey)
      span.contentEditable = 'false'; span.classList.remove('editing')
      const txt = span.textContent.replace(/\s+/g, ' ').trim()
      if (!save || !txt || txt === old) { span.textContent = old; return }
      this.renameSystem(sysId, txt)
    }
    const onBlur = () => done(true)
    const onKey = e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); span.blur() } else if (e.key === 'Escape') { e.preventDefault(); done(false); app.view.focus() } }
    span.addEventListener('blur', onBlur); span.addEventListener('keydown', onKey)
  }
  renameSystem(sysId, name) {
    const s = app.meta.systems.find(x => x.id === sysId)
    if (!s) return
    const old = s.name
    s.name = name
    for (const sec of app.meta.layout?.sections || []) if (sec.systems?.length === 1 && sec.systems[0] === sysId && sec.title === old) sec.title = name
    app.metaChanged()
    app.toast('שם המערכת: ' + name)
  }
  sepMenu(anchor, sysId) {
    document.querySelector('.pw-menu')?.remove()
    const st = app.meta.settings
    const cur = app.sys(sysId).separator || ''
    const item = (label, on, f) => el('button', { class: 'pw-mi' + (on ? ' on' : ''), onmousedown: e => e.preventDefault(), onclick: () => { menu.remove(); f() } }, label)
    const menu = el('div', { class: 'pw-menu', role: 'menu' },
      el('div', { class: 'pw-mh' }, 'המפריד של ' + app.sys(sysId).name),
      ...[['', 'לפי ברירת המחדל'], ...PW_SEPS].map(([k, n]) => item(n, k === cur, () => { setRuleStyle(app.meta, k, sysId); app.metaChanged() })),
      el('div', { class: 'pw-mh' }, 'כותרות'),
      item(st.pwTitles === false ? 'הצגת שמות המערכות' : 'הסתרת שמות המערכות', false, () => { st.pwTitles = st.pwTitles === false; app.metaChanged() }),
      el('div', { class: 'pw-mh' }, 'כותרות צד'),
      item('עיצוב כותרות צד ומפריד…', false, () => sideHeadsDialog('side')))
    document.body.append(menu)
    const r = anchor.getBoundingClientRect()
    menu.style.top = Math.min(window.innerHeight - menu.offsetHeight - 8, r.bottom + 4) + 'px'
    menu.style.left = Math.max(8, r.left - menu.offsetWidth + r.width) + 'px'
    placeFloating(anchor, menu, { placement: 'bottom-end', gap: 4 })
    const off = e => { if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('mousedown', off, true) } }
    setTimeout(() => document.addEventListener('mousedown', off, true), 0)
  }
  // פקודה מהרצועה: הסתרה והצגה של שמות המערכות / בחירת מפריד
  setSep(k) { setRuleStyle(app.meta, k); app.metaChanged() }

  // ---------- כותרת צד בלחיצה בשוליים ----------
  sideSystem() { return app.meta?.systems.find(s => s.role === 'side') }
  installMargin() {
    let line = null
    const marginZone = e => {
      if (!this.active || !app.view) return null
      const pr = this.paper.getBoundingClientRect(), ratio = this.ratio()
      if (this.margin.dataset.side === 'r') {
        const inn = parseFloat(this.paper.style.getPropertyValue('--pw-in')) * ratio
        if (!(e.clientX < pr.right && e.clientX > pr.right - inn + 4)) return null
      } else {
        const out = parseFloat(this.paper.style.getPropertyValue('--pw-out')) * ratio
        if (!(e.clientX > pr.left && e.clientX < pr.left + out - 4)) return null
      }
      if (e.target.closest?.('.pw-w, .pw-side')) return null
      const cr = app.view.dom.getBoundingClientRect()
      const hit = app.view.posAtCoords({ left: cr.right - 3, top: e.clientY })
      if (!hit) return null
      const c = app.view.coordsAtPos(hit.pos)
      if (Math.abs((c.top + c.bottom) / 2 - e.clientY) > (c.bottom - c.top)) return null
      return { pos: hit.pos, y: (c.top - pr.top) / ratio }
    }
    this.paper.addEventListener('mousemove', e => {
      if (!this.sideSystem()) { this.ghost.classList.remove('show'); return }
      line = marginZone(e)
      this.ghost.classList.toggle('show', !!line)
      if (line) this.ghost.style.top = line.y + 'px'
    })
    this.paper.addEventListener('mouseleave', () => this.ghost.classList.remove('show'))
    this.ghost.addEventListener('mousedown', e => {
      e.preventDefault(); e.stopPropagation()
      const s = this.sideSystem()
      if (!line || !s) return
      this.addSide(line.pos)
    })
  }
  addSide(pos) {
    const s = this.sideSystem()
    if (!s) { app.toast('אין בחיבור מערכת בתפקיד "כותרת צד"'); return false }
    const view = app.view
    view.focus()
    view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(pos), 1)))
    return createNote(view, s.id)
  }

  // חץ למעלה/למטה בגוף ליד גבול עמוד: הדפדפן לא יודע לדלג על הגבול (קופץ לקצה המסמך), ולכן מדלגים כאן
  vertical(view, e) {
    if (!this.active || view !== app.view || e.altKey || e.ctrlKey || e.metaKey) return false
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return false
    const down = e.key === 'ArrowDown'
    const sel = view.state.selection
    let cur
    try { cur = view.coordsAtPos(sel.head, down ? 1 : -1) } catch (err) { return false }
    if (this.goalX == null || this.goalHead !== sel.head) this.goalX = cur.left
    const lh = Math.max(4, cur.bottom - cur.top)
    const y = down ? cur.bottom + lh * 0.6 : cur.top - lh * 0.6
    const w = [...view.dom.querySelectorAll('.pw-w')].map(x => x.getBoundingClientRect()).find(r => y >= r.top - 1 && y <= r.bottom + 1)
    if (!w) { this.goalX = null; return false }
    const ty = down ? w.bottom + lh * 0.6 : w.top - lh * 0.6
    const hit = view.posAtCoords({ left: this.goalX, top: ty })
    let pos = hit ? hit.pos : (down ? view.state.doc.content.size : 0)
    const doc = view.state.doc
    pos = Math.max(0, Math.min(pos, doc.content.size))
    const $p = doc.resolve(pos)
    const next = $p.parent.inlineContent ? TextSelection.create(doc, e.shiftKey ? sel.anchor : pos, pos) : TextSelection.near($p, down ? 1 : -1)
    view.dispatch(view.state.tr.setSelection(next).scrollIntoView())
    this.goalHead = next.head
    return true
  }

  // מקשי חיצים בגוף לא פותחים ביאור (רק בוחרים את הציון); לחיצה או קיצור פותחים
  installArrowWatch() {
    this.arrowAt = 0
    document.addEventListener('keydown', e => { if (e.key.startsWith('Arrow')) this.arrowAt = performance.now() }, true)
  }
  fromArrow() { return performance.now() - this.arrowAt < 120 }
}

// סיכום גובה הביאורים של עמוד: ריפוד, כותרת לכל מערכת שמופיעה, וכל ביאור
class NotesAcc {
  // 2.9: הביאור האחרון בעמוד יכול להתחלק (שורות ראשונות כאן, ההמשך בראש בלוק הביאורים של העמוד הבא)
  constructor(heights) { this.H = heights; this.list = []; this.h = 0; this.sys = new Map(); this.split = null; this.locked = null }
  lines(n) { const H = this.H; return H.lh ? Math.max(1, Math.round(((H.row.get(n.id) || 0) - H.rowPad) / H.lh)) : 1 }
  // גובה חלק: from = השורה הראשונה, count = מספר השורות (null = עד הסוף)
  partH(n, from, count) {
    const H = this.H
    if (!from && count == null) return H.row.get(n.id) || 0
    if (count == null) return (this.lines(n) - from) * H.lh + H.rowPad
    return count * H.lh + H.rowPad / 2
  }
  itemH(it) { return this.partH(it, it.from || 0, it.count ?? null) }
  headFor(sys, seen) { if (this.sys.has(sys) || seen?.has(sys)) return 0; seen?.add(sys); return this.H.head.get(sys) || 0 }
  extra(ns) {
    if (!ns.length) return 0
    let d = this.list.length ? 0 : this.H.pad
    const seen = new Set()
    for (const n of ns) d += (this.H.row.get(n.id) || 0) + this.headFor(n.sys, seen)
    return d
  }
  // הביאור שהתחלק חוזר להיות שלם כשנוסף אחריו ביאור מאותה מערכת
  joins(ns) { return !!this.split && ns.some(n => n.sys === this.split.n.sys) }
  fullH() { if (!this.split) return this.h; const it = this.list[this.split.idx]; return this.h - this.itemH(it) + this.partH(it, it.from || 0, null) }
  with(ns) { return (this.joins(ns) ? this.fullH() : this.h) + this.extra(ns) }
  // מועמדים לחלוקה: הביאור האחרון של כל מערכת (רק חלוקה אחת בעמוד)
  candidates(ns) {
    const last = new Map()
    this.list.forEach((it, idx) => last.set(it.sys, { it, idx, inNs: false }))
    for (const n of ns) last.set(n.sys, { it: n, inNs: true })
    return [...last.values()]
  }
  minH() {
    const H = this.H
    if (!this.list.length || this.locked || !H.lh) return this.h
    let best = 0
    for (const c of this.candidates([])) { const it = c.it, cur = this.itemH(it), full = this.partH(it, it.from || 0, null); if (this.split && this.split.idx !== c.idx) continue; best = Math.max(best, cur - Math.min(full, 2 * H.lh + H.rowPad / 2)) }
    return this.h - Math.max(0, best)
  }
  // האם ns נכנס במקום room; אם רק בחלוקת ביאור – מחזיר את החלוקה (הביאור הארוך ביותר שאפשר)
  fit(ns, room) {
    const total = this.with(ns)
    if (total <= room) return { split: null }
    const H = this.H
    if (!H.lh || this.locked) return null
    let best = null
    for (const c of this.candidates(ns)) {
      const it = c.it
      if (this.split && !this.joins(ns) && (c.inNs || c.idx !== this.split.idx)) continue
      const from = c.inNs ? 0 : (it.from || 0)
      const cur = c.inNs ? (H.row.get(it.id) || 0) : (this.split && c.idx === this.split.idx && this.joins(ns) ? this.partH(it, from, null) : this.itemH(it))
      const base = total - cur
      const k = Math.floor((room - base - H.rowPad / 2) / H.lh)
      const rest = this.lines(it) - from
      if (k >= 2 && rest - k >= 1 && (!best || rest > best.rest)) best = { id: it.id, k, rest }
    }
    return best ? { split: { id: best.id, k: best.k } } : null
  }
  add(ns, res) {
    if (this.joins(ns)) { const it = this.list[this.split.idx]; this.h += this.partH(it, it.from || 0, null) - this.itemH(it); it.count = null; this.split = null }
    if (ns.length) { this.h += this.extra(ns); for (const n of ns) { this.list.push({ ...n }); this.sys.set(n.sys, (this.sys.get(n.sys) || 0) + 1) } }
    const sp = res?.split
    if (sp) {
      let idx = -1
      for (let q = this.list.length - 1; q >= 0; q--) if (this.list[q].id === sp.id) { idx = q; break }
      const it = this.list[idx]
      if (it) {
        if (this.split && this.split.idx !== idx) { const o = this.list[this.split.idx]; this.h += this.partH(o, o.from || 0, null) - this.itemH(o); o.count = null }
        const before = this.itemH(it)
        it.count = sp.k
        this.h += this.itemH(it) - before
        this.split = { idx, n: it, from: (it.from || 0) + sp.k }
      }
    }
  }
  // חלק שממשיך מהעמוד הקודם, בראש העמוד
  addPart(n, from, count) {
    const it = { ...n, from, count }
    this.h += (this.list.length ? 0 : this.H.pad) + this.headFor(n.sys) + this.itemH(it)
    this.list.push(it); this.sys.set(n.sys, (this.sys.get(n.sys) || 0) + 1)
    if (count != null) this.locked = { n, from: from + count }
  }
  // סוף המסמך: אין עמוד הבא, הביאור נשאר שלם
  unsplit() { if (!this.split) return; const it = this.list[this.split.idx]; this.h += this.partH(it, it.from || 0, null) - this.itemH(it); it.count = null; this.split = null }
  carryOut() { const c = this.split || this.locked; if (!c) return null; const { from, count, ...n } = c.n; return { n, from: c.from } }
  addItems(items) { for (const it of items) { if (!it.from && it.count == null) this.add([it]); else this.addPart(it, it.from || 0, it.count ?? null) } }
  snap() { return { list: this.list.map(x => ({ ...x })), h: this.h, sys: new Map(this.sys), split: this.split && { ...this.split }, locked: this.locked } }
  restore(s) { this.list = s.list; this.h = s.h; this.sys = s.sys; this.split = s.split ? { ...s.split, n: s.list[s.split.idx] } : null; this.locked = s.locked }
}
