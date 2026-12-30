// כותרות צד: ביאורים בשוליים, כל אחד מול השורה של הציון שלו. הם לא תופסים מקום מהגוף, ולכן מונחים אחרי שהעמוד נקבע
import { noteBlock, make } from './content.js'
import { Stream } from './notes.js'
import { Measure } from './measure.js'
import { sideConf, sideIsLeft } from '../../doc/notelook.js'
import { MM } from '../../util.js'

// פיקסלים: בשוליים גם שורה של מילה אחת עדיפה על ויתור על המקום שנבחר
export const MARGIN_LEAST = 12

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

  /** האזור של כל ביאור בעמוד: כותרות הצד בצד אחד, והערות הצד כל אחת בצד שלה @returns {(note: any) => any} */
  of(page) {
    const { meta, sys } = this.ctx,
      g = this.geometry(meta, page),
      parity = page % 2 ? 'even' : 'odd',
      areas = new Map()
    return note => {
      const left = sideIsLeft(sideConf(meta, { parity, sys: sys(note.node.attrs.sys) }).side, g.spineRight)
      if (!areas.has(left)) areas.set(left, this.area(parity, left, g))
      return areas.get(left)
    }
  }
  // נמדד פעם אחת לכל סוג עמוד ולכל צד
  area(parity, left, g) {
    const { meta, sys } = this.ctx,
      width = Math.max(1, (left ? g.mL : g.mR) - 3 * MM),
      key = [parity, left, width].join()
    if (!this.kinds.has(key)) {
      const { row, host } = marginBox({ left, width, top: g.top })
      this.stage.append(row)
      this.kinds.set(key, {
        left,
        width,
        top: g.top,
        m: Object.assign(new Measure(host, width), { least: MARGIN_LEAST }),
        blocks: new WeakMap(),
        stream: null
      })
    }
    const kind = this.kinds.get(key)
    if (!kind.stream) {
      const fresh = [],
        blocks = this.lane.notes.map(n => {
          let b = kind.blocks.get(n)
          if (!b) {
            const { look, sys: id } = n.node.attrs
            b = noteBlock(this.ctx, n.node, n.section, sideConf(meta, { parity, look, sys: sys(id) }))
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
    const areaOf = this.of(page),
      groups = [],
      totals = new Map(),
      carried = need - anchors.length
    let { n, l } = at
    while (n < need) {
      const area = areaOf(this.lane.notes[n]),
        { stream } = area
      if (n === at.n && l) l = resumeAt(stream, at)
      const total = totals.get(area) || 0,
        lines = [],
        b = stream.notes[n],
        note = n
      let h = 0,
        done = false
      for (let i = 0; !done; i++) {
        const line = stream.line(note, l, i),
          lh = line.h + (line.opens ? b.top : 0) + (line.closes ? b.bottom : 0)
        if (total + h + lh > height + FIT && (totals.has(area) || lines.length)) break
        lines.push(line)
        h += lh
        done = line.closes
      }
      if (!lines.length) break
      const anchor = note >= carried && !l ? anchors[note - carried] : { y: 0, base: 0 }
      // קו הבסיס של השורה הראשונה מול זה של השורה בגוף
      groups.push({
        area,
        block: b,
        lines,
        h,
        y: Math.max(0, anchor.y + (anchor.base ? anchor.base - lines[0].base : 0))
      })
      totals.set(area, total + h)
      ;({ n, l } = lines.at(-1).end)
      if (!done) break
    }
    // בלי חפיפה: כל אחד יורד מתחת לקודם, ומי שיוצא מתחתית העמוד עולה חזרה
    for (const [area, total] of totals) {
      const own = groups.filter(g => g.area === area)
      let y = 0
      for (const g of own) y = (g.y = Math.max(g.y, y)) + g.h
      let low = Math.max(height, total)
      for (const g of own.reverse()) low = g.y = Math.min(g.y, low - g.h)
    }
    return { groups, end: { n, l, c: groups.length ? cutOf(groups.at(-1).block, l) : at.c } }
  }
}

/** המקום בתווים של ביאור שנחתך: בשוליים ברוחב אחר מילה ארוכה מתחלקת אחרת, ומספר הקטע משתנה */
export const cutOf = (b, l) => (l ? b.seg?.[l]?.from : undefined)
/** הקטע שממנו ממשיך ביאור שנחתך בעמוד קודם, ברוחב של העמוד הזה. מילה שנחתכה באמצע ממשיכה מאותה אות, ולכן הקטע
 * שלה מתחלק – בעותק של הביאור, לעימוד הזה בלבד */
export function resumeAt(stream, { n, l, c }) {
  const b = stream.notes[n]
  if (c == null || !b.seg || b.seg[l]?.from === c) return l
  const k = b.seg.findIndex(s => s.to > c),
    s = b.seg[k]
  if (!s || s.from === c) return k < 0 ? b.seg.length - 1 : k
  const part = (c - s.from) / Math.max(1, s.end - s.from),
    cut = [
      { ...s, end: c, to: c, w: s.w * part, sp: 0, hard: false, notes: null, hyphen: 0 },
      { ...s, from: c, w: s.w * (1 - part), fresh: false }
    ]
  stream.notes[n] = { ...b, seg: [...b.seg.slice(0, k), ...cut, ...b.seg.slice(k + 1)] }
  stream.starts.clear()
  return k + 1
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
