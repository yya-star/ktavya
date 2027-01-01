// מדידת חיבור בטורים בצד: עותק של הבלוקים שמתחילים מהעמוד המבוקש, בטור אחד ברוחב של טור.
// כל דפי הכתיבה הם מיכל טורים אחד, וכל תזוזה בהם מאזנת מחדש את כל החיבור. בעותק שורה שנוספה רק דוחפת את מה שאחריה,
// ולכן אפשר למדוד מהמקום שהשתנה ולעצור כשהגבולות חוזרים – בלי לגעת בדפי הכתיבה (pagewrite.js, prefs.colPages).
import { el } from '../../../util.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { exactCols } from './exactfit.js'
import { MM, lowerBound, carrySig } from './shared.js'

const CHUNK = 12000 // תווים בכל תוספת לעותק – כמה עמודים

export const sideMeasure = () => userPrefs.prefs?.colPages !== 'full' && !exactCols()

/** האם מספר הטורים של הבלוקים שלפני השינוי ואחריו נשאר כמו שהיה (מקטע רציף משנה גם את הבלוקים שאחריו) */
export function sameKinds(before, now, dirty) {
  const a = before?.blocks,
    b = now?.blocks
  if (!a || !b) return false
  const same = (x, y) => !!x && x.c === y.c && x.gap === y.gap && x.rule === y.rule && x.end === y.end
  for (let i = 0; i < b.length && b[i].pos + b[i].size <= dirty.from; i++) if (!same(a[i], b[i])) return false
  for (let i = 1; i <= b.length && b[b.length - i].pos >= dirty.to; i++)
    if (!same(a[a.length - i], b[b.length - i])) return false
  return true
}

// במדידה בצד תיקון הגובה של עמוד (capCut) נשמר לפי המקום שבו העמוד מתחיל ולא לפי מספרו: אותה התחלה ואותו תוכן נותנים
// תמיד אותו עמוד, ולכן חישוב חלקי וחישוב של כל החיבור מגיעים לאותה חלוקה
/** @param {any} prev העמוד הקודם @param {Map<any, number>|null} [mapped] הגבולות אחרי השינוי, כשהעמוד הקודם הוא מהעימוד הקודם */
export const startKey = (prev, mapped = null) =>
  prev ? prev.brk.kind + ':' + (mapped ? mapped.get(prev.uid) : prev.brk.pos) + carrySig(prev.carryOut) : 'start'

const NEAR = 300 // תווים אחרי סוף העמוד: שינוי בתחילת העמוד הבא יכול לשנות כמה נכנס בעמוד שלפניו
/** התיקונים של העמודים שהשינוי לא נגע בהם, לפי מקומם החדש */
export function moveCaps(caps, old, mapped, dirty) {
  const out = new Map()
  old.forEach((page, j) => {
    const cap = caps.get(startKey(old[j - 1]))
    if (cap == null) return
    const from = j ? mapped.get(old[j - 1].uid) : 0,
      to = mapped.get(page.uid) ?? Infinity
    if (from >= dirty.to || to + NEAR <= dirty.from) out.set(startKey(old[j - 1], mapped), cap)
  })
  return out
}

/** המידות של תמונות, כפי שהיו בפעם האחרונה שעמדו בסידור @type {WeakMap<Node, { width: string, height: string }>} */
const imageSizes = new WeakMap()

export class ColFlow {
  /** @param {any} pw @param {any} view @param {any} info הטורים של החיבור (cols.js) @param {number} pos המקום שממנו מודדים */
  constructor(pw, view, info, pos) {
    this.pw = pw
    this.view = view
    this.info = info
    this.ratio = pw.ratio()
    this.blocks = info.blocks
    // גם הבלוק שלפני – סוף העמוד הקודם נמדד לפיו (measure.js blockEdges)
    this.first = Math.max(0, lowerBound(this.blocks, pos + 1) - 2)
    this.next = this.first
    this.runs = [] // רצף בלוקים באותו מספר טורים: { el, n, top, base }
    this.map = new Map() // צומת בדפי הכתיבה -> הצומת בעותק
    this.placed = 0
    this.previous = new WeakMap()
    this.lastBlock = null
    const cs = getComputedStyle(view.dom)
    this.width =
      view.dom.getBoundingClientRect().width / this.ratio -
      ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'].reduce(
        (a, k) => a + (parseFloat(cs[k]) || 0),
        0
      )
    this.host = el('div', { class: pw.paper.className + ' pw-measure pw-colflow', 'aria-hidden': 'true' })
    this.host.classList.remove('pw-cols')
    this.host.style.cssText = pw.paper.style.cssText
    pw.paper.parentElement.append(this.host)
    // אותו חיפוש מקום כמו בעורך, על הצמתים של העותק
    this.lookup = {
      state: view.state,
      docView: {
        domFromPos: (p, side) => {
          const at = view.docView.domFromPos(p, side)
          return { ...at, node: this.map.get(at.node) || at.node }
        }
      }
    }
  }
  close() {
    this.host.remove()
  }

  index(pos) {
    return lowerBound(this.blocks, pos + 1) - 1
  }
  /** האלמנט בעותק של הצומת שבמקום pos */
  dom(pos) {
    const i = this.index(pos)
    if (i < this.first) return null
    this.load(i)
    return this.map.get(this.view.nodeDOM(pos)) || null
  }
  /** הבלוק שלפני dom, בלי גבולות עמוד */
  before(dom) {
    const prevBlock = this.previous.get(dom)
    if (prevBlock !== undefined) return prevBlock
    let prev = dom.previousElementSibling
    while (prev?.classList.contains('pw-w')) prev = prev.previousElementSibling
    return prev
  }
  coords(pos) {
    this.load(this.index(pos))
    return this.view.constructor.prototype.coordsAtPos.call(this.lookup, pos, 1)
  }

  /** מיקום על המסך -> הגובה שהתוכן תופס בעמוד: בתוך טורים – חלקי מספר הטורים */
  Y(v) {
    let i = this.runs.length - 1
    while (i > 0 && v < this.runs[i].top - 0.5) i--
    const run = this.runs[i]
    return run ? run.base + (v - run.top) / this.ratio / run.n : 0
  }

  load(i) {
    if (i < this.next) return
    let chars = 0
    while (this.next < this.blocks.length && (this.next <= i || chars < CHUNK)) {
      const b = this.blocks[this.next++]
      const live = this.view.nodeDOM(b.pos)
      chars += b.size
      if (!(live instanceof HTMLElement)) continue
      const copy = this.copy(live)
      copy.classList.remove('pw-span', 'pw-own')
      if (b.c > 1) Object.assign(copy.style, { columnCount: 'auto', columnRule: 'none' })
      this.runFor(b).append(copy)
      this.previous.set(copy, this.lastBlock)
      this.lastBlock = copy
    }
    this.place()
  }
  runFor(b) {
    const last = this.runs[this.runs.length - 1],
      own = b.c > 1 && b.c !== this.info.n
    // בלוק עם מספר טורים משלו מתאזן לבדו
    if (last && last.c === b.c && !own) return last.el
    const run = this.view.dom.cloneNode(false)
    for (const a of ['contenteditable', 'id', 'style']) run.removeAttribute(a)
    const gap = own ? b.ownGap : this.info.gap
    run.style.width = this.colWidth(b.c, gap * MM) + 'px'
    this.host.append(run)
    // בטורים שמתמלאים לפי הסדר כל טור נמדד בגובה האמיתי שלו (fillcols.js)
    this.runs.push({ el: run, c: b.c, n: this.info.fill && !own ? 1 : b.c, top: null, base: 0 })
    return run
  }
  // הדפדפן מעגל את רוחב הטור כלפי מטה ל־1/64 פיקסל על המסך; רוחב אחר, ולו מעט, שובר שורות אחרת
  colWidth(n, gap) {
    if (n < 2) return this.width
    const unit = 64 * this.ratio
    return (Math.floor(((this.width - (n - 1) * gap) / n) * unit + 0.01) + 0.02) / unit
  }
  // הגובה שתופס כל רצף, אחרי שהרצף שלפניו הושלם
  place() {
    for (let i = this.placed; i < this.runs.length; i++) {
      const run = this.runs[i]
      const box = run.el.getBoundingClientRect(),
        prev = this.runs[i - 1]
      run.top = box.top
      if (!prev) continue
      const height = prev.el.getBoundingClientRect().height / this.ratio,
        // הרווח שאחרי הבלוק האחרון נמצא מתחת לטורים ולא מתחלק ביניהם
        after = prev.n > 1 ? parseFloat(getComputedStyle(prev.el.lastElementChild).marginBottom) || 0 : 0
      run.base = prev.base + (height - after) / prev.n + after
    }
    this.placed = this.runs.length
  }

  imageSize(node) {
    if (!node.complete) this.pw.imagesWait = true
    if (!node.getClientRects().length) {
      // בכתיבה בחיבור גדול עמודים רחוקים מוסתרים (near.js)
      const known = imageSizes.get(node)
      if (known) return known
      this.pw.near.release()
    }
    const { width, height } = getComputedStyle(node),
      size = { width, height }
    imageSizes.set(node, size)
    return size
  }
  copy(node) {
    if (
      node.nodeType === 1 &&
      (node.classList.contains('pw-w') || node.matches('.pw-cspc, .pw-cb, .pw-c0, .pw-cspan'))
    ) {
      // מקום ריק, כדי שמספרי הצמתים בפסקה יישארו כמו בדפי הכתיבה
      const hole = el('span', { class: 'pw-w', hidden: true })
      hole.style.setProperty('display', 'none', 'important')
      this.map.set(node, hole)
      return hole
    }
    const c = node.cloneNode(false)
    this.map.set(node, c)
    if (node.pmViewDesc) c.pmViewDesc = node.pmViewDesc
    if (node.nodeName === 'IMG') {
      // עותק של תמונה עוד לא נטען, ולכן הגודל שלו נקבע מראש
      Object.assign(c.style, this.imageSize(node))
    }
    for (let k = node.firstChild; k; k = k.nextSibling) c.append(this.copy(k))
    return c
  }
}
