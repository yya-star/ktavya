// כותרות צד: ביאורים בשוליים, כל אחד מול השורה של הציון שלו. הם לא תופסים מקום מהגוף, ולכן מונחים אחרי שהעמוד נקבע
import { noteBlock, make } from './content.js'
import { Stream } from './notes.js'
import { Measure } from './measure.js'
import { sideConf, sideIsLeft } from '../../doc/notelook.js'
import { MM } from '../../util.js'

const FIT = 0.05

/** השוליים של עמוד: הצד, הרוחב והעיצוב – עמוד זוגי יכול להיות שונה מאי־זוגי */
export class SideNotes {
  /** @param {any} ctx כמו ב־collect @param {any} lane @param {(i: number) => any} geometry @param {Element} stage */
  constructor(ctx, lane, geometry, stage) {
    Object.assign(this, { ctx, lane, geometry, stage })
    this.atTop = sideConf(ctx.meta).at === 'top'
    this.kinds = new Map()
  }
  /** עימוד חדש: הביאורים שלא השתנו נשארים מדודים */
  begin(ctx) {
    this.ctx = ctx
    for (const k of this.kinds.values()) k.stream = null
  }

  /** האזור של עמוד; נמדד פעם אחת לכל סוג עמוד */
  of(page) {
    const { meta } = this.ctx,
      g = this.geometry(meta, page),
      parity = page % 2 ? 'even' : 'odd',
      left = sideIsLeft(sideConf(meta, { parity }).side, g.spineRight),
      width = Math.max(1, (left ? g.mL : g.mR) - 3 * MM),
      key = [parity, left, width].join()
    if (!this.kinds.has(key)) {
      const { row, host } = marginBox({ left, width, top: g.top })
      this.stage.append(row)
      this.kinds.set(key, { left, width, top: g.top, m: new Measure(host, width), blocks: new WeakMap(), stream: null })
    }
    const kind = this.kinds.get(key)
    if (!kind.stream) {
      const fresh = [],
        blocks = this.lane.notes.map(n => {
          let b = kind.blocks.get(n)
          if (!b) {
            b = noteBlock(this.ctx, n.node, n.section, sideConf(meta, { parity, look: n.node.attrs.look }))
            b.chain = null
            kind.blocks.set(n, b)
            fresh.push(b)
          }
          return b
        })
      if (fresh.length) kind.m.run(fresh)
      kind.stream = new Stream(blocks, kind.m)
    }
    return kind
  }

  /** מה שמונח בשוליים של העמוד: הביאורים מהמקום at ועד need. anchors – הגובה של השורה (או הפסקה) של כל אחד מאלה
   * שהציון שלהם בעמוד, וקו הבסיס שלה */
  place(page, at, need, anchors, height) {
    const area = this.of(page),
      { stream } = area,
      groups = [],
      carried = need - anchors.length
    let { n, l } = at,
      total = 0
    while (n < need) {
      const lines = [],
        b = stream.notes[n],
        note = n
      let h = 0,
        done = false
      for (let i = 0; !done; i++) {
        const line = stream.line(note, l, i),
          lh = line.h + (line.opens ? b.top : 0) + (line.closes ? b.bottom : 0)
        if (total + h + lh > height + FIT && (groups.length || lines.length)) break
        lines.push(line)
        h += lh
        done = line.closes
      }
      if (!lines.length) break
      const anchor = note >= carried && !l ? anchors[note - carried] : { y: 0, base: 0 }
      // קו הבסיס של השורה הראשונה מול זה של השורה בגוף
      groups.push({ block: b, lines, h, y: Math.max(0, anchor.y + (anchor.base ? anchor.base - lines[0].base : 0)) })
      total += h
      ;({ n, l } = lines.at(-1).end)
      if (!done) break
    }
    // בלי חפיפה: כל אחד יורד מתחת לקודם, ומי שיוצא מתחתית העמוד עולה חזרה
    let y = 0
    for (const g of groups) y = (g.y = Math.max(g.y, y)) + g.h
    let low = Math.max(height, total)
    for (const g of [...groups].reverse()) low = g.y = Math.min(g.y, low - g.h)
    return { area, groups, end: { n, l } }
  }
}

/** העמודה שבשוליים, והמקום לביאור בתוכה */
export function marginBox({ left, width, top }) {
  const row = make('div', 'flow-margin'),
    group = make('div', 'margin-group'),
    host = make('div')
  row.dataset.side = left ? 'l' : 'r'
  Object.assign(row.style, { top: top + 'px', width: width + 'px', [left ? 'left' : 'right']: MM + 'px' })
  group.append(host)
  row.append(group)
  return { row, group, host }
}
