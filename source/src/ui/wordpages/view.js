// @ts-check
// "עמודי Word": כותבים על עמודים שמנוע העמודים של WordCraft מחשב ומצייר, כמו ש־Word מחלק אותם.
// איך זה עובד: העורך הרגיל מחזיק את הטקסט ומקבל את ההקלדה, אבל מוסתר מחוץ למסך, כמו ב"כתיבה על הדף" (ui/pages/onpage.js).
// המנוע מקבל את המסמך כקובץ docx, באותה כתיבה של השמירה, ומחזיר עמודים ומקומות. שום דבר לא חוזר ממנו למסמך חוץ ממקום הסמן.
import { NodeSelection, TextSelection } from 'prosemirror-state'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { runCommand } from '../../commands.js'
import { events } from '../../ctx/events.js'
import { el } from '../../util.js'
import { writeWordDocx } from '../../word/wordmode.js'
import { shownDoc } from '../../editor/track/display.js'
import { goInNote } from '../pages/innote.js'
import { PageEngine } from './engine.js'
import { fontsIn } from './fontnames.js'
import { Places, spotsOf } from './places.js'
import { PageObjects } from './objects.js'
import { plainEdit, toEngine } from './quickedit.js'

const KEYS = ['ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']
const PX = 96 / 72,
  GAP = 16,
  PAGE_STEP = 0.85,
  DRAG_STEP = 30
// אחרי הקלדה מהירה המסמך נכתב שוב במלואו, כשהכותב עוצר. במסמך גדול מחכים יותר
const SETTLE = 1500,
  SETTLE_TIMES = 12,
  NOTE_REST = 250
// מסמך שיש בו יותר מ־LONG פסקאות: קודם מוצגים העמודים של FIRST הראשונות
const LONG = 600,
  FIRST = 60

/** @typedef {import('prosemirror-model').Node} PMNode */
/** @typedef {{ path: number[], off: number }} Spot */

export class WordPages {
  /** @param {{ el: HTMLElement, editorPane: HTMLElement }} ws @param {(error: unknown) => void} failed */
  constructor(ws, failed) {
    this.failed = failed
    this.engine = new PageEngine()
    this.caret = el('div', { class: 'op-caret' })
    this.layer = el('div', { class: 'op-layer', 'aria-hidden': 'true' }, this.caret)
    this.sheets = el('div', { class: 'wp-sheets' }, this.layer)
    this.pane = el('div', { class: 'wp-pane', role: 'document', 'aria-label': 'עמודי Word' }, this.sheets)
    ws.editorPane.before(this.pane)
    /** edition: גרסת העמוד. עמוד שצויר בגרסה קודמת מצויר שוב
     *  @type {{ w: number, h: number, number: number, top: number, sheet: HTMLElement, drawn: string, edition: number }[]} */
    this.pages = []
    this.edition = 0
    /** @type {Places | null} */
    this.places = null
    /** השינויים מאז המסמך שהעמודים מציגים @type {import('prosemirror-transform').StepMap[]} */
    this.since = []
    /** @type {{ tr: import('prosemirror-state').Transaction, edit: import('./quickedit.js').Edit }[]} */
    this.edits = []
    this.whole = true
    this.wrote = 0
    /** @type {{ anchor: number } | null} */
    this.drag = null
    /** @type {number | null} */
    this.goal = null
    /** הכפתור של העכבר לחוץ */
    this.pressed = false
    this.objects = new PageObjects(this)
    this.near = 0
    this.follow = true
    /** העורך שהסמן שלו צויר לאחרונה @type {any} */
    this.seen = null
    /** לחיצות ומקשי תנועה ממתינים לתשובת המנוע, זה אחר זה */
    this.turns = Promise.resolve()
    this.pending = 0
    /** @type {KeyboardEvent[]} */
    this.held = []
    this.off = []
    this.listen()
  }

  /** @param {EventTarget} on @param {string} type @param {(e: any) => void} fn @param {any} [opts] */
  hear(on, type, fn, opts) {
    on.addEventListener(type, fn, opts)
    this.off.push(() => on.removeEventListener(type, fn, opts))
  }
  listen() {
    const tab = docState.tab
    this.off.push(
      events.on('doc', tr => docState.tab === tab && this.changed(tr)),
      events.on('meta', () => this.redo()),
      events.on('selection', from => {
        // חזרה לחלון ממקדת שוב את אותו עורך, והסמן לא זז: העמודים נשארים במקום שגללו אליו
        if (from !== 'focus' || this.seen !== docState.activeView()) this.follow = true
        this.drawSoon()
      })
    )
    this.hear(this.pane, 'mousedown', e => this.down(e))
    this.hear(this.pane, 'contextmenu', e => this.menu(e))
    this.hear(this.pane, 'scroll', () => this.paintSoon(), { passive: true })
    this.hear(window, 'mousemove', e => this.move(e))
    this.hear(window, 'mouseup', () => {
      this.drag = null
      this.pressed = false
    })
    this.hear(window, 'focus', () => this.drawSoon())
    this.hear(window, 'keydown', e => this.hold(e), true)
    this.hear(document, 'keydown', e => this.key(e))
    this.size = new ResizeObserver(() => this.place())
    this.size.observe(this.pane)
  }

  async open() {
    await this.engine.start()
    await this.update()
  }
  close() {
    this.closed = true
    clearTimeout(this.settle)
    clearTimeout(this.rest)
    for (const off of this.off) off()
    this.size?.disconnect()
    this.engine.stop()
    this.pane.remove()
  }

  // ---------- מהמסמך לעמודים ----------
  /** @param {any} tr */
  changed(tr) {
    if (!tr?.docChanged) return
    this.follow = true
    this.since.push(...tr.mapping.maps)
    const edit = this.whole ? null : plainEdit(tr)
    if (edit) {
      this.edits.push({ tr, edit })
      void this.update()
    } else if (docState.activeInner) {
      // כותבים בחלון ההערה ורואים שם כל אות מיד. העמוד שמאחוריו מתעדכן כשהכותב עוצר
      this.stale()
      clearTimeout(this.rest)
      this.rest = setTimeout(() => this.update(), Math.max(NOTE_REST, this.wrote * 2))
    } else this.redo()
  }
  stale() {
    this.whole = true
    this.edits = []
  }
  redo() {
    this.stale()
    void this.update()
  }

  get waiting() {
    return this.whole || this.edits.length > 0
  }
  /** עדכון אחד בכל רגע. מה שהשתנה בינתיים נכנס לעדכון הבא */
  update() {
    this.working ||= this.work()
      .catch(e => !this.closed && this.failed(e))
      .finally(() => (this.working = null))
    return this.working
  }
  async work() {
    // שינויים שבאים ביחד (הדבקה, החלפת הכול) – עדכון אחד. אות אחת לא ממתינה
    await (this.whole ? new Promise(requestAnimationFrame) : null)
    while (!this.closed && this.waiting) {
      await (this.whole ? this.takeAll() : this.takeEdits())
      if (!this.whole) await this.draw()
    }
  }

  async takeAll() {
    const { tab } = docState,
      doc = docState.view.state.doc,
      count = this.since.length,
      began = performance.now()
    this.whole = false
    clearTimeout(this.settle)
    const { bytes } = await writeWordDocx(shownDoc(doc), tab.meta, tab.wordPkg, { quick: true })
    this.wrote = performance.now() - began
    if (this.closed) return
    await this.engine.addFonts(await fontsIn(bytes))
    await this.engine.run([['open', bytes]])
    if (!this.pages.length && doc.childCount > LONG) await this.showFirst()
    if (this.closed) return
    let [sizes, paras, missing] = await this.engine.run([['layout'], ['paragraphs'], ['missing'], ['changed']])
    if (await this.engine.addFonts(missing)) [sizes] = await this.engine.run([['layout']])
    if (this.closed) return
    this.places = new Places(doc, paras)
    this.since = this.since.slice(count)
    this.show(sizes)
  }

  /** פתיחה של ספר: העמודים הראשונים מצוירים מיד, לפני העימוד של כולו. הגופנים שחסרים בו נמצאים כבר כאן, כדי שלא לעמד
   * אותו פעמיים */
  async showFirst() {
    let [sizes, missing] = await this.engine.run([['begin', FIRST], ['missing']])
    if (await this.engine.addFonts(missing)) [sizes] = await this.engine.run([['begin', FIRST]])
    if (this.closed) return
    this.show(sizes)
    await this.paint()
  }

  async takeEdits() {
    const places = this.places
    if (!places) return void (this.whole = true)
    const todo = this.edits
    this.edits = []
    this.since = this.since.slice(todo.reduce((n, { tr }) => n + tr.mapping.maps.length, 0))
    const calls = []
    for (const { tr, edit } of todo) {
      const call = toEngine(places, edit, tr.doc)
      if (!call) return void (this.whole = true)
      calls.push(call)
    }
    // העמוד שכותבים בו מצויר באותה בקשה, כדי שהאות לא תחכה לעוד הלוך ושוב
    const near = this.near,
      scale = this.pixels,
      seen = this.pages[near]?.drawn
    const out = await this.engine.run([...calls, ['layout'], ['changed'], ...(seen ? [['draw', near, scale]] : [])])
    if (this.closed) return
    const drawn = seen ? out.pop() : null,
      changed = out.pop(),
      sizes = out.pop()
    if (out.includes(false)) return void (this.whole = true)
    this.show(sizes, changed)
    if (drawn && scale === this.pixels) this.put(near, drawn)
    clearTimeout(this.settle)
    this.settle = setTimeout(() => this.redo(), Math.max(SETTLE, this.wrote * SETTLE_TIMES))
  }

  /** @param {Float32Array} sizes רוחב, גובה ומספר של כל עמוד @param {Uint32Array | null} [changed] העמודים שהשתנו, או כולם */
  show(sizes, changed = null) {
    this.edition++
    if (changed) {
      for (const i of changed) this.pages[i].edition = this.edition
      return this.paintSoon()
    }
    const count = sizes.length / 3
    while (this.pages.length > count) this.pages.pop()?.sheet.remove()
    for (let i = 0; i < count; i++) {
      const size = { w: sizes[3 * i], h: sizes[3 * i + 1], number: sizes[3 * i + 2], edition: this.edition }
      if (this.pages[i]) Object.assign(this.pages[i], size)
      else {
        const sheet = el('div', { class: 'wp-sheet' })
        this.pages.push({ ...size, top: 0, sheet, drawn: '' })
        this.layer.before(sheet)
      }
    }
    this.place()
    events.emit('word-pages', count)
  }

  // ---------- העמודים על המסך ----------
  get zoom() {
    const p = userPrefs.prefs,
      widest = Math.max(1, ...this.pages.map(x => x.w)) * PX,
      fit = (this.pane.clientWidth - 2 * GAP) / widest
    return p.zoomFit === 'width' ? Math.max(0.2, fit) : Math.max(0.2, p.zoom || 1)
  }
  place() {
    const zoom = this.zoom * PX,
      wide = Math.max(0, ...this.pages.map(p => p.w)) * zoom
    let top = GAP
    for (const p of this.pages) {
      p.top = top
      Object.assign(p.sheet.style, {
        top: top + 'px',
        left: (wide - p.w * zoom) / 2 + 'px',
        width: p.w * zoom + 'px',
        height: p.h * zoom + 'px'
      })
      top += Math.round(p.h * zoom) + GAP
    }
    Object.assign(this.sheets.style, { width: wide + 'px', height: top + 'px' })
    this.scale = zoom
    this.paintSoon()
    this.drawSoon()
  }
  /** הזום השתנה, ונשארים באותו מקום במסמך */
  resized() {
    if (!this.pages.length || this.zoom * PX === this.scale) return
    const part = this.pane.scrollTop / this.sheets.offsetHeight
    this.place()
    this.pane.scrollTop = part * this.sheets.offsetHeight
  }
  left(/** @type {number} */ page) {
    return parseFloat(this.pages[page].sheet.style.left) || 0
  }

  paintSoon() {
    this.painting ||= requestAnimationFrame(() => {
      void this.paint()
        .catch(e => !this.closed && this.failed(e))
        .finally(() => (this.painting = 0))
    })
  }
  /** עמוד אחר עמוד, ולפני כל אחד בודקים שוב מה דחוף: הקלדה או גלילה בינתיים לא ממתינות לעמודים שכבר לא נחוצים */
  async paint() {
    for (let i = this.nextToPaint(); i != null && !this.closed; i = this.nextToPaint()) await this.paintPage(i)
  }
  /** קודם העמוד של הסמן, אחריו שאר מה שעל המסך, ובסוף עמוד אחד לכל צד */
  nextToPaint() {
    const room = this.pane.clientHeight,
      a = this.pane.scrollTop,
      z = a + room
    let best = null,
      rank = 3
    this.pages.forEach((p, i) => {
      const end = p.top + p.h * this.scale,
        seen = p.top < z && end > a
      if (!seen && (p.top > z + room || end < a - room)) {
        if (p.sheet.firstChild) p.sheet.replaceChildren()
        p.drawn = ''
        return
      }
      const r = seen ? (i === this.near ? 0 : 1) : 2
      if (p.drawn !== this.look(p) && r < rank) {
        best = i
        rank = r
      }
    })
    return rank === 2 && this.waiting ? null : best
  }
  /** מה שעמוד מצויר לפיו @param {{ edition: number }} p */
  look(p) {
    return p.edition + ' ' + this.pixels
  }
  /** נקודות מסך לכל נקודת דפוס */
  get pixels() {
    return this.scale * (window.devicePixelRatio || 1)
  }
  /** @param {number} i */
  async paintPage(i) {
    const p = this.pages[i],
      look = (p.drawn = this.look(p))
    const [r] = await this.engine.run([['draw', i, this.pixels]])
    // בינתיים העמוד יצא מהמסך, או צויר שוב
    if (r && !this.closed && this.pages[i] === p && p.drawn === look) this.put(i, r)
  }
  /** @param {number} i @param {{ width: number, height: number, pixels: Uint8Array }} r */
  put(i, r) {
    const p = this.pages[i]
    if (!p) return
    p.drawn = this.look(p)
    let canvas = /** @type {HTMLCanvasElement | null} */ (p.sheet.firstChild)
    if (!canvas) p.sheet.append((canvas = document.createElement('canvas')))
    if (canvas.width !== r.width || canvas.height !== r.height)
      Object.assign(canvas, { width: r.width, height: r.height })
    canvas
      .getContext('2d')
      ?.putImageData(
        new ImageData(new Uint8ClampedArray(/** @type {ArrayBuffer} */ (r.pixels.buffer), 0, r.pixels.length), r.width),
        0,
        0
      )
  }

  // ---------- סמן וסימון ----------
  /** מקום במסמך של עכשיו, כמקום בעמודים @param {number} pos @returns {Spot | null} */
  toPages(pos) {
    return this.places && this.places.toPages(this.since.reduceRight((at, step) => step.invert().map(at), pos))
  }
  /** @param {Spot} spot */
  toDocument(spot) {
    const pos = this.places?.toDocument(spot.path, spot.off)
    return pos == null ? null : this.since.reduce((at, step) => step.map(at), pos)
  }

  /** @param {number} pos מקום של תמונה או ציור במסמך */
  objectSpot(pos) {
    return this.places && this.places.objectSpot(this.since.reduceRight((at, step) => step.invert().map(at), pos))
  }
  /** @param {Spot} spot */
  objectAt(spot) {
    const pos = this.places?.objectAt(spot.path, spot.off)
    return pos == null ? null : this.since.reduce((at, step) => step.map(at), pos)
  }

  drawSoon() {
    this.drawing ||= requestAnimationFrame(() => {
      this.drawing = 0
      // באמצע עדכון העמודים והמסמך אינם אותו מצב; הסמן מצויר בסופו
      if (!this.working && !this.waiting) void this.draw().catch(e => !this.closed && this.failed(e))
    })
  }
  async draw() {
    if (this.closed || !this.places) return
    const { view } = docState,
      sel = view.state.selection,
      turn = (this.turn = (this.turn || 0) + 1),
      head = this.toPages(sel.head)
    if (!head) return
    await this.objects.draw(sel)
    const thing = !!this.objects.shown,
      from = sel.empty || thing ? null : this.toPages(sel.from),
      to = sel.empty || thing ? null : this.toPages(sel.to)
    /** @type {any[][]} */
    const calls = [['caret', head.path, head.off, this.near]]
    if (from && to) calls.push(['marked', from.path, from.off, to.path, to.off])
    const [c, marked] = await this.engine.run(calls)
    if (this.closed || turn !== this.turn) return
    this.layer.querySelectorAll('.op-sel').forEach(x => x.remove())
    if (marked) this.drawMarked(marked)
    const on = c && this.pages[c[0]] && view.hasFocus() && !docState.activeInner && !thing
    this.caret.style.display = on ? 'block' : 'none'
    if (!c || !this.pages[c[0]]) return
    this.near = c[0]
    const top = this.pages[c[0]].top + c[2] * this.scale,
      height = c[3] * this.scale
    Object.assign(this.caret.style, {
      left: this.left(c[0]) + c[1] * this.scale + 'px',
      top: top + 'px',
      height: height + 'px'
    })
    this.blinkAlt = !this.blinkAlt
    this.caret.classList.toggle('blink', !this.blinkAlt)
    this.caret.classList.toggle('blink2', this.blinkAlt)
    if (!this.follow) return
    this.follow = false
    if (view.hasFocus()) this.seen = view
    const seen = this.pane.scrollTop,
      room = this.pane.clientHeight
    if (top < seen + 20 || top + height > seen + room - 20) this.pane.scrollTop = top - room / 2
  }
  /** @param {Float32Array} marked */
  drawMarked(marked) {
    const a = this.pane.scrollTop - this.pane.clientHeight,
      z = this.pane.scrollTop + 2 * this.pane.clientHeight,
      found = []
    for (let i = 0; i < marked.length; i += 5) {
      const page = this.pages[marked[i]]
      if (!page) continue
      const top = page.top + marked[i + 2] * this.scale
      if (top > z || top + marked[i + 4] * this.scale < a) continue
      found.push(
        el('div', {
          class: 'op-sel',
          style: {
            left: this.left(marked[i]) + marked[i + 1] * this.scale + 'px',
            top: top + 'px',
            width: marked[i + 3] * this.scale + 'px',
            height: marked[i + 4] * this.scale + 'px'
          }
        })
      )
    }
    this.layer.append(...found)
  }

  /** העמוד שבגובה הזה, או הקרוב לפניו @param {number} y */
  pageAt(y) {
    let i = this.pages.length - 1
    while (i > 0 && this.pages[i].top > y) i--
    return i
  }

  // ---------- עכבר ----------
  /** הנקודה על העמוד שתחתיה, או על הקרוב לה @param {number} x @param {number} y @returns {[number, number, number] | null} */
  point(x, y) {
    if (!this.pages.length) return null
    const box = this.sheets.getBoundingClientRect(),
      top = y - box.top
    const i = this.pageAt(top)
    const p = this.pages[i]
    return [i, (x - box.left - this.left(i)) / this.scale, Math.min(p.h, Math.max(0, (top - p.top) / this.scale))]
  }
  /** @param {number} x @param {number} y */
  async hit(x, y) {
    const at = this.point(x, y)
    if (!at) return null
    await this.settled()
    const [spot] = await this.engine.run([['hit', ...at]])
    if (spot) this.near = at[0]
    return spot
  }
  /** העמודים מציגים את המסמך של עכשיו */
  async settled() {
    while (!this.closed && (this.working || this.waiting)) await this.update()
  }

  /** @param {MouseEvent} e */
  down(e) {
    if (e.button !== 0) return
    const box = this.pane.getBoundingClientRect()
    if (
      e.clientX > box.left + this.pane.clientLeft + this.pane.clientWidth ||
      e.clientX < box.left + this.pane.clientLeft
    )
      return // פס הגלילה
    e.preventDefault()
    const { clientX: x, clientY: y, detail, shiftKey } = e
    this.pressed = true
    this.inTurn(() => this.press(x, y, detail, shiftKey, e))
  }
  /** @param {number} x @param {number} y @param {number} clicks @param {boolean} extend @param {MouseEvent} e */
  async press(x, y, clicks, extend, e) {
    const at = this.point(x, y)
    await this.settled()
    if (at && !extend && (await this.objects.press(at, clicks, e))) return
    const part = clicks === 2 && this.marginAt(x, y)
    if (part) return void runCommand(part + '_edit')
    const spot = await this.hit(x, y)
    if (!spot) return
    if (spot.note != null) return this.openNote(spot)
    const pos = this.toDocument(spot)
    if (pos == null) return
    const { doc } = docState.view.state
    if (clicks > 1) {
      const $p = doc.resolve(pos)
      if (!$p.parent.isTextblock) return
      const [a, z] = clicks === 2 ? wordAround($p.parent, $p.parentOffset) : [0, $p.parent.content.size]
      // נוסחה היא אובייקט אחד בתוך השורה, ולחיצה כפולה בוחרת אותה
      const formula = a === z && [$p.nodeAfter, $p.nodeBefore].findIndex(n => n?.attrs.math)
      if (formula === 0) return this.select(pos, pos + 1)
      if (formula === 1) return this.select(pos - 1, pos)
      return this.select($p.start() + a, $p.start() + z)
    }
    const anchor = extend ? docState.view.state.selection.anchor : pos
    this.select(anchor, pos)
    this.drag = { anchor }
  }
  /** השוליים שלמעלה או למטה, שבהם עומדות הכותרות @param {number} x @param {number} y */
  marginAt(x, y) {
    const at = this.point(x, y)
    if (!at) return ''
    const { top, bottom } = docState.meta.layout.page,
      pt = (/** @type {number} */ mm) => (mm / 25.4) * 72
    return at[2] < pt(top) ? 'header' : at[2] > this.pages[at[0]].h - pt(bottom) ? 'footer' : ''
  }
  /** @param {MouseEvent} e */
  move(e) {
    if (!(e.buttons & 1)) this.drag = null
    if (!this.drag || this.moving) return
    const box = this.pane.getBoundingClientRect()
    if (e.clientY < box.top + 10) this.pane.scrollTop -= DRAG_STEP
    else if (e.clientY > box.bottom - 10) this.pane.scrollTop += DRAG_STEP
    this.moving = true
    this.hit(e.clientX, Math.max(box.top + 2, Math.min(box.bottom - 2, e.clientY)))
      .then(spot => {
        const pos = spot && spot.note == null ? this.toDocument(spot) : null
        if (this.drag && pos != null && docState.view.state.selection.head !== pos) this.select(this.drag.anchor, pos)
      })
      .catch(() => {})
      .finally(() => (this.moving = false))
  }
  /** לחיצה בהערה פותחת אותה לכתיבה, במקום שלחצו בו @param {{ note: number, off: number }} spot */
  openNote({ note, off }) {
    let n = 0
    /** @type {PMNode[]} */
    const found = []
    docState.view.state.doc.descendants(node => {
      if (node.type.name !== 'note') return !found.length
      if (n++ === note) found.push(node)
      return false
    })
    const [hit] = found
    if (!hit) return
    // לפני הטקסט עומדים בקובץ הציון והרווח שאחריו
    const before = 2
    void goInNote(hit.attrs.id, Math.max(0, Math.min(hit.content.size, off - before)))
  }
  /** תפריט הלחיצה הימנית הוא של העורך: הסמן עובר למקום שלחצו בו, והתפריט נפתח שם @param {MouseEvent} e */
  menu(e) {
    e.preventDefault()
    e.stopPropagation()
    const { clientX, clientY } = e
    void (async () => {
      const spot = await this.hit(clientX, clientY),
        pos = spot && spot.note == null ? this.toDocument(spot) : null
      if (pos == null) return
      const { view } = docState,
        { from, to, empty } = view.state.selection
      if (empty || pos < from || pos > to) this.select(pos, pos)
      const { node } = view.domAtPos(pos),
        on = node instanceof Element ? node : node.parentElement
      on?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX, clientY, button: 2 }))
    })().catch(() => {})
  }

  /** @param {number} anchor @param {number} head @param {number | null} [goal] */
  select(anchor, head, goal = null) {
    const { view } = docState,
      { doc, tr } = view.state
    this.goal = goal
    const a = doc.resolve(Math.min(anchor, doc.content.size)),
      h = doc.resolve(Math.min(head, doc.content.size)),
      thing = anchor === head && h.nodeAfter
    view.dispatch(
      tr.setSelection(
        thing && thing.type.name.includes('image') && NodeSelection.isSelectable(thing)
          ? NodeSelection.create(doc, h.pos)
          : a.parent.inlineContent
            ? TextSelection.between(a, h)
            : TextSelection.near(h)
      )
    )
    view.focus({ preventScroll: true })
    this.follow = true
    this.drawSoon()
  }

  /** @param {() => Promise<void>} fn */
  inTurn(fn) {
    this.pending++
    this.turns = this.turns
      .then(() => (this.closed ? undefined : fn()))
      .catch(() => {})
      .then(() => {
        if (!--this.pending) this.release()
      })
  }
  /** מקש שנלחץ לפני שהסמן הגיע למקום החדש היה נכנס במקום הישן, ולכן הוא ממתין @param {KeyboardEvent} e */
  hold(e) {
    if (!this.pending || !docState.view.hasFocus() || docState.activeInner || e.isComposing) return
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return
    e.preventDefault()
    e.stopImmediatePropagation()
    this.held.push(e)
  }
  /** מקש שאירוע מלאכותי לא מפעיל את הפעולה של הדפדפן שלו נעשה כאן */
  release() {
    while (this.held.length && !this.pending && !this.closed) {
      const e = /** @type {KeyboardEvent} */ (this.held.shift()),
        { key, code, keyCode, ctrlKey, shiftKey, altKey, metaKey } = e,
        again = { key, code, keyCode, ctrlKey, shiftKey, altKey, metaKey, bubbles: true, cancelable: true }
      if (!docState.view.dom.dispatchEvent(new KeyboardEvent('keydown', again)) || ctrlKey || altKey || metaKey)
        continue
      if (key.length === 1) document.execCommand('insertText', false, key)
      else if (key === 'Backspace') document.execCommand('delete')
      else if (key === 'Delete') document.execCommand('forwardDelete')
      else if (key === 'ArrowLeft' || key === 'ArrowRight')
        getSelection()?.modify(shiftKey ? 'extend' : 'move', key === 'ArrowLeft' ? 'left' : 'right', 'character')
    }
  }

  // ---------- תנועה לפי השורות של העמוד ----------
  /** @param {KeyboardEvent} e */
  key(e) {
    if (['Shift', 'Control', 'Alt'].includes(e.key)) return
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || !KEYS.includes(e.key)) return void (this.goal = null)
    if (e.defaultPrevented || !docState.view.hasFocus() || docState.activeInner) return
    e.preventDefault()
    const { key, shiftKey } = e
    // מקש שנלחץ אחרי הקלדה ממתין לה
    this.inTurn(() => this.go(key, shiftKey))
  }
  /** @param {string} key @param {boolean} extend */
  async go(key, extend) {
    await this.settled()
    const sel = docState.view.state.selection,
      at = this.toPages(sel.head)
    if (!at || this.closed) return
    /** @type {Spot | null} */
    let to = null
    let goal = null
    if (key === 'Home' || key === 'End') {
      const [ends] = await this.engine.run([['ends', at.path, at.off, this.near]])
      if (ends) to = { path: at.path, off: ends[key === 'Home' ? 0 : 1] }
    } else if (key === 'ArrowUp' || key === 'ArrowDown') {
      const [r] = await this.engine.run([['line', at.path, at.off, this.goal, key === 'ArrowDown', this.near]])
      if (r) {
        to = r
        goal = r.x
        this.near = r.page
      }
    } else {
      const [c] = await this.engine.run([['caret', at.path, at.off, this.near]])
      if (!c) return
      const step = this.pane.clientHeight * PAGE_STEP * (key === 'PageUp' ? -1 : 1),
        x = this.goal ?? c[1],
        y = this.pages[c[0]].top + (c[2] + c[3] / 2) * this.scale + step,
        i = this.pageAt(y)
      this.pane.scrollTop += step
      ;[to] = await this.engine.run([['hit', i, x, Math.max(0, (y - this.pages[i].top) / this.scale)]])
      if (/** @type {any} */ (to)?.note != null) return
      this.near = i
      goal = x
    }
    const pos = to && this.toDocument(to)
    if (pos != null) this.select(extend ? sel.anchor : pos, pos, goal)
  }
}

/** המילה שמקום בפסקה נמצא בה @param {PMNode} node @param {number} offset @returns {[number, number]} */
function wordAround(node, offset) {
  const { text, at } = spotsOf(node),
    letter = (/** @type {number} */ i) => /[\p{L}\p{M}\p{N}'"׳״]/u.test(text[i] || ' ')
  let a = at.findIndex(x => x >= offset)
  if (a < 0) a = text.length
  if (!letter(a) && a && letter(a - 1)) a--
  let z = a
  while (a > 0 && letter(a - 1)) a--
  while (letter(z)) z++
  return [at[a], at[Math.max(z, a)]]
}
