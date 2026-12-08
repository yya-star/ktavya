// 3.0: חלון העלון – עמודים עם מסגרות חופשיות.
// ציור: מסגרות טקסט (שרשרות מקושרות, טורים, עטיפה סביב אובייקטים), תמונות, צורות ורקע עמוד.
// עריכה: בחירה, גרירה, שינוי גודל וסיבוב ב־Moveable (MIT), שכבות; לחיצה כפולה על מסגרת טקסט
// מכניסה לתוכה את העורך של כתביא עצמו (app.view) כשרק הסיפור שלה גלוי.
import { TextSelection } from 'prosemirror-state'
// closeHistory של prosemirror-history (המפתח שלו: 'closeHistory$'); הפונקציה עצמה לא נכללת בחבילה
const closeHistory = tr => tr.setMeta('closeHistory$', true)
import { app } from '../../ctx.js'
import { el, MM, newId } from '../../util.js'
import { confirmDlg, dialog } from '../dom.js'
import { schema } from '../../doc/schema.js'
import { docCSS } from '../../doc/docstyles.js'
import { MetadataStep } from '../../editor/metastep.js'
import { storyRanges, storyDoc, chainOf, PAGE_SIZES } from '../../leaflet/model.js'
import { storyRecords, pourStory, addExclusions } from '../../leaflet/flow.js'
import { leafKey } from '../../leaflet/plugin.js'

const px = mm => mm * MM
const ASSETS = '__assets'

export class LeafletView {
  constructor(ws) {
    this.ws = ws
    this.canvas = el('div', { class: 'ly-canvas' })
    this.bar = el('div', { class: 'ly-bar' })
    // 3.1: המעטפת תופסת את הגודל האמיתי אחרי הזום – כך אפשר לגלול לכל חלקי העמוד, והידיות נשארות צמודות
    this.sizer = el('div', { class: 'ly-sizer' }, this.canvas)
    this.scroller = el('div', { class: 'ly-scroll', tabindex: '0' }, this.sizer)
    this.pane = el('div', { class: 'leaf-pane hidden' }, this.bar, this.scroller)
    this.styleEl = el('style', {})
    this.pane.append(this.styleEl)
    this.sel = null; this.editing = null; this.zoom = 1; this.linkFrom = null
    this.moveable = null; this.mvLoading = null
    this.group = new Set()
    this.timer = 0
    this.scroller.addEventListener('mousedown', e => this.onDown(e))
    this.scroller.addEventListener('dblclick', e => this.onDbl(e))
    this.scroller.addEventListener('keydown', e => this.onKey(e))
    this.scroller.addEventListener('scroll', () => this.moveable?.updateRect())
    app.on('tab', () => { if (this.editing) this.exitEdit(false); this.sel = null; this.group?.clear(); this.sync() })
    app.on('meta', () => this.active && this.schedule(30))
    app.on('doc', () => this.active && !this.editing && this.schedule(180))
    window.addEventListener('resize', () => this.moveable?.updateRect())
    // 3.1: כל שינוי גודל של החלון הפנימי (חלונית צד, סרגל, DPI) מזיז את העמודים – הידיות מתעדכנות מיד
    if (typeof ResizeObserver === 'function') {
      this.ro = new ResizeObserver(() => this.refreshHandles())
      this.ro.observe(this.scroller); this.ro.observe(this.sizer)
    }
    this.busy = false
  }

  // מיישר את מסגרת השליטה למסגרת האמיתית (גם אם האלמנט צויר מחדש)
  refreshHandles() {
    const mv = this.moveable
    if (!mv || this.busy) return
    const t = mv.target
    if (t && !t.isConnected) { const n = this.sel && this.frameEl(this.sel); mv.target = n || null }
    if (mv.target) mv.updateRect()
  }

  get L() { return app.meta?.leaflet }
  get active() { return !!this.L }

  // ---------- הצגה ----------
  sync() {
    const on = this.active
    this.pane.classList.toggle('hidden', !on)
    if (!on) { this.canvas.replaceChildren(); this.setTarget(null); return }
    this.render()
  }
  // 3.1: לא מציירים מחדש באמצע גרירה/שינוי גודל – אחרת הידיות נשארות על אלמנט שכבר הוחלף
  schedule(ms) { clearTimeout(this.timer); this.timer = setTimeout(() => this.busy ? this.schedule(120) : this.render(), ms) }

  async ensureMoveable() {
    if (this.moveable) return this.moveable
    if (!this.mvLoading) this.mvLoading = import('moveable').then(m => {
      const Moveable = m.default?.default || m.default
      this.moveable = new Moveable(this.scroller, {
        target: null, draggable: true, resizable: true, rotatable: true, snappable: true, origin: false,
        keepRatio: false, throttleDrag: 0, throttleResize: 0, throttleRotate: 0, snapThreshold: 6, isDisplaySnapDigit: true,
        snapDirections: { top: true, left: true, bottom: true, right: true, center: true, middle: true },
        elementSnapDirections: { top: true, left: true, bottom: true, right: true, center: true, middle: true },
        renderDirections: ['nw', 'n', 'ne', 'w', 'e', 'sw', 's', 'se'], rotationPosition: 'top',
      })
      this.wireMoveable(this.moveable)
      return this.moveable
    })
    return this.mvLoading
  }

  frame(id) { return this.L?.frames.find(f => f.id === id) }
  frameEl(id) { return this.canvas.querySelector(`.ly-frame[data-id="${id}"]`) }
  transform(f, x = px(f.x), y = px(f.y), r = f.rot || 0) { return `translate(${x}px,${y}px) rotate(${r}deg)` }

  wireMoveable(mv) {
    let cur = null
    const fOf = e => this.frame(e.target.dataset.id)
    for (const k of ['dragEnd', 'resizeEnd', 'rotateEnd']) mv.on(k, () => { this.busy = false })
    mv.on('dragStart', e => { const f = fOf(e); if (!f || this.editing?.id === f.id || f.lock) return false; cur = { f, x: px(f.x), y: px(f.y) }; this.busy = true; e.set([cur.x, cur.y]) })
      .on('drag', e => { if (!cur) return; [cur.x, cur.y] = e.beforeTranslate; e.target.style.transform = this.transform(cur.f, cur.x, cur.y) })
      .on('dragEnd', e => { if (cur && e.lastEvent) this.commit(() => { cur.f.x = round(cur.x / MM); cur.f.y = round(cur.y / MM) }); cur = null })
      .on('resizeStart', e => { const f = fOf(e); if (!f || f.lock) return false; cur = { f, x: px(f.x), y: px(f.y), w: px(f.w), h: px(f.h) }; this.busy = true; e.setOrigin(['%', '%']); e.dragStart && e.dragStart.set([cur.x, cur.y]) })
      .on('resize', e => { if (!cur) return; cur.w = e.width; cur.h = e.height; [cur.x, cur.y] = e.drag.beforeTranslate; Object.assign(e.target.style, { width: cur.w + 'px', height: cur.h + 'px', transform: this.transform(cur.f, cur.x, cur.y) }) })
      .on('resizeEnd', e => { if (cur && e.lastEvent) this.commit(() => Object.assign(cur.f, { x: round(cur.x / MM), y: round(cur.y / MM), w: Math.max(2, round(cur.w / MM)), h: Math.max(type0(cur.f) ? 0.1 : 2, round(cur.h / MM)) })); cur = null })
      .on('rotateStart', e => { const f = fOf(e); if (!f || f.lock) return false; cur = { f, r: f.rot || 0 }; this.busy = true; e.set(cur.r) })
      .on('rotate', e => { if (!cur) return; cur.r = e.beforeRotate; e.target.style.transform = this.transform(cur.f, undefined, undefined, cur.r) })
      .on('rotateEnd', e => { if (cur && e.lastEvent) this.commit(() => { cur.f.rot = Math.round(((cur.r % 360) + 360) % 360 * 10) / 10 }); cur = null })
  }

  async setTarget(node) {
    if (!node && !this.moveable) return
    const mv = await this.ensureMoveable()
    mv.target = node || null
    if (node) {
      const page = node.closest('.ly-page')
      mv.elementGuidelines = [page, ...page.querySelectorAll('.ly-frame')].filter(x => x !== node)
      mv.updateRect()
    }
  }

  // ---------- שינוי ונתונים ----------
  // שינוי במבנה העלון (meta) וגם, אם צריך, במסמך – בעסקה אחת (ביטול אחד מחזיר הכול)
  commit(change, docChange) {
    const view = app.view, tab = app.tab
    const old = tab.metaSnapshot || JSON.stringify(tab.meta)
    change()
    const tr = view.state.tr
    if (docChange) docChange(tr)
    const next = JSON.stringify(tab.meta)
    if (next !== old) tr.step(new MetadataStep(old, next))
    // 3.1: כל פעולה בעלון היא צעד ביטול נפרד (לא מתמזגת עם פעולה קודמת שנעשתה מהר)
    if (tr.docChanged || next !== old) view.dispatch(closeHistory(tr))
  }

  // ---------- ציור ----------
  render() {
    clearTimeout(this.timer)
    const L = this.L
    if (!L) return
    const meta = app.meta, doc = app.view.state.doc
    this.styleEl.textContent = docCSS(meta, '.ly-text')
    const scrollTop = this.scroller.scrollTop
    this.canvas.replaceChildren()
    this.canvas.style.transform = this.zoom !== 1 ? `scale(${this.zoom})` : ''
    this.canvas.style.width = px(L.w) + 'px'
    this.sizer.style.width = px(L.w) * this.zoom + 'px'
    const assets = this.assets(doc)
    L.pages.forEach((p, i) => {
      const page = el('div', { class: 'ly-page' + (p.border ? ' ly-pb-' + p.border : ''), 'data-page': String(i), style: { width: px(L.w) + 'px', height: px(L.h) + 'px', background: p.bg || '#fff' } })
      page.append(el('div', { class: 'ly-pnum' }, 'עמוד ' + (i + 1)))
      this.canvas.append(page)
    })
    const pages = [...this.canvas.querySelectorAll('.ly-page')]
    for (const f of [...L.frames].sort((a, b) => (a.z || 0) - (b.z || 0))) {
      const page = pages[f.page]; if (!page) continue
      page.append(this.drawFrame(f, assets))
    }
    // טקסט: כל סיפור לשרשרת שלו
    const ranges = storyRanges(doc)
    const stories = new Set(L.frames.filter(f => f.type === 'text').map(f => f.story))
    for (const sid of stories) {
      if (this.editing?.story === sid) continue
      const r = ranges.get(sid)
      const chain = chainOf(meta, sid)
      const hosts = []
      for (const f of chain) hosts.push(...this.hostsOf(f))
      if (!r) { for (const f of chain) this.frameEl(f.id)?.classList.add('ly-missing'); continue }
      try {
        const over = pourStory(storyRecords(storyDoc(doc, r), meta), hosts)
        const last = chain.at(-1); if (over && last) this.frameEl(last.id)?.classList.add('ly-overflow')
        for (const f of chain) this.valign(f)
      } catch (e) { app.logError?.(e, 'leaflet pour') }
    }
    if (this.editing) this.mountEditor()
    this.sizer.style.height = this.canvas.offsetHeight * this.zoom + 'px'
    this.scroller.scrollTop = scrollTop
    const s = this.sel && this.frameEl(this.sel)
    if (!s) this.sel = null
    this.setTarget(this.editing ? null : s || null)
    for (const n of this.canvas.querySelectorAll('.ly-frame')) n.classList.toggle('ly-sel', n.dataset.id === this.sel)
    this.markGroup()
    this.drawBar()
    app.emit('leaflet')
  }

  drawFrame(f, assets) {
    const node = el('div', { class: 'ly-frame ly-' + f.type + (f.lock ? ' ly-locked' : ''), 'data-id': f.id, 'data-type': f.type })
    Object.assign(node.style, { width: px(f.w) + 'px', height: px(f.h) + 'px', transform: this.transform(f), zIndex: String(f.z || 0) })
    if (f.type === 'text') {
      if (f.bg) node.style.background = f.bg
      if (f.border) node.style.border = `${f.borderW || 0.5}pt solid ${f.border}`
      if (f.color) node.style.color = f.color
      const cols = Math.max(1, Math.min(4, f.cols || 1))
      const box = el('div', { class: 'ly-cols', style: { padding: px(f.pad || 0) + 'px', gap: px(f.gap ?? 4) + 'px' } })
      for (let c = 0; c < cols; c++) box.append(el('div', { class: 'ly-host ly-text ky-doc pv', style: f.color ? { color: f.color } : {} }))
      node.append(box)
      if (chainOf(app.meta, f.story).length > 1) node.append(el('span', { class: 'ly-chain', title: 'מסגרת מקושרת: הטקסט ממשיך במסגרת הבאה' }, String(chainOf(app.meta, f.story).findIndex(x => x.id === f.id) + 1)))
    } else if (f.type === 'image') {
      const src = f.img ? assets.get(f.img) : f.src
      if (src) node.append(el('img', { src, draggable: 'false', style: { objectFit: f.fit || 'cover' } }))
      else node.append(el('div', { class: 'ly-ph' }, '🖼 לחיצה כפולה להוספת תמונה'))
    } else if (f.type === 'shape') node.append(shapeSVG(f))
    return node
  }

  // מאגרי הטקסט של מסגרת (טור = מאגר), כולל אזורי עטיפה מאובייקטים שחופפים
  hostsOf(f) {
    const node = this.frameEl(f.id); if (!node) return []
    const cols = [...node.querySelectorAll('.ly-host')]
    const n = cols.length, pad = f.pad || 0, gap = f.gap ?? 4
    const colW = (f.w - 2 * pad - gap * (n - 1)) / n, innerH = f.h - 2 * pad
    // עטיפה רק סביב אובייקטים שמעל מסגרת הטקסט (רקע שמאחורי הטקסט לא דוחף אותו)
    const wraps = this.L.frames.filter(o => o.id !== f.id && o.page === f.page && o.wrap && (o.z || 0) > (f.z || 0))
    return cols.map((host, i) => {
      // הטורים מימין לשמאל
      const right = f.x + f.w - pad - i * (colW + gap), left = right - colW, top = f.y + pad
      const ex = []
      if (!f.rot) for (const o of wraps) {
        const g = o.wrapGap ?? 3
        const ol = o.x - g, or = o.x + o.w + g, ot = o.y - g, ob = o.y + o.h + g
        if (or <= left || ol >= right || ob <= top || ot >= top + innerH) continue
        let side = o.wrapSide && o.wrapSide !== 'auto' ? o.wrapSide : null
        const covers = (Math.min(or, right) - Math.max(ol, left)) / colW
        if (!side) side = covers > 0.66 ? 'full' : ((ol + or) / 2 > (left + right) / 2 ? 'right' : 'left')
        const w = side === 'right' ? right - ol : side === 'left' ? or - left : colW
        ex.push({ top: px(ot - top), h: px(ob - ot), side, w: px(Math.max(0, Math.min(colW, w))) })
      }
      host.replaceChildren()
      if (ex.length) addExclusions(host, ex)
      return { el: host, h: px(innerH) }
    })
  }

  valign(f) {
    if (!f.valign || f.valign === 'top') return
    for (const host of this.frameEl(f.id)?.querySelectorAll('.ly-host') || []) {
      if (host.querySelector('.ly-ex')) continue
      const kids = [...host.children]; if (!kids.length) continue
      const used = kids.at(-1).getBoundingClientRect().bottom - host.getBoundingClientRect().top
      const room = host.clientHeight - used / this.zoom
      if (room > 0) host.style.paddingTop = (f.valign === 'middle' ? room / 2 : room) + 'px'
    }
  }

  assets(doc) {
    const m = new Map(), r = storyRanges(doc).get(ASSETS)
    if (r) doc.nodesBetween(r.from, r.to, n => { if (n.type.name === 'image') m.set(n.attrs.id, n.attrs.src); return n.type.name !== 'image' })
    return m
  }

  // ---------- עכבר ומקלדת ----------
  onDown(e) {
    if (e.target.closest('.moveable-control-box')) return
    const fe = e.target.closest('.ly-frame')
    if (this.editing) {
      if (fe && fe.dataset.id === this.editing.id) return
      this.exitEdit()
    }
    if (this.linkFrom && fe) { e.preventDefault(); this.finishLink(fe.dataset.id); return }
    this.linkFrom = null; this.pane.classList.remove('ly-linking')
    if (!fe) { this.group.clear(); this.select(null); this.scroller.focus({ preventScroll: true }); return }
    this.scroller.focus({ preventScroll: true })
    // 3.3: Shift/Ctrl+לחיצה – בחירה של כמה מסגרות (ליישור ולפיזור)
    if ((e.shiftKey || e.ctrlKey || e.metaKey) && this.sel) {
      e.preventDefault()
      const id = fe.dataset.id
      if (this.group.size === 0) this.group.add(this.sel)
      if (this.group.has(id) && id !== this.sel) this.group.delete(id); else this.group.add(id)
      this.markGroup(); return
    }
    if (!this.group.has(fe.dataset.id)) this.group.clear()
    this.markGroup()
    if (this.sel !== fe.dataset.id) {
      this.select(fe.dataset.id)
      // גרירה מיד בלחיצה הראשונה
      if (this.moveable) this.moveable.dragStart(e)
    }
  }
  onDbl(e) {
    const fe = e.target.closest('.ly-frame'); if (!fe) return
    const f = this.frame(fe.dataset.id); if (!f) return
    if (f.type === 'text') this.enterEdit(f, e)
    else if (f.type === 'image') this.pickImage(f)
  }
  onKey(e) {
    if (this.editing) { if (e.key === 'Escape') { e.preventDefault(); this.exitEdit() } return }
    const mod = e.ctrlKey || e.metaKey
    if (mod && (e.key === 'z' || e.key === 'Z' || e.code === 'KeyZ')) { e.preventDefault(); app.runCommand?.(e.shiftKey ? 'redo' : 'undo'); return }
    if (mod && (e.key === 'y' || e.code === 'KeyY')) { e.preventDefault(); app.runCommand?.('redo'); return }
    const f = this.frame(this.sel); if (!f) return
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.deleteFrame(); return }
    if (e.key === 'Escape') { this.select(null); return }
    if (e.key === 'Enter' && f.type === 'text') { e.preventDefault(); this.enterEdit(f); return }
    const d = e.shiftKey ? 5 : 1, mv = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key]
    if (mv && !f.lock) { e.preventDefault(); this.commit(() => { f.x = round(f.x + mv[0]); f.y = round(f.y + mv[1]) }) }
  }
  select(id) {
    this.sel = id
    for (const n of this.canvas.querySelectorAll('.ly-frame')) n.classList.toggle('ly-sel', n.dataset.id === id)
    this.setTarget(id ? this.frameEl(id) : null)
    this.drawBar()
    app.emit('selection')
  }

  // ---------- עריכת טקסט בתוך המסגרת ----------
  enterEdit(f, ev) {
    const chain = chainOf(app.meta, f.story), first = chain[0] || f
    const view = app.view
    const r = storyRanges(view.state.doc).get(f.story)
    if (!r) { app.toast('הטקסט של המסגרת חסר במסמך'); return }
    this.editing = { id: first.id, story: f.story }
    this.sel = null; this.setTarget(null)
    const tr = view.state.tr.setMeta(leafKey, f.story).setMeta('addToHistory', false)
    const { from } = view.state.selection
    if (from < r.from || from > r.to) tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(r.to - 1, r.from + 1))))
    view.dispatch(tr)
    this.render()
    if (ev) { try { const hit = view.posAtCoords({ left: ev.clientX, top: ev.clientY }); if (hit) view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(hit.pos)))) } catch (e) { } }
    view.focus()
    this.drawBar()
  }
  mountEditor() {
    const node = this.frameEl(this.editing.id)
    if (!node) { this.exitEdit(); return }
    const view = app.view
    if (!this.home) this.home = view.dom.parentNode
    node.classList.add('ly-editing')
    const box = node.querySelector('.ly-cols')
    box.replaceChildren(el('div', { class: 'ly-edit-host' }, view.dom))
    for (const f of chainOf(app.meta, this.editing.story)) if (f.id !== this.editing.id) this.frameEl(f.id)?.classList.add('ly-cont')
  }
  exitEdit(rerender = true) {
    if (!this.editing) return
    const view = app.view
    if (this.home && view.dom.parentNode !== this.home) this.home.append(view.dom)
    const story = this.editing.story
    this.editing = null
    if (leafKey.getState(view.state)) view.dispatch(view.state.tr.setMeta(leafKey, null).setMeta('addToHistory', false))
    if (rerender) {
      this.render()
      // 3.1: אם הטקסט כבר לא נכנס – מודיעים מיד, לא רק בהדפסה
      const o = this.overflowList().find(x => this.frame(x.id)?.story === story)
      if (o) app.toast(`הטקסט לא נכנס למסגרת (עמוד ${o.page + 1}). אפשר להגדיל אותה או לקשר מסגרת להמשך.`, [{ label: 'מסגרת המשך', run: () => this.autoContinue(o.id) }, { label: 'קישור למסגרת קיימת', run: () => { this.select(o.id); this.startLink() } }])
    }
  }

  // ---------- פעולות ----------
  needLeaflet() { if (this.active) return true; app.toast('הפעולה זמינה בעלון. ליצירת עלון: קובץ › חדש › עלון.'); return false }
  center(w, h) {
    const L = this.L, p = this.currentPage()
    return { page: p, x: round((L.w - w) / 2), y: round((L.h - h) / 2) }
  }
  currentPage() {
    const s = this.frame(this.sel); if (s) return s.page
    const pages = [...this.canvas.querySelectorAll('.ly-page')], top = this.scroller.getBoundingClientRect().top
    let best = 0, bd = Infinity
    pages.forEach((p, i) => { const d = Math.abs(p.getBoundingClientRect().top - top); if (d < bd) { bd = d; best = i } })
    return best
  }
  topZ(page) { return Math.max(0, ...this.L.frames.filter(f => f.page === page).map(f => f.z || 0)) + 1 }

  addText() {
    if (!this.needLeaflet()) return
    const pos = this.center(80, 50), f = { id: newId('f'), type: 'text', ...pos, w: 80, h: 50, rot: 0, story: newId('st'), seq: 0, cols: 1, gap: 4, pad: 0, valign: 'top', z: this.topZ(pos.page) }
    this.commit(() => this.L.frames.push(f), tr => insertStory(tr, f.story, 'טקסט', true))
    this.sel = f.id; this.render(); this.enterEdit(f)
  }
  addShape(shape) {
    if (!this.needLeaflet()) return
    const w = shape === 'line' ? 80 : 50, h = shape === 'line' ? 0.1 : 35
    const pos = this.center(w, h), f = { id: newId('f'), type: 'shape', ...pos, w, h, rot: 0, shape, fill: shape === 'line' ? 'transparent' : '#f3ead8', stroke: '#8a6a2c', strokeW: shape === 'line' ? 1 : 0.6, wrap: false, wrapGap: 3, z: this.topZ(pos.page) }
    this.commit(() => this.L.frames.push(f)); this.select(f.id)
  }
  async addImage() {
    if (!this.needLeaflet()) return
    const pos = this.center(70, 50), f = { id: newId('f'), type: 'image', ...pos, w: 70, h: 50, rot: 0, fit: 'cover', wrap: true, wrapGap: 3, z: this.topZ(pos.page) }
    this.commit(() => this.L.frames.push(f)); this.select(f.id)
    this.pickImage(this.frame(f.id))
  }
  pickImage(f) {
    const inp = el('input', { type: 'file', accept: 'image/*', style: { display: 'none' } })
    inp.onchange = async () => {
      const file = inp.files[0]; inp.remove(); if (!file) return
      const src = await shrinkImage(file)
      const id = newId('img')
      this.commit(() => { const fr = this.frame(f.id); if (fr) { fr.img = id; delete fr.src } }, tr => { addAsset(tr, id, src); pruneAssets(tr, this.L) })
    }
    document.body.append(inp); inp.click()
  }
  setImageSrc(f, src) { const id = newId('img'); this.commit(() => { f.img = id; delete f.src }, tr => { addAsset(tr, id, src); pruneAssets(tr, this.L) }) }

  // 3.1: מסגרת שיש לה המשך בשרשרת – הטקסט נשאר וזורם למסגרות הנותרות. מסגרת אחרונה של טקסט – אזהרה לפני מחיקת הטקסט.
  // הכול בעסקה אחת: ביטול אחד מחזיר את המסגרת, את הטקסט ואת התמונה.
  async deleteFrame(id = this.sel, ask = true) {
    const f = this.frame(id); if (!f) return false
    const L = this.L
    const lastOfStory = f.type === 'text' && chainOf(app.meta, f.story).length === 1
    const r = lastOfStory ? storyRanges(app.view.state.doc).get(f.story) : null
    if (r && ask) {
      const words = storyWords(app.view.state.doc, r)
      if (words && !await confirmDlg('מחיקת מסגרת טקסט', `במסגרת הזו ${words === 1 ? 'מילה אחת' : words + ' מילים'} שאינן ממשיכות למסגרת אחרת. המחיקה תמחק גם את הטקסט (אפשר לבטל ב־Ctrl+Z).`, 'מחק עם הטקסט', true)) return false
    }
    if (!this.frame(id)) return false
    this.commit(() => { L.frames.splice(L.frames.indexOf(f), 1); renumber(app.meta, f.story) }, tr => { if (r) tr.delete(r.marker, r.to); pruneAssets(tr, L) })
    this.sel = null; this.render()
    return true
  }
  duplicate() {
    const f = this.frame(this.sel); if (!f) return
    const c = { ...JSON.parse(JSON.stringify(f)), id: newId('f'), x: round(f.x + 5), y: round(f.y + 5), z: this.topZ(f.page) }
    if (f.type === 'text') {
      const r = storyRanges(app.view.state.doc).get(f.story)
      c.story = newId('st'); c.seq = 0
      this.commit(() => this.L.frames.push(c), tr => { const content = r ? tr.doc.slice(r.from, r.to).content : null; tr.insert(tr.doc.content.size, schema.nodes.page_break.create({ id: newId(), story: c.story, name: 'טקסט' })); if (content && content.size) tr.insert(tr.doc.content.size, content); else tr.insert(tr.doc.content.size, schema.nodes.paragraph.create()) })
    } else this.commit(() => this.L.frames.push(c))
    this.select(c.id)
  }
  // שכבות: front / back / forward / backward
  layer(how) {
    const f = this.frame(this.sel); if (!f) return
    const same = this.L.frames.filter(x => x.page === f.page).sort((a, b) => (a.z || 0) - (b.z || 0))
    const i = same.indexOf(f)
    same.splice(i, 1)
    const j = how === 'front' ? same.length : how === 'back' ? 0 : how === 'forward' ? Math.min(same.length, i + 1) : Math.max(0, i - 1)
    same.splice(j, 0, f)
    this.commit(() => same.forEach((x, k) => { x.z = k + 1 }))
  }
  toggle(key) { const f = this.frame(this.sel); if (!f) return; this.commit(() => { f[key] = !f[key] }) }
  set(patch) { const f = this.frame(this.sel); if (!f) return; this.commit(() => Object.assign(f, patch)) }

  // קישור מסגרות: הטקסט ממשיך מהמסגרת הנבחרת למסגרת שתילחץ עכשיו
  startLink() {
    const f = this.frame(this.sel)
    if (!f || f.type !== 'text') { app.toast('בחרו קודם מסגרת טקסט, ואז לחצו על המסגרת שאליה ימשיך הטקסט'); return }
    this.linkFrom = f.id; this.pane.classList.add('ly-linking')
    app.toast('לחצו על מסגרת טקסט שאליה ימשיך הטקסט (Esc לביטול)')
  }
  finishLink(toId) {
    const a = this.frame(this.linkFrom), b = this.frame(toId)
    this.linkFrom = null; this.pane.classList.remove('ly-linking')
    if (!a || !b || b.type !== 'text' || a.id === b.id) { app.toast('אפשר לקשר רק למסגרת טקסט אחרת'); return }
    if (a.story === b.story) { app.toast('המסגרות כבר מקושרות'); return }
    const doc = app.view.state.doc, ranges = storyRanges(doc), rb = ranges.get(b.story), ra = ranges.get(a.story)
    const oldStory = b.story, others = chainOf(app.meta, oldStory).filter(x => x.id !== b.id)
    this.commit(() => {
      const chain = chainOf(app.meta, a.story), at = chain.indexOf(a)
      chain.splice(at + 1, 0, b)
      b.story = a.story
      chain.forEach((x, k) => { x.seq = k })
    }, tr => {
      // הטקסט שהיה במסגרת השנייה מצטרף לסוף הסיפור (אם אין לו עוד מסגרות)
      if (!rb || !ra || others.length) return
      const content = doc.slice(rb.from, rb.to).content
      const hasText = rb.to > rb.from && doc.textBetween(rb.from, rb.to, ' ').trim()
      tr.delete(rb.marker, rb.to)
      if (hasText) { const end = storyRanges(tr.doc).get(a.story).to; tr.insert(end, content) }
    })
    this.select(b.id)
    app.toast('הטקסט ממשיך עכשיו למסגרת שנבחרה')
  }
  unlink() {
    const f = this.frame(this.sel); if (!f || f.type !== 'text') return
    const chain = chainOf(app.meta, f.story)
    if (chain.length < 2) { app.toast('המסגרת אינה מקושרת'); return }
    const sid = newId('st')
    this.commit(() => { const old = f.story; f.story = sid; f.seq = 0; renumber(app.meta, old) }, tr => insertStory(tr, sid, 'טקסט', true))
  }

  addPage() {
    if (!this.needLeaflet()) return
    const i = this.currentPage()
    this.commit(() => {
      this.L.pages.splice(i + 1, 0, { id: newId('pg'), bg: '#ffffff' })
      for (const f of this.L.frames) if (f.page > i) f.page++
    })
    setTimeout(() => this.canvas.querySelectorAll('.ly-page')[i + 1]?.scrollIntoView({ block: 'start' }), 50)
  }
  async deletePage(ask = true) {
    if (!this.needLeaflet()) return false
    if (this.L.pages.length < 2) { app.toast('בעלון חייב להישאר עמוד אחד'); return false }
    const i = this.currentPage(), doomed = this.L.frames.filter(f => f.page === i)
    const doc = app.view.state.doc, ranges = storyRanges(doc)
    const killStories = [...new Set(doomed.filter(f => f.type === 'text').map(f => f.story))].filter(s => chainOf(app.meta, s).every(f => f.page === i))
    if (ask && doomed.length) {
      const words = killStories.reduce((n, s) => n + (ranges.get(s) ? storyWords(doc, ranges.get(s)) : 0), 0)
      const kept = new Set(doomed.filter(f => f.type === 'text' && !killStories.includes(f.story)).map(f => f.story)).size
      const msg = `בעמוד ${i + 1} יש ${doomed.length === 1 ? 'מסגרת אחת' : doomed.length + ' מסגרות'}.` +
        (words ? ` יימחקו גם ${words} מילים של טקסט שאינו ממשיך לעמוד אחר.` : '') +
        (kept ? ' טקסט שממשיך למסגרות בעמודים אחרים יישאר ויזרום אליהן.' : '') + ' אפשר לבטל ב־Ctrl+Z.'
      if (!await confirmDlg('מחיקת עמוד', msg, 'מחק את העמוד', true)) return false
    }
    this.commit(() => {
      this.L.pages.splice(i, 1)
      this.L.frames = this.L.frames.filter(f => f.page !== i)
      for (const f of this.L.frames) if (f.page > i) f.page--
      for (const s of new Set(doomed.map(f => f.story).filter(Boolean))) renumber(app.meta, s)
    }, tr => { for (const s of killStories.map(s => ranges.get(s)).filter(Boolean).sort((a, b) => b.marker - a.marker)) tr.delete(s.marker, s.to); pruneAssets(tr, this.L) })
    this.sel = null
    return true
  }
  pageBg(color) { if (!this.needLeaflet()) return; const p = this.L.pages[this.currentPage()]; this.commit(() => { p.bg = color }) }
  pageBorder(kind) { if (!this.needLeaflet()) return; const p = this.L.pages[this.currentPage()]; this.commit(() => { if (kind) p.border = kind; else delete p.border }) }
  pageSize(key) {
    if (!this.needLeaflet()) return
    const [w, h] = PAGE_SIZES[key] || PAGE_SIZES.A4, L = this.L, sx = w / L.w, sy = h / L.h
    this.commit(() => { Object.assign(L, { size: key, w, h }); for (const f of L.frames) Object.assign(f, { x: round(f.x * sx), y: round(f.y * sy), w: round(f.w * sx), h: round(f.h * sy) }) })
  }
  setZoom(z) { this.zoom = Math.max(0.3, Math.min(3, z)); this.render() }
  fitWidth() { const w = this.scroller.clientWidth - 60; this.setZoom(Math.round(w / px(this.L.w) * 100) / 100) }

  // ---------- סרגל המאפיינים ----------
  drawBar() {
    const bar = this.bar
    bar.replaceChildren()
    if (!this.active) return
    const f = this.frame(this.sel)
    const lbl = t => el('span', { class: 'ly-lbl' }, t)
    const num = (v, on, step = 1, min = -999) => { const i = el('input', { type: 'number', step, min, value: String(round(v)), class: 'ly-num' }); i.onchange = () => on(+i.value); return i }
    const color = (v, on, title) => { const i = el('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(v || '') ? v : '#ffffff', title }); i.onchange = () => on(i.value); return i }
    const btn = (t, run, title, on) => el('button', { class: 'btn sm' + (on ? ' on' : ''), title: title || t, onclick: run }, t)
    const sel = (opts, v, on, title) => { const s = el('select', { title }); for (const [k, n] of opts) s.append(el('option', { value: k, selected: k === v ? true : null }, n)); s.onchange = () => on(s.value); return s }
    if (this.editing) {
      bar.append(el('span', { class: 'ly-state' }, '✎ עריכת טקסט במסגרת – כל כלי העיצוב בסרגל פועלים כרגיל'), btn('סיום עריכה (Esc)', () => this.exitEdit()))
      return
    }
    if (!f) {
      const p = this.L.pages[this.currentPage()] || {}
      bar.append(el('span', { class: 'ly-state' }, `עמוד ${this.currentPage() + 1} מתוך ${this.L.pages.length} · ${this.L.size || ''}`),
        lbl('רקע'), color(p.bg, v => this.pageBg(v), 'צבע רקע לעמוד'),
        sel([['', 'בלי מסגרת עמוד'], ['line', 'מסגרת דקה'], ['double', 'מסגרת כפולה'], ['orn', 'מסגרת מעוטרת']], p.border || '', v => this.pageBorder(v), 'מסגרת לעמוד'),
        btn('+ עמוד', () => this.addPage()), btn('מחיקת עמוד', () => this.deletePage()),
        el('span', { class: 'ly-hint' }, 'לחיצה על מסגרת בוחרת אותה · לחיצה כפולה על טקסט לעריכה'))
      return
    }
    const name = { text: 'מסגרת טקסט', image: 'תמונה', shape: 'צורה' }[f.type]
    bar.append(el('span', { class: 'ly-state' }, name),
      lbl('ימין'), num(this.L.w - f.x - f.w, v => this.set({ x: round(this.L.w - v - f.w) }), 1), lbl('למעלה'), num(f.y, v => this.set({ y: v })),
      lbl('רוחב'), num(f.w, v => this.set({ w: Math.max(2, v) }), 1, 1), lbl('גובה'), num(f.h, v => this.set({ h: Math.max(0.1, v) }), 1, 0.1),
      lbl('סיבוב'), num(f.rot || 0, v => this.set({ rot: v })))
    if (f.type === 'text') {
      bar.append(lbl('טורים'), num(f.cols || 1, v => this.set({ cols: Math.max(1, Math.min(4, Math.round(v))) }), 1, 1),
        lbl('שוליים'), num(f.pad || 0, v => this.set({ pad: Math.max(0, v) }), 0.5, 0),
        sel([['top', 'למעלה'], ['middle', 'באמצע'], ['bottom', 'למטה']], f.valign || 'top', v => this.set({ valign: v }), 'יישור אנכי'),
        lbl('רקע'), color(f.bg, v => this.set({ bg: v }), 'רקע המסגרת'), btn('∅', () => this.set({ bg: null, border: null }), 'בלי רקע ומסגרת'),
        btn('🔗 קישור', () => this.startLink(), 'הטקסט ימשיך מהמסגרת הזו למסגרת שתבחרו'), btn('ניתוק', () => this.unlink(), 'הוצאת המסגרת מהשרשרת'),
        btn('✎ עריכה', () => this.enterEdit(f)))
    } else {
      bar.append(btn((f.wrap ? '☑' : '☐') + ' עטיפת טקסט', () => this.toggle('wrap'), 'הטקסט במסגרות שמתחת יעקוף את האובייקט', f.wrap),
        sel([['auto', 'עטיפה: אוטומטי'], ['right', 'הטקסט משמאל'], ['left', 'הטקסט מימין'], ['full', 'מעל ומתחת']], f.wrapSide || 'auto', v => this.set({ wrapSide: v }), 'צד העטיפה'))
      if (f.type === 'shape') bar.append(lbl('מילוי'), color(f.fill, v => this.set({ fill: v }), 'צבע מילוי'), btn('∅', () => this.set({ fill: 'transparent' }), 'בלי מילוי'), lbl('קו'), color(f.stroke, v => this.set({ stroke: v }), 'צבע קו'), num(f.strokeW ?? 0.6, v => this.set({ strokeW: Math.max(0, v) }), 0.2, 0))
      if (f.type === 'image') bar.append(sel([['cover', 'ממלאת (חיתוך)'], ['contain', 'כולה בתוך המסגרת'], ['fill', 'נמתחת']], f.fit || 'cover', v => this.set({ fit: v }), 'התאמת התמונה'), btn('החלפת תמונה', () => this.pickImage(f)))
    }
    bar.append(btn('⬆', () => this.layer('front'), 'הבאה לחזית'), btn('⬇', () => this.layer('back'), 'שליחה לרקע'),
      btn(f.lock ? '🔒' : '🔓', () => this.toggle('lock'), f.lock ? 'שחרור נעילה' : 'נעילה במקום'), btn('⧉', () => this.duplicate(), 'שכפול'), btn('🗑', () => this.deleteFrame(), 'מחיקה'))
  }

  // ---------- הדפסה ----------
  markGroup() {
    for (const id of [...this.group]) if (!this.frame(id)) this.group.delete(id)
    for (const n of this.canvas.querySelectorAll('.ly-frame')) n.classList.toggle('ly-gsel', this.group.size > 1 && this.group.has(n.dataset.id))
  }
  groupFrames() { const ids = this.group.size > 1 ? [...this.group] : [this.sel]; return ids.map(id => this.frame(id)).filter(Boolean) }

  // 3.3: יישור – מסגרת אחת: לעמוד (או לשוליים); כמה מסגרות: זו לזו. how: right/center/left/top/middle/bottom
  align(how, toMargins = false) {
    const fs = this.groupFrames().filter(f => !f.lock); if (!fs.length) return
    const L = this.L, m = toMargins ? 12 : 0
    let box
    if (fs.length === 1) box = { x1: m, y1: m, x2: L.w - m, y2: L.h - m }
    else box = { x1: Math.min(...fs.map(f => f.x)), y1: Math.min(...fs.map(f => f.y)), x2: Math.max(...fs.map(f => f.x + f.w)), y2: Math.max(...fs.map(f => f.y + f.h)) }
    this.commit(() => {
      for (const f of fs) {
        if (how === 'left') f.x = round(box.x1)
        else if (how === 'right') f.x = round(box.x2 - f.w)
        else if (how === 'center') f.x = round((box.x1 + box.x2 - f.w) / 2)
        else if (how === 'top') f.y = round(box.y1)
        else if (how === 'bottom') f.y = round(box.y2 - f.h)
        else if (how === 'middle') f.y = round((box.y1 + box.y2 - f.h) / 2)
      }
    })
  }
  // פיזור שווה (לפחות 3 מסגרות): axis = 'x' / 'y'
  distribute(axis) {
    const fs = this.groupFrames().filter(f => !f.lock)
    if (fs.length < 3) { app.toast('לפיזור בחרו לפחות 3 מסגרות (Shift+לחיצה על כל אחת)'); return }
    const pos = axis === 'x' ? 'x' : 'y', size = axis === 'x' ? 'w' : 'h'
    const sorted = [...fs].sort((a, b) => a[pos] - b[pos])
    const start = sorted[0][pos], end = Math.max(...sorted.map(f => f[pos] + f[size]))
    const total = sorted.reduce((n, f) => n + f[size], 0), gap = (end - start - total) / (sorted.length - 1)
    this.commit(() => { let at = start; for (const f of sorted) { f[pos] = round(at); at += f[size] + gap } })
  }
  // אותו רוחב/גובה כמו המסגרת הראשית
  matchSize(dim) {
    const base = this.frame(this.sel), fs = this.groupFrames().filter(f => f !== base && !f.lock)
    if (!base || !fs.length) { app.toast('בחרו כמה מסגרות (Shift+לחיצה). הגודל יילקח מהמסגרת שנבחרה ראשונה.'); return }
    this.commit(() => { for (const f of fs) f[dim] = base[dim] })
  }

  // 3.3: מסגרת המשך אוטומטית – הטקסט שלא נכנס ממשיך במסגרת חדשה בעמוד הבא (עמוד חדש אם צריך)
  autoContinue(id = this.sel) {
    const f = this.frame(id); if (!f || f.type !== 'text') { app.toast('בחרו מסגרת טקסט שהטקסט שלה לא נכנס'); return null }
    const chain = chainOf(app.meta, f.story), last = chain.at(-1), L = this.L
    const target = last.page + 1, nf = { ...JSON.parse(JSON.stringify(last)), id: newId('f'), page: target, seq: last.seq + 1 }
    delete nf.lock
    this.commit(() => {
      if (!L.pages[target]) L.pages.splice(target, 0, { id: newId('pg'), bg: L.pages[last.page]?.bg || '#ffffff', ...(L.pages[last.page]?.border ? { border: L.pages[last.page].border } : {}) })
      nf.z = Math.max(0, ...L.frames.filter(x => x.page === target).map(x => x.z || 0)) + 1
      L.frames.push(nf); renumber(app.meta, f.story)
    })
    this.sel = nf.id; this.render()
    setTimeout(() => this.goToFrame(nf.id), 30)
    app.toast(`הטקסט ממשיך במסגרת חדשה בעמוד ${target + 1}. אפשר להזיז ולשנות את גודלה.`)
    return nf.id
  }

  // 3.1: בדיקת גלישה לפני הדפסה/PDF – טקסט שלא נכנס למסגרות לא יודפס
  overflowList() {
    const ranges = storyRanges(app.view.state.doc), out = []
    for (const n of this.canvas.querySelectorAll('.ly-frame.ly-overflow, .ly-frame.ly-missing')) {
      const f = this.frame(n.dataset.id); if (!f) continue
      out.push({ id: f.id, page: f.page, name: ranges.get(f.story)?.name || 'טקסט', missing: n.classList.contains('ly-missing') })
    }
    return out.sort((a, b) => a.page - b.page)
  }
  goToFrame(id) {
    const n = this.frameEl(id); if (!n) return
    n.scrollIntoView({ block: 'center', inline: 'center' })
    this.select(id)
    n.classList.add('ly-flash'); setTimeout(() => n.classList.remove('ly-flash'), 1600)
  }
  print(force = false) {
    if (this.editing) this.exitEdit()
    this.render()
    const over = force ? [] : this.overflowList()
    if (over.length) {
      const list = el('ul', { class: 'ly-over-list' }, ...over.map(o => el('li', {}, `עמוד ${o.page + 1}: ${o.name} – ${o.missing ? 'הטקסט של המסגרת חסר' : 'הטקסט לא נכנס למסגרת, וסופו לא יודפס'}`)))
      dialog({
        title: 'יש טקסט שלא ייכנס להדפסה',
        size: 'small',
        body: el('div', { style: { lineHeight: 1.6 } }, el('p', {}, 'לפני ההדפסה כדאי לתקן: להגדיל את המסגרת, להקטין את הגופן, או לקשר מסגרת נוספת שתקבל את המשך הטקסט.'), list),
        buttons: [
          { label: 'מעבר למסגרת', cls: 'pri', click: () => { setTimeout(() => this.goToFrame(over[0].id), 30) } },
          ...(over.some(o => !o.missing) ? [{ label: 'מסגרת המשך', click: () => { setTimeout(() => this.autoContinue(over.find(o => !o.missing).id), 30) } }] : []),
          { label: 'הדפס בכל זאת', click: () => { setTimeout(() => this.print(true), 30) } },
          { label: 'ביטול' },
        ],
      })
      return false
    }
    let root = document.getElementById('print-root')
    if (!root) { root = el('div', { id: 'print-root' }); document.body.append(root) }
    root.innerHTML = ''
    root.append(el('style', {}, `@page{size:${this.L.w}mm ${this.L.h}mm;margin:0}`), this.styleEl.cloneNode(true))
    for (const p of this.canvas.querySelectorAll('.ly-page')) {
      const c = p.cloneNode(true)
      c.querySelectorAll('.ly-pnum,.ly-chain,.ly-ph').forEach(x => x.remove())
      c.querySelectorAll('.ly-sel,.ly-overflow').forEach(x => x.classList.remove('ly-sel', 'ly-overflow'))
      c.style.height = (this.L.h - 1.5) + 'mm'; c.style.width = this.L.w + 'mm'; c.classList.add('ly-print')
      root.append(c)
    }
    setTimeout(() => window.print(), 100)
    return true
  }
}

// ---------- עזרים ----------
const round = v => Math.round(v * 10) / 10
const type0 = f => f.type === 'shape' && f.shape === 'line'

function renumber(meta, story) { if (story) chainOf(meta, story).forEach((x, k) => { x.seq = k }) }

function insertStory(tr, id, name) {
  tr.insert(tr.doc.content.size, [schema.nodes.page_break.create({ id: newId(), story: id, name }), schema.nodes.paragraph.create({ id: newId() })])
}

// מספר המילים בסיפור (לאזהרת מחיקה)
function storyWords(doc, r) { const t = doc.textBetween(r.from, r.to, ' ', ' ').trim(); return t ? t.split(/\s+/).length : 0 }

// 3.1: תמונה שאף מסגרת כבר לא משתמשת בה יוצאת מהקובץ (בתוך אותה עסקה – הביטול מחזיר אותה)
function pruneAssets(tr, L) {
  const r = storyRanges(tr.doc).get(ASSETS); if (!r) return
  const used = new Set(L.frames.map(f => f.img).filter(Boolean)), del = []
  tr.doc.nodesBetween(r.from, r.to, (n, pos) => { if (n.type.name === 'image') { if (!used.has(n.attrs.id)) del.push([pos, pos + n.nodeSize]); return false } })
  for (const [a, b] of del.reverse()) tr.delete(a, b)
}

function addAsset(tr, id, src) {
  let r = storyRanges(tr.doc).get(ASSETS)
  if (!r) { tr.insert(tr.doc.content.size, schema.nodes.page_break.create({ id: newId(), story: ASSETS, name: 'תמונות העלון' })); r = storyRanges(tr.doc).get(ASSETS) }
  tr.insert(r.to, schema.nodes.image.create({ id, src }))
}

function shapeSVG(f) {
  const w = px(f.w), h = Math.max(1, px(f.h)), sw = (f.strokeW ?? 0.6) * 96 / 72, ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('width', '100%'); svg.setAttribute('height', '100%'); svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.setAttribute('preserveAspectRatio', 'none')
  let s
  if (f.shape === 'ellipse') { s = document.createElementNS(ns, 'ellipse'); Object.entries({ cx: w / 2, cy: h / 2, rx: Math.max(0, w / 2 - sw / 2), ry: Math.max(0, h / 2 - sw / 2) }).forEach(([k, v]) => s.setAttribute(k, v)) }
  else if (f.shape === 'line') { s = document.createElementNS(ns, 'line'); Object.entries({ x1: 0, y1: h / 2, x2: w, y2: h / 2 }).forEach(([k, v]) => s.setAttribute(k, v)); svg.style.overflow = 'visible' }
  else { s = document.createElementNS(ns, 'rect'); Object.entries({ x: sw / 2, y: sw / 2, width: Math.max(0, w - sw), height: Math.max(0, h - sw), rx: f.shape === 'roundrect' ? Math.min(w, h) * 0.08 : 0 }).forEach(([k, v]) => s.setAttribute(k, v)) }
  s.setAttribute('fill', f.shape === 'line' ? 'none' : (f.fill || 'transparent'))
  s.setAttribute('stroke', f.stroke || 'transparent'); s.setAttribute('stroke-width', String(sw))
  svg.append(s)
  return svg
}

// תמונה גדולה מוקטנת ל־2000 פיקסלים לכל היותר (כדי שהקובץ לא יתנפח)
async function shrinkImage(file) {
  const url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(file) })
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url })
    const k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight))
    if (k >= 1 && file.size < 1.5e6) return url
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k)
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
    return /png|gif|webp/.test(file.type) ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.88)
  } catch (e) { return url }
}
