// שיטות של PageWrite (דפי הכתיבה), לפי נושא. המחלקה עצמה ב־pagewrite.js מצרפת את כל החלקים (composeParts).
// כותרות צד בשוליים: בנייה, מיקום מול שורת הציון, ושוליים מראה בפריסת הדפסה
import { docState } from '../../../ctx/doc.js'
import { sideConf, sideIsLeft, styleSide } from '../../../doc/notelook.js'
import { printLayoutOn } from '../printlayout.js'
import { mirrorShift, spineRight } from './mirror.js'

export class PWSides {
  // כותרות צד בשוליים החיצוניים, מול השורה של הציון
  renderSides(sides, g) {
    const view = docState.view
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
    const ys = items.map(({ n }) => {
      try {
        return (view.coordsAtPos(n.pos).top - pr.top) / ratio
      } catch (e) {
        return 0
      }
    })
    const hs = items.map(({ row }) => row.el.getBoundingClientRect().height / ratio)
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
        const conf = sideConf(docState.meta, { parity: sr ? 'odd' : 'even', look: own })
        const left = sideIsLeft(conf.side, sr)
        const a = left ? x0 + 5 : W - inn + 7,
          w = left ? out - x0 - 12 : x0 + inn - 12
        Object.assign(row.el.style, { left: a + 'px', right: 'auto', width: Math.max(20, w) + 'px' })
        row.el.dataset.side = left ? 'l' : 'r'
      })
    } else
      items.forEach(({ row }) => {
        row.el.style.removeProperty('left')
        row.el.style.removeProperty('right')
        row.el.style.removeProperty('width')
      })
    let bottom = -Infinity
    items.forEach(({ row }, i) => {
      const y = Math.max(ys[i], bottom + 3)
      row.el.style.top = y + 'px'
      bottom = y + hs[i]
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
      look = own ? sideConf(docState.meta, { look: own }) : this.sideLook || sideConf(docState.meta)
    const sig = JSON.stringify(look) + n.sys
    if (t.dataset.look === sig) return
    t.className = 'pw-txt ky-doc'
    for (const k of ['font-weight', 'color', 'font-family', 'font-size']) t.style.removeProperty(k)
    styleSide(t, look, docState.sys(n.sys)?.color || '#555')
    t.dataset.look = sig
  }
}
