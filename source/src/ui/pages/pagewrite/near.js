// @ts-check
// כתיבה בחיבור גדול בטורים. כל דפי הכתיבה הם מיכל טורים אחד, והדפדפן מסדר את כולו מחדש בכל אות (cols.js). לכן בזמן
// הכתיבה רק העמודים שליד המסך נמצאים בסידור, והאחרים מוסתרים ובמקומם ריפוד באותו גובה: מה שעל המסך ופס הגלילה לא זזים.
// גלילה או קפיצה מזיזות את החלון. מה שצריך את כל העמודים (הדפסה, יישור טורים, עימוד מלא) קורא קודם ל־release().
// החלוקה לעמודים לא תלויה בזה: היא נמדדת בעותק בצד (colflow.js), וגובה של עמוד תלוי רק במה שבתוכו.
import { el } from '../../../util.js'
import { docState } from '../../../ctx/doc.js'
import { events } from '../../../ctx/events.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { sideMeasure } from './colflow.js'
import { lowerBound, pwKey } from './shared.js'

const MANY_PAGES = 40, // בחיבור קצר יותר כל הסידור מהיר
  AROUND = 6, // עמודים לכל צד של המסך
  PART = 32 // עמודים שנמדדים יחד אחרי עימוד
const SEL = '.pw-cols>.ProseMirror'

/** מקש שמשנה את הטקסט @param {KeyboardEvent} e */
const writes = e =>
  !e.ctrlKey && !e.metaKey && !e.altKey && (e.key.length === 1 || ['Backspace', 'Delete', 'Enter'].includes(e.key))

/** @param {HTMLElement} style @param {string} css */
const put = (style, css) => {
  if (style.textContent !== css) style.textContent = css
}

export class NearPages {
  /** @param {any} pw PageWrite */
  constructor(pw) {
    this.pw = pw
    this.on = false
    /** מראש העמוד עד ראש העמוד הבא, לפי זהות העמוד, בלי הזום @type {Map<number, number>} */
    this.span = new Map()
    /** @type {number[]} */
    this.tops = []
    this.from = this.to = this.first = this.end = this.tail = 0
    /** @type {number[]} */
    this.extra = []
    /** @type {number[]} */
    this.coming = []
    // בנפרד: שינוי של הריפוד לבדו לא בודק שוב אילו ילדים מוסתרים
    this.style = el('style', { id: 'pw-near-css' })
    this.room = el('style', { id: 'pw-near-room-css' })
    document.head.append(this.style, this.room)
    const pane = pw.ws.editorPane
    pw.paper.addEventListener('keydown', e => this.key(e), true)
    pane.addEventListener('scroll', () => this.follow(), { passive: true })
    events.on('selection', () => this.on && this.hold())
    window.addEventListener('beforeprint', () => this.release())
    // בגרירה הבחירה נמשכת מהמקום שבו התחילה, ולכן הוא נשאר בסידור
    pane.addEventListener('pointerdown', () => (this.held = true), true)
    window.addEventListener('pointerup', () => (this.held = false), true)
  }

  /** @param {KeyboardEvent} e */
  key(e) {
    // הדפדפן מעביר את הסמן לקצה של מה שבסידור
    if (this.on && (e.ctrlKey || e.metaKey) && ['Home', 'End'].includes(e.key)) return this.release()
    if (!this.on && writes(e)) this.start()
  }

  // מה שנמדד או מצויר לפי מקומות בכל העמודים, ולא רק בעמודים שהשתנו, נשאר בסידור המלא
  get fits() {
    const { pw } = this,
      info = pw.colInfo,
      dom = docState.view?.dom
    return (
      pw.active &&
      !!info &&
      !info.fill &&
      sideMeasure() &&
      pw.pages.length >= MANY_PAGES &&
      !pw.needFull &&
      !pw.sheets &&
      !pw.raised &&
      !pw.pages.some(pg => pg.endList?.length) &&
      pw.margin.childElementCount < 2 &&
      // בתבנית "דפי הכתיבה" החלונית בונה את הגיליונות שלה מדפי הכתיבה אחרי כל עימוד
      !(userPrefs.prefs.view === 'split' && pw.ws.pv?.sheets.count) &&
      !docState.view.composing &&
      !dom.querySelector('img, table, [data-mirror]')
    )
  }

  /** לפני השינוי: המקומות של כל העמודים ידועים, וקריאה שלהם לא מסדרת כלום */
  start() {
    if (!this.fits) return
    const { pw } = this,
      ratio = pw.ratio(),
      top0 = pw.paper.getBoundingClientRect().top,
      tops = pw.pages.map((_, k) => (pw.pageTop(k) - top0) / ratio)
    if (tops.some((t, k) => !Number.isFinite(t) || (k && t <= tops[k - 1]))) return
    this.ratio = ratio
    this.span.clear()
    pw.pages.forEach((pg, k) => k + 1 < tops.length && this.span.set(pg.uid, tops[k + 1] - tops[k]))
    this.tops = tops
    const dom = docState.view.dom,
      box = dom.getBoundingClientRect(),
      cs = getComputedStyle(dom)
    this.tail = (box.bottom - top0) / ratio - tops[tops.length - 1]
    this.pad = [parseFloat(cs.paddingTop) || 0, parseFloat(cs.paddingBottom) || 0]
    this.dom = dom
    this.on = true
    const [a, b] = this.seen()
    this.show(a - AROUND, b + AROUND)
  }

  /** כל העמודים חוזרים לסידור */
  release() {
    if (!this.on) return
    this.on = false
    this.style.textContent = this.room.textContent = ''
    this.pw.ws.editorPane.style.overflowAnchor = ''
  }

  /** ראש העמוד על המסך, גם כשהוא מוסתר @param {number} k */
  top(k) {
    return this.pw.paper.getBoundingClientRect().top + this.tops[k] * this.ratio
  }

  /** העמודים שעל המסך, הראשון והאחרון */
  seen() {
    const pane = this.pw.ws.editorPane.getBoundingClientRect(),
      top0 = this.pw.paper.getBoundingClientRect().top,
      at = y => {
        let k = this.tops.length - 1
        while (k > 0 && this.tops[k] > (y - top0) / this.ratio) k--
        return k
      }
    return [at(pane.top), at(pane.bottom)]
  }

  follow() {
    if (!this.on) return
    const [a, b] = this.seen()
    if (a > this.from + 1 && b < this.to - 1) return
    if ((a <= this.from + 1 && this.from > 0) || (b >= this.to - 1 && this.to < this.tops.length - 1))
      this.show(
        this.held ? Math.min(this.from, a - AROUND) : a - AROUND,
        this.held ? Math.max(this.to, b + AROUND) : b + AROUND
      )
  }

  /** לפני גלילה אל מקום בחיבור @param {number} pos */
  reveal(pos) {
    if (!this.on) return
    const { view } = docState,
      breaks = pwKey
        .getState(view.state)
        .set.find(undefined, undefined, spec => spec.pwUid != null)
        .map(d => ({ pos: d.from }))
        .sort((x, y) => x.pos - y.pos),
      k = Math.min(this.tops.length - 1, lowerBound(breaks, pos + 1))
    if (k <= this.from || k >= this.to) this.show(k - AROUND, k + AROUND)
  }

  /** הילד של העורך שבו נגמר העמוד @param {number} k */
  childAt(k) {
    let node = this.pw.pageEls.get(this.pw.pages[k].uid)?.el
    while (node && node.parentElement !== this.dom) node = node.parentElement
    return node ? Array.prototype.indexOf.call(this.dom.children, node) : -1
  }

  /** הילדים של העורך שבהם קצות הבחירה; null כשהם בין פסקאות (למשל בחירת הכול) */
  ends() {
    const { $anchor, $head } = docState.view.state.selection
    return this.children([$anchor, $head])
  }
  /** @param {any[]} places */
  children(places) {
    const { view } = docState
    if (places.some($pos => !$pos.depth)) return null
    return places.map($pos => {
      const dom = view.nodeDOM($pos.before(1))
      return dom ? Array.prototype.indexOf.call(this.dom.children, dom) : 0
    })
  }
  /** לפני שהעורך מעביר את הסמן: הפסקה שאליה הוא עובר חוזרת לסידור קודם @param {any} tr */
  expect(tr) {
    if (!this.on || !(tr.selectionSet || tr.docChanged)) return
    const { doc } = docState.view.state,
      back = tr.mapping.invert(),
      { anchor, head } = tr.selection,
      ends = this.children([anchor, head].map(pos => doc.resolve(back.map(pos))))
    if (!ends) return this.release()
    if (ends.every(i => this.shows(i))) return
    this.coming = ends
    this.show(this.from, this.to)
    this.coming = []
  }
  /** @param {number} i ילד של העורך */
  shows(i) {
    return (i >= this.first && i <= this.end) || this.extra.includes(i)
  }
  /** הבחירה עברה למקום שאינו בסידור */
  hold() {
    const ends = this.ends()
    if (!ends) return this.release()
    if (!ends.every(i => this.shows(i))) this.show(this.from, this.to)
  }

  /** רק העמודים a עד b נשארים בסידור, כל אחד במקומו @param {number} a @param {number} b
   *  @param {boolean} [rough] רק כדי למדוד את העמודים עצמם */
  show(a, b, rough = false) {
    const { pages } = this.pw,
      last = pages.length - 1
    a = Math.max(0, a)
    b = Math.min(last, b)
    if (docState.view?.dom !== this.dom || this.pw.ratio() !== this.ratio) return this.release()
    const first = a ? this.childAt(a - 1) : 0,
      end = b < last ? this.childAt(b) : this.dom.children.length - 1,
      ends = this.ends()
    if (first < 0 || end < 0 || !ends) return this.release()
    this.from = a
    this.to = b
    this.first = first
    this.end = end
    // סמן בטקסט שאינו בסידור: הדפדפן מחפש לו מקום אות אחר אות, וזה נמשך שניות. הפסקה שלו נשארת, מחוץ למסך
    this.extra = [...new Set([...ends, ...this.coming])].filter(i => i < first || i > end)
    const not = this.extra.map(i => `:not(:nth-child(${i + 1}))`).join('')
    const hide = first || end < this.dom.children.length - 1,
      far = [first && `${SEL}>:nth-child(-n+${first})${not}`, `${SEL}>:nth-child(n+${end + 2})${not}`]
    // ביחד עם ההסתרה: לבדו השינוי הזה מסדר את כל החיבור מחדש
    this.pw.ws.editorPane.style.overflowAnchor = 'none'
    put(this.style, hide ? far.filter(Boolean).join() + '{display:none!important}' : '')
    const write = (above, below) =>
      put(
        this.room,
        `${SEL}{padding-top:${this.pad[0] + above}px!important;padding-bottom:${this.pad[1] + below}px!important}`
      )
    // קודם בערך, ואז לפי המקום שיצא
    let above = a ? this.tops[a - 1] : 0
    write(above, this.tops[last] + this.tail - (b < last ? this.tops[b + 1] : this.tops[last] + this.tail))
    if (rough) return
    const top0 = this.pw.paper.getBoundingClientRect().top
    if (a) {
      const gap = this.pw.pageEls.get(pages[a - 1].uid).gap.getBoundingClientRect().bottom
      above += this.tops[a] - (gap - top0) / this.ratio
    }
    const was = parseFloat(getComputedStyle(this.dom).paddingBottom) - this.pad[1],
      bottom = (this.dom.getBoundingClientRect().bottom - top0) / this.ratio + above - (a ? this.tops[a - 1] : 0) - was
    // העמוד שלפני החלון יכול לצאת גבוה ממה שיש מעליו, והריפוד אינו יכול להיות שלילי
    if (this.pad[0] + above < 0) return this.release()
    write(above, Math.max(0, this.tops[last] + this.tail - bottom))
  }

  /** אחרי עימוד: העמודים שצריך למדוד, בקבוצות שכל אחת מהן בסידור בזמן שקוראים את המידות שלה
   *  @param {any[]} pages @param {(page: any) => boolean} changed @param {(from: number, to: number) => void} read */
  each(pages, changed, read) {
    if (!this.on) return read(0, pages.length - 1)
    this.place(pages)
    const first = pages.findIndex(changed)
    let last = pages.length - 1
    while (last > first && !changed(pages[last])) last--
    if (first < 0) return
    if (first >= this.from && last <= this.to) {
      this.show(this.from, this.to, true)
      return this.on ? read(first, last) : read(0, pages.length - 1)
    }
    for (let k = first; k <= last; k++) {
      if (!changed(pages[k])) continue
      const to = Math.min(pages.length - 1, k + PART - 1)
      this.show(k, to, true)
      // הסידור המלא חזר: קוראים הכול
      if (!this.on) return read(0, pages.length - 1)
      read(k, to)
      k = to
    }
  }

  /** המקומות לפי הגבהים הידועים. עמוד חדש עוד לא נמדד, וגובהו כמו של האחרים @param {any[]} pages */
  place(pages) {
    const usual = this.span.values().next().value || 0
    let top = this.tops[0]
    this.tops = pages.map(pg => {
      const at = top
      top += this.span.get(pg.uid) ?? usual
      return at
    })
  }

  /** סוף העימוד: הגבהים החדשים, והחלון חוזר למסך @param {any[]} pages @param {Map<number, number>} spans */
  settle(pages, spans) {
    if (!this.on) return
    const live = new Set(pages.map(pg => pg.uid))
    for (const uid of this.span.keys()) if (!live.has(uid)) this.span.delete(uid)
    for (const [uid, h] of spans) this.span.set(uid, h)
    this.place(pages)
    if (pages.length < MANY_PAGES / 2) return this.release()
    const [a, b] = this.seen()
    this.show(a - AROUND, b + AROUND)
  }
}
