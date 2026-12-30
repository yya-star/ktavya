// איפה נמצא כל דבר בעמודים, לפי החלוקה עצמה: גם עמוד שעוד לא צויר ידוע מה יש בו. מכאן מספרי העמודים של תוכן
// העניינים, המפתח וההפניות, והבדיקה שכל התוכן נכנס לעימוד פעם אחת
import { isPageField } from '../../doc/pagefield.js'

/** הקטעים שבעמוד: [מפתח, מ־, עד] @returns {[string, number, number][]} */
export function piecesOf(data) {
  if (data.ledger) return data.ledger
  const out = (data.ledger = []),
    put = (b, lines) => out.push([b.key, lines[0].from, lines.at(-1).to])
  for (const g of data.side?.groups || []) if (g.block) put(g.block, g.lines)
  for (const b of data.floats || []) put(b, b.lines)
  for (const run of data.body)
    for (const p of run.columns ? run.columns.flat() : run.pieces) put(p.block, p.block.lines.slice(p.from, p.to))
  const { crown = null, cols = [], below = null, solo = -1 } = data.wrap || {},
    // פירוש שעומד בשני הצדדים מתחיל בצד שלו
    sides = solo === 1 ? [cols[1], cols[0]] : cols,
    areas = [...(crown || []).filter(Boolean), ...sides.filter(Boolean), ...(below?.bands || []), ...data.areas],
    margins = (data.side?.groups || []).flatMap(g => g.col || [])
  for (const p of [...areas.flatMap(a => a.cols?.flat() || []), ...margins]) {
    if (p.line) for (const x of p.line.parts) out.push([x.block.key, x.from, x.to])
    else if (!p.rule) put(p.block, p.lines)
  }
  return out
}

export class Places {
  /** @param {any[]} pages @param {any[]} items @param {any[]} lanes */
  constructor(pages, items, lanes) {
    this.items = items
    this.lanes = lanes
    this.endnotes = new Set(items.filter(b => b.end).map(b => b.key))
    this.at = new Map() // מפתח → [עמוד, מ־, עד]
    this.ledger = []
    pages.forEach((data, page) => {
      for (const p of piecesOf(data)) {
        const list = this.at.get(p[0])
        if (list) list.push([page, p[1], p[2]])
        else this.at.set(p[0], [[page, p[1], p[2]]])
        this.ledger.push(p)
      }
    })
  }

  /** כל פסקה וכל ביאור נמצאים פעם אחת, ברצף ועד הסוף */
  check() {
    const whole = b => {
      let end = 0
      for (const [, from, to] of this.at.get(b.key) || []) {
        if (from !== end || to < from)
          throw Object.assign(Error('פער ברצף הקטעים בעימוד'), { detail: [b.key, end, from, to] })
        end = to
      }
      if (end !== b.size) throw Object.assign(Error('יחידה חסרה בעימוד'), { detail: [b.key, end, b.size] })
    }
    for (const b of this.items) if (!b.brk) whole(b)
    for (const l of this.lanes) l.notes.forEach(whole)
  }

  /** העמוד שבו נמצא מקום בתוך בלוק */
  page(key, off = 0) {
    const list = this.at.get(key)
    return list && (list.find(p => p[1] <= off && off < p[2]) || (off ? list.at(-1) : list[0]))[0]
  }

  /** העמוד שבו מתחיל כל אחד מהמזהים (פסקה, תא, רשימה או ביאור) @param {Set<string>} ids */
  find(ids) {
    const out = new Map()
    const put = (id, key, off) => {
      if (!ids.has(id) || out.has(id)) return
      const page = this.endnotes.has(id) ? this.page(id, 0) : this.page(key, off)
      if (page != null) out.set(id, page)
    }
    // בתוך ביאור שיש לו מקום משלו – המקומות נספרים בתוכו; ביאור שבתוך השורה הוא חלק מהפסקה
    const walk = (node, key, base) =>
      node.descendants((n, off) => {
        // שדה "מספר העמוד" הוא היעד של עצמו
        const id = n.attrs.id || (isPageField(n.attrs.to) ? n.attrs.to : null)
        if (!id && !n.childCount) return false
        put(id, key, base + off)
        if (n.type.name !== 'note' || !this.at.has(n.attrs.id)) return true
        walk(n, n.attrs.id, 0)
        return false
      })
    if (!ids.size) return out
    for (const b of this.items) {
      if (b.brk || b.end) continue
      for (const w of b.wrap) if (w.first) put(w.el.dataset.bid, b.key, 0)
      put(b.node.attrs.id, b.key, 0)
      put(b.figure, b.key, 0)
      if (out.size === ids.size) break
      if (b.node.childCount) walk(b.node, b.key, 0)
    }
    return out
  }
}
