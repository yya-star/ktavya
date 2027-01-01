// חלק מהמחלקה LeafletView – השיטות מצטרפות אליה ב־leafview.js (composeParts).
// הצגה, שינוי נתונים וציור המסגרות. השיטות הועברו כמות שהן מ־leafview.js.
import { docState } from '../../../ctx/doc.js'
import { services } from '../../../ctx/services.js'
import { events } from '../../../ctx/events.js'
import { el, MM } from '../../../util.js'
import { docCSS } from '../../../doc/docstyles.js'
import { MetadataStep } from '../../../editor/metastep.js'
import { storyRanges, storyDoc, chainOf } from '../../../leaflet/model.js'
import { storyRecords, pourStory, addExclusions } from '../../../leaflet/flow.js'
import { closeHistory, px, ASSETS, round, type0, shapeSVG } from './shared.js'

export class LVView {
  // ---------- הצגה ----------
  sync() {
    const on = this.active
    this.pane.classList.toggle('hidden', !on)
    if (!on) {
      this.canvas.replaceChildren()
      this.setTarget(null)
      return
    }
    this.render()
  }
  // לא מציירים מחדש באמצע גרירה/שינוי גודל – אחרת הידיות נשארות על אלמנט שכבר הוחלף
  schedule(ms) {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => (this.busy ? this.schedule(120) : this.render()), ms)
  }

  async ensureMoveable() {
    if (this.moveable) return this.moveable
    if (!this.mvLoading)
      this.mvLoading = import('moveable').then(m => {
        const Moveable = m.default?.default || m.default
        // בתוך המעטפת ולא בחלון הגלילה: בממשק מימין לשמאל פס הגלילה עומד משמאל, והידיות היו זזות ימינה כרוחבו
        this.moveable = new Moveable(this.sizer, {
          target: null,
          draggable: true,
          resizable: true,
          rotatable: true,
          snappable: true,
          origin: false,
          keepRatio: false,
          throttleDrag: 0,
          throttleResize: 0,
          throttleRotate: 0,
          snapThreshold: 6,
          isDisplaySnapDigit: true,
          snapDirections: { top: true, left: true, bottom: true, right: true, center: true, middle: true },
          elementSnapDirections: { top: true, left: true, bottom: true, right: true, center: true, middle: true },
          renderDirections: ['nw', 'n', 'ne', 'w', 'e', 'sw', 's', 'se'],
          rotationPosition: 'top'
        })
        this.wireMoveable(this.moveable)
        return this.moveable
      })
    return this.mvLoading
  }

  frame(id) {
    return this.L?.frames.find(f => f.id === id)
  }
  frameEl(id) {
    return this.canvas.querySelector(`.ly-frame[data-id="${id}"]`)
  }
  transform(f, x = px(f.x), y = px(f.y), r = f.rot || 0) {
    return `translate(${x}px,${y}px) rotate(${r}deg)`
  }

  wireMoveable(mv) {
    let cur = null
    const fOf = e => this.frame(e.target.dataset.id)
    for (const k of ['dragEnd', 'resizeEnd', 'rotateEnd'])
      mv.on(k, () => {
        this.busy = false
      })
    mv.on('dragStart', e => {
      const f = fOf(e)
      if (!f || f.lock) return false
      cur = { f, x: px(f.x), y: px(f.y) }
      this.busy = true
      e.set([cur.x, cur.y])
    })
      .on('drag', e => {
        if (!cur) return
        ;[cur.x, cur.y] = e.beforeTranslate
        e.target.style.transform = this.transform(cur.f, cur.x, cur.y)
      })
      .on('dragEnd', e => {
        if (cur && e.lastEvent)
          this.commit(() => {
            cur.f.x = round(cur.x / MM)
            cur.f.y = round(cur.y / MM)
          })
        cur = null
        if (this.editing) this.endGrab()
      })
      .on('resizeStart', e => {
        const f = fOf(e)
        if (!f || f.lock) return false
        cur = { f, x: px(f.x), y: px(f.y), w: px(f.w), h: px(f.h) }
        this.busy = true
        e.setOrigin(['%', '%'])
        e.dragStart && e.dragStart.set([cur.x, cur.y])
      })
      .on('resize', e => {
        if (!cur) return
        cur.w = e.width
        cur.h = e.height
        ;[cur.x, cur.y] = e.drag.beforeTranslate
        Object.assign(e.target.style, {
          width: cur.w + 'px',
          height: cur.h + 'px',
          transform: this.transform(cur.f, cur.x, cur.y)
        })
      })
      .on('resizeEnd', e => {
        if (cur && e.lastEvent)
          this.commit(() =>
            Object.assign(cur.f, {
              x: round(cur.x / MM),
              y: round(cur.y / MM),
              w: Math.max(2, round(cur.w / MM)),
              h: Math.max(type0(cur.f) ? 0.1 : 2, round(cur.h / MM))
            })
          )
        cur = null
      })
      .on('rotateStart', e => {
        const f = fOf(e)
        if (!f || f.lock) return false
        cur = { f, r: f.rot || 0 }
        this.busy = true
        e.set(cur.r)
      })
      .on('rotate', e => {
        if (!cur) return
        cur.r = e.beforeRotate
        e.target.style.transform = this.transform(cur.f, undefined, undefined, cur.r)
      })
      .on('rotateEnd', e => {
        if (cur && e.lastEvent)
          this.commit(() => {
            cur.f.rot = Math.round((((cur.r % 360) + 360) % 360) * 10) / 10
          })
        cur = null
      })
  }

  async setTarget(node) {
    if (!node && !this.moveable) return
    const mv = await this.ensureMoveable()
    mv.target = node || null
    if (node) {
      const page = node.closest('.ly-page')
      mv.elementGuidelines = [page, ...page.querySelectorAll('.ly-frame')].filter(x => x !== node)
    }
    // Moveable מחליף מסגרת רק כעבור רגע. מדידה או גרירה לפני כן רושמות אצלו את המסגרת הקודמת, והיא חוזרת באמצע הגרירה
    mv.forceUpdate()
    if (node) mv.updateRect()
  }

  // שולי אחיזה וידית הזזה למסגרת שנבחרה או שכותבים בה. בתוך הטקסט העכבר שייך לכתיבה
  placeGrip() {
    for (const n of this.canvas.querySelectorAll('.ly-ring,.ly-grip')) n.remove()
    const f = this.frame(this.editing?.id || this.sel),
      node = f && !f.lock && this.frameEl(f.id)
    this.sizer.classList.toggle('ly-can-move', !!node)
    if (!node) return
    // בראש העמוד אין מקום לידית מעל המסגרת; במסגרת צרה היא עומדת בצד, שלא תכסה את ידית הסיבוב
    const low = px(f.y) * this.zoom < 14,
      narrow = px(f.w) * this.zoom < 70
    const grip = el('div', {
      class: 'ly-grip' + (low ? ' ly-grip-low' : '') + (narrow ? ' ly-grip-side' : ''),
      title: 'גרירה מזיזה את המסגרת'
    })
    grip.innerHTML =
      '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1v14M1 8h14M6 3l2-2 2 2M6 13l2 2 2-2M3 6L1 8l2 2M13 6l2 2-2 2"/></svg>'
    node.append(el('div', { class: 'ly-ring' }), grip)
  }

  // ---------- שינוי ונתונים ----------
  // שינוי במבנה העלון (meta) וגם, אם צריך, במסמך – בעסקה אחת (ביטול אחד מחזיר הכול)
  commit(change, docChange) {
    const view = docState.view,
      tab = docState.tab
    const old = tab.metaSnapshot || JSON.stringify(tab.meta)
    change()
    const tr = view.state.tr
    if (docChange) docChange(tr)
    const next = JSON.stringify(tab.meta)
    if (next !== old) tr.step(new MetadataStep(old, next))
    // כל פעולה בעלון היא צעד ביטול נפרד (לא מתמזגת עם פעולה קודמת שנעשתה מהר)
    if (tr.docChanged || next !== old) view.dispatch(closeHistory(tr))
  }

  // ---------- ציור ----------
  render() {
    clearTimeout(this.timer)
    const L = this.L
    if (!L) return
    const meta = docState.meta,
      doc = docState.view.state.doc
    this.styleEl.textContent = docCSS(meta, '.ly-text')
    const scrollTop = this.scroller.scrollTop
    // הציור מוציא את העורך מהעמוד ומחזיר אותו, ובדרך הסמן היה הולך לאיבוד
    const writing = this.editing && docState.view.hasFocus()
    this.canvas.replaceChildren()
    // הטקסט נמדד לפי מיקומו על המסך, ולכן בזמן השפיכה העלון עומד בגודל מלא ובלי סיבוב. אחרת הזום או הזווית
    // קובעים כמה שורות ייכנסו למסגרת, גם בהדפסה
    this.canvas.style.transform = ''
    this.canvas.style.width = px(L.w) + 'px'
    this.canvas.style.setProperty('--ly-unit', 1 / this.zoom + 'px')
    this.sizer.style.width = px(L.w) * this.zoom + 'px'
    const assets = this.assets(doc)
    L.pages.forEach((p, i) => {
      const page = el('div', {
        class: 'ly-page' + (p.border ? ' ly-pb-' + p.border : ''),
        'data-page': String(i),
        style: { width: px(L.w) + 'px', height: px(L.h) + 'px', background: p.bg || '#fff' }
      })
      page.append(el('div', { class: 'ly-pnum' }, 'עמוד ' + (i + 1)))
      this.canvas.append(page)
    })
    const pages = [...this.canvas.querySelectorAll('.ly-page')]
    for (const f of [...L.frames].sort((a, b) => (a.z || 0) - (b.z || 0))) {
      const page = pages[f.page]
      if (!page) continue
      page.append(this.drawFrame(f, assets))
    }
    const turned = L.frames.filter(f => f.type === 'text' && f.rot && this.frameEl(f.id))
    for (const f of turned) this.frameEl(f.id).style.transform = this.transform(f, undefined, undefined, 0)
    // טקסט: כל סיפור לשרשרת שלו
    const ranges = storyRanges(doc)
    const stories = new Set(L.frames.filter(f => f.type === 'text').map(f => f.story))
    for (const sid of stories) {
      if (this.editing?.story === sid) continue
      const r = ranges.get(sid)
      const chain = chainOf(meta, sid)
      const hosts = []
      for (const f of chain) hosts.push(...this.hostsOf(f))
      if (!r) {
        for (const f of chain) this.frameEl(f.id)?.classList.add('ly-missing')
        continue
      }
      try {
        const over = pourStory(storyRecords(storyDoc(doc, r), meta), hosts)
        const last = chain.at(-1)
        if (over && last) this.frameEl(last.id)?.classList.add('ly-overflow')
        for (const f of chain) this.valign(f)
      } catch (e) {
        services.logError?.(e, 'leaflet pour')
      }
    }
    for (const f of turned) this.frameEl(f.id).style.transform = this.transform(f)
    this.canvas.style.transform = this.zoom !== 1 ? `scale(${this.zoom})` : ''
    if (this.editing) this.mountEditor()
    if (writing && this.editing) docState.view.focus()
    this.sizer.style.height = this.canvas.offsetHeight * this.zoom + 'px'
    this.scroller.scrollTop = scrollTop
    const s = this.sel && this.frameEl(this.sel)
    if (!s) this.sel = null
    this.setTarget(this.editing ? null : s || null)
    for (const n of this.canvas.querySelectorAll('.ly-frame')) n.classList.toggle('ly-sel', n.dataset.id === this.sel)
    this.placeGrip()
    this.markGroup()
    this.drawBar()
    events.emit('leaflet')
  }

  drawFrame(f, assets) {
    const node = el('div', {
      class: 'ly-frame ly-' + f.type + (f.lock ? ' ly-locked' : ''),
      'data-id': f.id,
      'data-type': f.type
    })
    Object.assign(node.style, {
      width: px(f.w) + 'px',
      height: px(f.h) + 'px',
      transform: this.transform(f),
      zIndex: String(f.z || 0)
    })
    if (f.type === 'text') {
      if (f.bg) node.style.background = f.bg
      if (f.border) node.style.border = `${f.borderW || 0.5}pt solid ${f.border}`
      if (f.color) node.style.color = f.color
      const cols = Math.max(1, Math.min(4, f.cols || 1))
      const box = el('div', { class: 'ly-cols', style: { padding: px(f.pad || 0) + 'px', gap: px(f.gap ?? 4) + 'px' } })
      for (let c = 0; c < cols; c++)
        box.append(el('div', { class: 'ly-host ly-text ky-doc pv', style: f.color ? { color: f.color } : {} }))
      node.append(box)
      if (chainOf(docState.meta, f.story).length > 1)
        node.append(
          el(
            'span',
            { class: 'ly-chain', title: 'מסגרת מקושרת: הטקסט ממשיך במסגרת הבאה' },
            String(chainOf(docState.meta, f.story).findIndex(x => x.id === f.id) + 1)
          )
        )
    } else if (f.type === 'image') {
      const src = f.img ? assets.get(f.img) : f.src
      if (src) node.append(el('img', { src, draggable: 'false', style: { objectFit: f.fit || 'cover' } }))
      else node.append(el('div', { class: 'ly-ph' }, '🖼 לחיצה כפולה להוספת תמונה'))
    } else if (f.type === 'shape') node.append(shapeSVG(f))
    return node
  }

  // מאגרי הטקסט של מסגרת (טור = מאגר), כולל אזורי עטיפה מאובייקטים שחופפים
  hostsOf(f) {
    const node = this.frameEl(f.id)
    if (!node) return []
    const cols = [...node.querySelectorAll('.ly-host')]
    const n = cols.length,
      pad = f.pad || 0,
      gap = f.gap ?? 4
    const colW = (f.w - 2 * pad - gap * (n - 1)) / n,
      innerH = f.h - 2 * pad
    // עטיפה רק סביב אובייקטים שמעל מסגרת הטקסט (רקע שמאחורי הטקסט לא דוחף אותו)
    const wraps = this.L.frames.filter(o => o.id !== f.id && o.page === f.page && o.wrap && (o.z || 0) > (f.z || 0))
    return cols.map((host, i) => {
      // הטורים מימין לשמאל
      const right = f.x + f.w - pad - i * (colW + gap),
        left = right - colW,
        top = f.y + pad
      const ex = []
      if (!f.rot)
        for (const o of wraps) {
          const g = o.wrapGap ?? 3
          const ol = o.x - g,
            or = o.x + o.w + g,
            ot = o.y - g,
            ob = o.y + o.h + g
          if (or <= left || ol >= right || ob <= top || ot >= top + innerH) continue
          let side = o.wrapSide && o.wrapSide !== 'auto' ? o.wrapSide : null
          const covers = (Math.min(or, right) - Math.max(ol, left)) / colW
          if (!side) side = covers > 0.66 ? 'full' : (ol + or) / 2 > (left + right) / 2 ? 'right' : 'left'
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
      const kids = [...host.children]
      if (!kids.length) continue
      const used = kids.at(-1).getBoundingClientRect().bottom - host.getBoundingClientRect().top
      const room = host.clientHeight - used
      if (room > 0) host.style.paddingTop = (f.valign === 'middle' ? room / 2 : room) + 'px'
    }
  }

  assets(doc) {
    const m = new Map(),
      r = storyRanges(doc).get(ASSETS)
    if (r)
      doc.nodesBetween(r.from, r.to, n => {
        if (n.type.name === 'image') m.set(n.attrs.id, n.attrs.src)
        return n.type.name !== 'image'
      })
    return m
  }
}
