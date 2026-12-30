// עימוד לפי קבוצות (דף גמרא, שולחן ערוך, טקסט מקביל, עמודות): כל פסקה עם הביאורים שלה, ברצף
import { Stream, elem, px } from './stream.js'
import { noteSystem } from '../../doc/notelook.js'

export class GroupLayout {
  constructor(flow, groups, { L, sections, template }) {
    Object.assign(this, { flow, groups, L, sections, template })
  }

  run() {
    for (const group of this.groups) this.placeGroup(group)
  }

  placeGroup(group) {
    const f = this.flow
    if (group.break) {
      if (f.col.children.length) f.newPage()
      // פתיחת פרק בעמוד אי־זוגי/זוגי
      if (group.parity && f.chapterOdd !== (group.parity === 'odd')) {
        f.page.classList.add('blank-page')
        f.newPage()
      }
      return
    }
    const body = new Stream(group.body),
      r = new Stream(group.right),
      l = new Stream(group.left),
      bottom = new Stream(group.bottom),
      m = new Stream(group.margin)
    const all = [body, r, l, bottom, m]
    let first = true
    while (all.some(s => s.pending)) {
      if (f.available() < 54 && f.col.children.length) f.newColumn()
      const wasEmpty = !f.col.children.length,
        at = f.ledger.length,
        anchorY = f.tail() - f.col.getBoundingClientRect().top
      if (this.template === 'parallel') this.parallel(body, r, l)
      else if (this.template === 'gemara' || this.template === 'sa') this.around(body, r, l, first)
      else this.stacked(body, r, l, first)
      if (!body.pending && !r.pending && !l.pending) f.single(bottom, 'flow-bottom')
      if (m.pending) this.marginNotes(m, anchorY)
      if (f.ledger.length === at && wasEmpty)
        throw Error('קטע אינו נכנס לעמוד במידות שנבחרו. הגדילו את העמוד או הקטינו את הטבלה, התמונה או הגופן.')
      first = false
      if (all.some(s => s.pending)) f.newColumn()
    }
  }

  // טקסט מקביל: הגוף והביאור הימני זה לצד זה
  parallel(body, r, l) {
    const f = this.flow
    f.fill([body, r], [1, 1], 'flow-parallel', f.available() - 1)
    if (!body.pending && !r.pending) f.single(l, 'flow-body')
  }

  // גמרא ושולחן ערוך: ביאורים משני צדי הגוף, ובגמרא "כתר" של שורות בראש
  around(body, r, l, first) {
    const f = this.flow,
      L = this.L
    const swap = L.page.mirror && !f.g.spineRight
    const sides = swap ? [l, r] : [r, l]
    if (this.template === 'gemara' && (first || !f.col.children.length) && body.pending && (r.pending || l.pending)) {
      const lines = L.body.crownLines ?? 4
      if (lines > 0) {
        const h = f.band(f.col, [1, 1], 'flow-crown')
        const before = f.ledger.length
        const room = f.available() + h.row.getBoundingClientRect().height - 30
        sides.forEach((s, i) => s.consume(h.hosts[i], room, f.ledger, lines))
        if (before === f.ledger.length) h.row.remove()
      }
    }
    const ratio = L.body.sideWidth || 0.26
    f.fill([sides[0], body, sides[1]], [ratio, Math.max(0.16, 1 - ratio * 2), ratio], 'flow-around', f.available() - 1)
  }

  // הגוף ואחריו זוג ביאורים (ימין/שמאל), עם הרחבה לרוחב מלא כשאחד מהם נגמר
  stacked(body, r, l, first) {
    const f = this.flow,
      L = this.L
    f.single(body, 'flow-body')
    if (body.pending || !(r.pending || l.pending)) return
    let title = null
    if (first && f.available() > 65) {
      const names = ['x1', 'x2'].map((id, i) => {
        const s = this.sections.find(z => z.id === id)
        return [r, l][i].pending && s?.showTitle ? s.title : ''
      })
      title = f.titleRow(...names)
    }
    const before = f.ledger.length
    const ratio = L.body.pairRatio || 0.5
    let cap = f.available() - 1
    if (L.body.expand !== false && r.pending && l.pending) {
      const probe = f.band(f.col, [ratio, 1 - ratio], 'flow-pair')
      const heights = [r, l].map((s, i) => {
        const copy = s.fork()
        copy.consume(probe.hosts[i], cap, [])
        return copy.pending ? Infinity : probe.hosts[i].getBoundingClientRect().height
      })
      probe.row.remove()
      cap = Math.min(cap, ...heights)
    }
    if (L.body.expand === false || (r.pending && l.pending)) f.fill([r, l], [ratio, 1 - ratio], 'flow-pair', cap)
    if (L.body.expand !== false && r.pending !== l.pending) f.single(r.pending ? r : l, 'flow-wide')
    if (before === f.ledger.length && title) title.remove()
  }

  // ביאורי שוליים בגובה העוגן
  marginNotes(m, anchorY) {
    const f = this.flow,
      of = i => f.marginOf(noteSystem(f.meta, m.records[i].attrs.sys)),
      margin = of(m.i),
      stop = m.stop
    // הערות צד: כל רצף של אותו צד בעמודה שלו
    let to = m.i + 1
    while (to < stop && of(to) === margin) to++
    m.stop = to
    const mtop = Math.max(anchorY, margin.getBoundingClientRect().height)
    const b = elem('div', 'margin-group')
    b.style.paddingTop = px(Math.max(0, mtop - margin.getBoundingClientRect().height))
    margin.append(b)
    const host = elem('div', '')
    b.append(host)
    const got = m.consume(host, f.g.ch - mtop - 1, f.ledger),
      done = !m.pending
    m.stop = stop
    if (!got) b.remove()
    else if (done && m.pending) this.marginNotes(m, anchorY)
  }
}
