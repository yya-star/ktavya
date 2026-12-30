// מדורים בשוליים: בכל צד עמודה של מדורים זה מתחת לזה, עם שם וקו. לכל מדור תור משלו, ולכן שול מלא לא מעכב את השני,
// ומדור ארוך לא מעכב את אלה שמתחתיו. הביאורים לא תופסים מקום מהגוף, ומה שלא נכנס ממשיך בעמוד הבא
import { noteBlock, make, titleLook } from './content.js'
import { Stream, fillArea, unitsOf, asArea } from './notes.js'
import { Measure } from './measure.js'
import { MARGIN_LEAST, cutOf, resumeAt } from './side.js'
import { sideConf, sideIsLeft, ruleStyle } from '../../doc/notelook.js'
import { MM } from '../../util.js'

const EDGE = 5, // מ״מ מקצה הדף
  TEXT = 3, // ומהטקסט
  NARROW = 22 // בשוליים צרים מזה הטקסט קרוב יותר לקצה ולגוף, כמו כותרות הצד

export class MarginStack {
  /** @param {any} ctx @param {any[]} lanes @param {(i: number) => any} geometry @param {Element} stage */
  constructor(ctx, lanes, geometry, stage) {
    Object.assign(this, { ctx, lanes, geometry, stage, kinds: new Map() })
  }
  begin(ctx) {
    this.ctx = ctx
    for (const k of this.kinds.values()) k.streams.clear()
  }

  // העמודה של צד אחד; המדידה נעשית פעם אחת לכל רוחב
  area(left, g) {
    const margin = left ? g.mL : g.mR,
      narrow = margin < NARROW * MM,
      width = Math.max(1, margin - (narrow ? 3 : EDGE + TEXT) * MM),
      key = [left, width].join()
    if (!this.kinds.has(key)) {
      const { row, host } = stackBox({ left, width, top: g.top, edge: (narrow ? 1 : EDGE) * MM })
      this.stage.append(row)
      const kind = { left, width, top: g.top, edge: (narrow ? 1 : EDGE) * MM, host, streams: new Map() }
      const m = Object.assign(new Measure(host, width), { least: MARGIN_LEAST })
      this.kinds.set(key, Object.assign(kind, { m, blocks: new WeakMap(), heads: new Map() }))
    }
    return this.kinds.get(key)
  }
  view(kind, lane) {
    if (!kind.streams.has(lane)) {
      const fresh = [],
        blocks = lane.notes.map(n => {
          let b = kind.blocks.get(n)
          if (!b) {
            b = noteBlock(this.ctx, n.node, n.section)
            // ביאור שעומד מול השורה שלו לא נמשך אחרי הקודם
            if (n.section.marginFlow === 'line') b.runIn = false
            b.chain = b.runIn ? 0 : null
            kind.blocks.set(n, b)
            fresh.push(b)
          }
          return b
        })
      if (fresh.length) kind.m.run(fresh)
      kind.streams.set(lane, { notes: blocks, cols: 1, rules: null, stream: new Stream(blocks, kind.m) })
    }
    return kind.streams.get(lane)
  }
  // השם והקו שמעל מדור; הראשון בעמודה – בלי קו ובלי רווח
  head(kind, { section: s, index }, first) {
    const key = index + ':' + first
    if (!kind.heads.has(key)) {
      const el = make('div', 'margin-head')
      if (!first) el.append(make('div', 'margin-space'))
      if (!first && s.sep && s.sep !== 'name') {
        const sep = make('div', 'pw-sep series-rule')
        sep.dataset.k = s.sep === 'doc' ? ruleStyle(this.ctx.meta) : s.sep
        el.append(sep)
      }
      if (s.showTitle && s.title) {
        const t = make('div', 'flow-side-title', s.title)
        Object.assign(t.style, titleLook(s))
        el.append(t)
      }
      kind.host.append(el)
      const h = el.getBoundingClientRect().height
      el.remove()
      kind.heads.set(key, { el, h })
    }
    return kind.heads.get(key)
  }
  isLeft(lane, g) {
    return sideIsLeft(lane.section.marginSide || sideConf(this.ctx.meta).side, g.spineRight)
  }

  /** מה שבשוליים של העמוד. at – המקום בכל אזור, והוא מתקדם; anchorsOf – הגובה של הציונים של אזור בעמוד
   * @param {number} page @param {any[]} at @param {(lane: number) => any[]} anchorsOf @param {number} height */
  place(page, at, anchorsOf, height) {
    const g = this.geometry(this.ctx.meta, page),
      groups = []
    for (const left of [false, true]) {
      const here = this.lanes.filter(l => this.isLeft(l, g) === left && at[l.index].n < at[l.index].need)
      if (!here.length) continue
      const kind = this.area(left, g),
        lined = here.filter(l => l.section.marginFlow === 'line')
      for (const lane of here) {
        const p = at[lane.index]
        if (p.l) p.l = resumeAt(this.view(kind, lane).stream, p)
      }
      const own = this.stacked(
        kind,
        here.filter(l => !lined.includes(l)),
        at,
        height
      )
      for (const lane of lined) own.push(...this.beside(kind, lane, at[lane.index], anchorsOf(lane.index), height, own))
      for (const lane of here) {
        const p = at[lane.index]
        p.c = p.l ? cutOf(this.view(kind, lane).notes[p.n], p.l) : undefined
      }
      settle(own, height)
      groups.push(...own)
    }
    return { groups }
  }
  stacked(kind, lanes, at, height) {
    const wants = lanes.map((lane, k) => {
        const p = at[lane.index],
          { sum } = unitsOf(this.view(kind, lane), p, p.need, height)
        return Math.min(height, this.head(kind, lane, !k).h + sum + 1)
      }),
      room = shares(wants, height),
      out = []
    let y = 0
    lanes.forEach((lane, k) => {
      const p = at[lane.index],
        view = this.view(kind, lane),
        head = this.head(kind, lane, !out.length),
        // מה שהמדורים שלפניו לא ניצלו – לזה שאחריהם
        most = Math.max(room[k], height - y - room.slice(k + 1).reduce((a, b) => a + b, 0))
      let got = fillArea(view, p, p.need, most - head.h)
      // שורה גבוהה מהמקום: עמוד בלי התקדמות היה חוזר בלי סוף
      if (!got && !out.length && k === lanes.length - 1)
        got = asArea(unitsOf(view, p, p.need, 1).units.slice(0, 1), view)
      if (!got) return
      out.push({ area: kind, head: head.el, col: got.cols[0], y, h: head.h + got.h })
      y += head.h + got.h
      Object.assign(p, got.end)
    })
    return out
  }
  // כל ביאור מול השורה של הציון שלו
  beside(kind, lane, p, anchors, height, before) {
    const view = this.view(kind, lane),
      carried = p.need - anchors.length,
      out = []
    let used = before.reduce((a, b) => a + b.h, 0)
    while (p.n < p.need) {
      const anchor = p.n >= carried && !p.l ? anchors[p.n - carried] : { y: 0, base: 0 },
        first = !before.length && !out.length
      let got = fillArea(view, p, p.n + 1, height - used)
      if (!got && first) got = asArea(unitsOf(view, p, p.n + 1, 1).units.slice(0, 1), view)
      if (!got) break
      const base = got.units[0].line.base
      out.push({
        ...{ area: kind, head: null, col: got.cols[0], h: got.h },
        y: Math.max(0, anchor.y + (anchor.base ? anchor.base - base : 0))
      })
      used += got.h
      const done = got.end.l === 0
      Object.assign(p, got.end)
      if (!done) break
    }
    return out
  }
}

// חלוקת הגובה: מי שצריך פחות מחלקו מקבל את כולו, והיתר מתחלקים בשווה במה שנשאר
function shares(wants, height) {
  const out = wants.slice(),
    order = wants.map((_, i) => i).sort((a, b) => wants[a] - wants[b])
  let rest = height
  order.forEach((i, k) => {
    out[i] = Math.min(wants[i], rest / (order.length - k))
    rest -= out[i]
  })
  return out
}
// בלי חפיפה: כל אחד יורד מתחת לקודם, ומי שיוצא מתחתית העמוד עולה חזרה
function settle(groups, height) {
  let y = 0
  for (const g of groups) y = (g.y = Math.max(g.y, y)) + g.h
  let low = Math.max(
    height,
    groups.reduce((a, g) => a + g.h, 0)
  )
  for (const g of groups.slice().reverse()) low = g.y = Math.min(g.y, low - g.h)
}

export function stackBox({ left, width, top, edge }) {
  const row = make('div', 'flow-margin'),
    group = make('div', 'margin-stack'),
    host = make('div', 'flow-lane')
  row.dataset.side = left ? 'l' : 'r'
  Object.assign(row.style, { top: top + 'px', width: width + 'px', [left ? 'left' : 'right']: edge + 'px' })
  group.append(host)
  row.append(group)
  return { row, group, host }
}
