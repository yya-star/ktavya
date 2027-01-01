// העמודים והעמודות שהעימוד ממלא: יצירת עמוד חדש (כותרת רצה, מספר עמוד, שוליים), מקום פנוי ורצועות
import { pageIsOdd } from '../../doc/pagerules.js'
import { geometry, pageLabel, pageNumText } from '../layout.js'
import { elem, px } from './stream.js'
import { MM } from '../../util.js'
import { hfFontStyle } from '../../doc/headers.js'
import { bookFoot, bookHead } from '../../doc/hfedges.js'
import { ruleStyle, toraniRuleStyle, sideConf, sideIsLeft } from '../../doc/notelook.js'

export class PageFlow {
  // numberedSides: צד העמוד לפי המספר המודפס (layout/rules.js); lanes: מספר העמודות בעמוד; ledger: רישום הקטעים שצוירו [מפתח, מ־, עד]
  constructor({ meta, stage, pageOff, numberedSides, lanes }) {
    Object.assign(this, { meta, stage, pageOff, numberedSides, lanes })
    this.P = meta.layout.page
    this.pages = []
    this.ledger = []
    this.page = null
    this.col = null
    this.margin = null
    this.cols = []
    this.g = null
    this.ci = 0
  }

  get chapterOdd() {
    return this.numberedSides ? pageIsOdd(this.meta, this.pageIndex - 1) : this.pageIndex % 2 === 1
  }

  get pageIndex() {
    return this.pageOff + this.pages.length
  }

  // כל העמודים בשטח המדידה, לפי הסדר – לעיבוד שאחרי העימוד (כותרות רצות, הפניות, יישור)
  attachAll() {
    this.stage.append(...this.pages)
  }

  // העמודה הבאה; בסוף העמודות – עמוד חדש
  newColumn() {
    if (this.col && this.ci + 1 < this.cols.length) {
      this.col = this.cols[++this.ci]
      return
    }
    const { meta, P, lanes } = this
    const geom = (this.g = geometry(meta, this.pageIndex))
    if (geom.ch < 80 || geom.cw < 100) throw Error('השוליים אינם משאירים די שטח בעמוד')
    const page = (this.page = elem('article', 'page adaptive-page pv ky-doc'))
    page.dataset.page = String(this.pageIndex)
    Object.assign(page.style, { width: px(geom.pw), height: px(geom.ph) })
    // בעימוד הבסיסי לכל אזור מדור מפריד משלו (footlanes.js sectionHead) – בלי הקו הקבוע
    page.dataset.rule =
      meta.layout.body.laneBySection ||
      meta.systems.some(s => s.separator || s.ruleWidth || s.ruleColor || s.ruleThickness || s.ruleSpace || s.sepLabel)
        ? 'none'
        : toraniRuleStyle(meta)
    page.style.setProperty('--rw', Math.max(0.05, Math.min(1, meta.layout.ruleWidth || 0.33)) * 100 + '%')
    // בשטח המדידה רק העמוד הקודם והנוכחי: כל מדידה פורסת את כל מה שבשטח, ובחיבור ארוך מאות עמודים
    // מכבידים על כל מדידה. העמודים חוזרים לשטח בסוף העימוד (attachAll)
    this.pages.at(-2)?.remove()
    this.stage.append(page)
    this.pages.push(page)
    const frame = elem('div', 'flow-frame')
    Object.assign(frame.style, {
      right: px(geom.mR),
      top: px(geom.top),
      width: px(geom.cw),
      height: px(geom.ch),
      gridTemplateColumns: 'repeat(' + lanes + ',minmax(0,1fr))'
    })
    page.append(frame)
    this.cols = []
    this.ci = 0
    for (let i = 0; i < lanes; i++) {
      const column = elem('div', 'flow-column')
      this.cols.push(column)
      frame.append(column)
    }
    this.col = this.cols[0]
    this.margins = { l: null, r: null }
    this.margin = this.marginOf()
    if (P.header) {
      const h = elem('div', 'phead' + (P.headerRule ? ' rule' : ''))
      h.append(elem('span', '', P.headerText && !['title', 'auto'].includes(P.headerText) ? P.headerText : meta.title))
      Object.assign(h.style, {
        top: px(Math.max(2, bookHead(P, geom.top, MM))),
        right: px(geom.mR),
        width: px(geom.cw),
        ...hfFontStyle(P)
      })
      page.append(h)
    }
    if (P.pageNum && P.pageNum !== 'none') {
      const pageNo = elem('div', 'pnum', pageNumText(meta, this.pageIndex - 1))
      pageNo.style[P.pageNum.startsWith('top') ? 'top' : 'bottom'] = px(bookFoot(P) * MM)
      if (P.pageNum.includes('outer')) pageNo.style[geom.spineRight ? 'left' : 'right'] = px(geom.mL)
      else if (P.pageNum.includes('inner'))
        pageNo.style[geom.spineRight ? 'right' : 'left'] = px(geom.spineRight ? geom.mR : geom.mL)
      else Object.assign(pageNo.style, { width: '100%', textAlign: 'center' })
      Object.assign(pageNo.style, hfFontStyle(P))
      page.append(pageNo)
    }
  }
  /** העמודה שבשוליים: של כותרות הצד, או של הערת צד (sys) בצד שלה */
  marginOf(sys = null) {
    const { g, meta } = this,
      { side } = sideConf(meta, { parity: this.pageIndex % 2 === 1 ? 'odd' : 'even', sys }),
      left = sideIsLeft(side, g.spineRight),
      key = left ? 'l' : 'r'
    if (this.margins[key]) return this.margins[key]
    const margin = (this.margins[key] = elem('div', 'flow-margin'))
    margin.dataset.side = key
    Object.assign(margin.style, {
      top: px(g.top),
      width: px(Math.max(1, (left ? g.mL : g.mR) - 3 * MM)),
      [left ? 'left' : 'right']: px(1 * MM)
    })
    this.page.append(margin)
    return margin
  }

  // דילוג לעמוד חדש גם אם נשארו עמודות פנויות
  newPage() {
    this.ci = this.cols.length
    this.newColumn()
  }

  tail() {
    return this.col.lastElementChild?.getBoundingClientRect().bottom || this.col.getBoundingClientRect().top
  }
  available() {
    return this.col.getBoundingClientRect().top + this.g.ch - this.tail()
  }

  // רצועה של נתיבים זה לצד זה
  band(parent, widths, kind) {
    const row = elem('div', 'flow-band ' + kind)
    row.style.gridTemplateColumns = widths.map(w => 'minmax(0,' + w + 'fr)').join(' ')
    const hosts = widths.map(() => {
      const laneEl = elem('div', 'flow-lane')
      row.append(laneEl)
      return laneEl
    })
    parent.append(row)
    return { row, hosts }
  }
  // מדור ההערות שבתחתית העמוד, בטורים שווים
  noteCols(parent, cols) {
    const made = this.band(parent, Array(cols).fill(1), 'flow-bottom' + (cols > 1 ? ' flow-ncols' : '')),
      gap = this.noteGap?.(cols)
    if (gap) made.row.style.columnGap = gap + 'mm'
    return made
  }
  fill(streams, widths, kind, limit) {
    const { row, hosts } = this.band(this.col, widths, kind)
    const pos = this.ledger.length
    for (let i = 0; i < streams.length; i++) streams[i]?.consume(hosts[i], limit, this.ledger)
    if (pos === this.ledger.length) row.remove()
  }
  single(s, kind) {
    if (s.pending) this.fill([s], [1], kind, this.available() - 1)
  }
  titleRow(left, right) {
    const pair = this.band(this.col, [1, 1], 'flow-titles')
    pair.hosts.forEach((e, i) => (e.textContent = [left, right][i] || ''))
    if (!left && !right) pair.row.remove()
    return pair.row
  }
}
