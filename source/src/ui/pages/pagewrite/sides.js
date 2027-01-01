// שיטות של PageWrite (דפי הכתיבה), לפי נושא. המחלקה עצמה ב־pagewrite.js מצרפת את כל החלקים (composeParts).
// כותרות צד בשוליים: בנייה, מיקום מול שורת הציון, ושוליים מראה בפריסת הדפסה
import { docState } from '../../../ctx/doc.js'
import { noteSide, sideConf, sideIsLeft, styleSide } from '../../../doc/notelook.js'
import { printLayoutOn } from '../printlayout.js'
import { mirrorShift, spineRight } from './mirror.js'
import { lowerBound } from './shared.js'

/** העמוד שבו נמצא מקום בחיבור @param {any[]} pages */
const pageFinder = pages => {
  const ends = pages.map(pg => ({ pos: pg.brk?.pos ?? Infinity }))
  return pos => Math.max(0, Math.min(pages.length - 1, lowerBound(ends, pos + 1)))
}

export class PWSides {
  /** הגובה של כל ציון בתוך העמוד שלו. עמוד שלא השתנה נשאר עם מה שנמדד, גם כשהוא מחוץ לסידור (near.js) */
  measureSides(sides, from = 0, to = Infinity) {
    const at = pageFinder(this.pages),
      ratio = this.ratio(),
      tops = new Map(),
      known = (this.sideAt ||= new Map())
    for (const n of sides) {
      const k = at(n.pos)
      if (k < from || k > to) continue
      if (!tops.has(k)) tops.set(k, this.realTop(k))
      let y = 0
      try {
        y = (docState.view.coordsAtPos(n.pos).top - tops.get(k)) / ratio
      } catch (e) {}
      known.set(n.id, { uid: this.pages[k]?.uid, y })
    }
  }

  // כותרות צד בשוליים החיצוניים, מול השורה של הציון
  renderSides(sides, g) {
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
    const ratio = this.ratio(),
      pr = this.paper.getBoundingClientRect()
    const at = pageFinder(this.pages)
    if (!this.near.on || sides.some(n => this.sideAt.get(n.id)?.uid !== this.pages[at(n.pos)]?.uid)) {
      this.near.release()
      this.measureSides(sides)
    }
    const ys = sides.map(n => (this.pageTop(at(n.pos)) - pr.top) / ratio + this.sideAt.get(n.id).y)
    // שוליים מראה בפריסת הדפסה – כותרת הצד בצד שלה לפי זוגיות העמוד שבו היא נמצאת (חיצוני מתחלף), ובגיליון המוזז
    const mir = printLayoutOn() && !!docState.meta.layout.page.mirror && this.pages?.length
    if (mir) {
      const P = docState.meta.layout.page,
        MMp = 96 / 25.4,
        W = g.W,
        inn = (P.inner + (P.gutter || 0)) * MMp,
        out = P.outer * MMp
      const tops = this.pages.map((pg, k) => {
        const t = this.pageTop(k)
        return t == null ? -Infinity : (t - pr.top) / ratio
      })
      this.margin.dataset.side = 'l'
      items.forEach(({ n, row }, i) => {
        let k = 0
        while (k + 1 < tops.length && tops[k + 1] <= ys[i]) k++
        const sr = spineRight(docState.meta, k),
          x0 = -mirrorShift(docState.meta, k)
        const own = n.node?.attrs?.look || n.attrs?.look || null
        const conf = sideConf(docState.meta, { parity: sr ? 'odd' : 'even', look: own, sys: docState.sys(n.sys) })
        const left = sideIsLeft(conf.side, sr)
        const a = left ? x0 + 5 : W - inn + 7,
          w = left ? out - x0 - 12 : x0 + inn - 12
        Object.assign(row.el.style, { left: a + 'px', right: 'auto', width: Math.max(20, w) + 'px' })
        row.el.dataset.side = left ? 'l' : 'r'
      })
    } else {
      // הערת צד שהצד שלה אינו הצד של כותרות הצד: ביחס לעמודה של הכותרות
      const at = this.margin.dataset.side,
        inn = parseFloat(this.paper.style.getPropertyValue('--pw-in')),
        out = parseFloat(this.paper.style.getPropertyValue('--pw-out'))
      items.forEach(({ n, row }) => {
        const own = { right: 'r', left: 'l' }[noteSide(docState.sys(n.sys))] || at,
          w = own === 'l' ? out - 12 : inn - 12,
          x = own === 'l' ? 5 - (g.W - inn) : g.W - inn + 7
        for (const k of ['left', 'right', 'width']) row.el.style.removeProperty(k)
        if (own !== at) Object.assign(row.el.style, { left: x + 'px', right: 'auto', width: Math.max(20, w) + 'px' })
        row.el.dataset.side = own
      })
    }
    // הגובה נמדד אחרי שהרוחב נקבע; ביאורים באותו צד לא עולים זה על זה
    const hs = items.map(({ row }) => row.el.getBoundingClientRect().height / ratio)
    const bottom = {}
    items.forEach(({ row }, i) => {
      const { side } = row.el.dataset,
        y = Math.max(ys[i], (bottom[side] ?? -Infinity) + 3)
      row.el.style.top = y + 'px'
      bottom[side] = y + hs[i]
    })
  }

  // באיזה צד תהיה כותרת צד בגובה y (פיקסלים של הדף, בלי זום). בשוליים מראה – לפי העמוד שבו נמצא y,
  // כמו המיקום שב־renderSides; אחרת – הצד הקבוע של החיבור
  sideLeftAt(y) {
    const mir = printLayoutOn() && !!docState.meta.layout.page.mirror && this.pages?.length
    if (!mir) return this.margin.dataset.side === 'l'
    const pr = this.paper.getBoundingClientRect(),
      ratio = this.ratio()
    let k = 0
    while (k + 1 < this.pages.length) {
      const t = this.pageTop(k + 1)
      if (t == null || (t - pr.top) / ratio > y) break
      k++
    }
    const sr = spineRight(docState.meta, k)
    return sideIsLeft(sideConf(docState.meta, { parity: sr ? 'odd' : 'even' }).side, sr)
  }

  // כותרות צד: בתצוגה זו הצד הפנימי מימין והחיצוני משמאל
  placeMargin() {
    this.sideLook = sideConf(docState.meta)
    this.margin.dataset.side = sideIsLeft(this.sideLook.side, true) ? 'l' : 'r'
  }
  lookSide(row, n) {
    const own = n.node?.attrs?.look || n.attrs?.look || null
    const t = row.txt,
      sys = docState.sys(n.sys),
      look =
        own || noteSide(sys) ? sideConf(docState.meta, { look: own, sys }) : this.sideLook || sideConf(docState.meta)
    row.el.classList.toggle('pw-side-note', !!noteSide(sys))
    const sig = JSON.stringify(look) + n.sys
    if (t.dataset.look === sig) return
    t.className = 'pw-txt ky-doc'
    for (const k of ['font-weight', 'color', 'font-family', 'font-size']) t.style.removeProperty(k)
    styleSide(t, look, docState.sys(n.sys)?.color || '#555')
    t.dataset.look = sig
  }
}
