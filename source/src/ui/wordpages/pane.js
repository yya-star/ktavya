// @ts-check
// התבנית "Word" בחלונית העימוד: העמודים ש־Word יראה אחרי ייצוא החיבור, מחושבים במנוע של "עמודי Word".
// הבחירה שייכת ללשונית הפתוחה ולא נכתבת בחיבור, ולכן התבנית של החיבור לא משתנה. ההדפסה הולכת אחרי הבחירה (print.js).
import { docState } from '../../ctx/doc.js'
import { events } from '../../ctx/events.js'
import { services } from '../../ctx/services.js'
import { wordKind } from '../../doc/notenumbers.js'
import { exportDOCX } from '../../io/export.js'
import { prepareImages } from '../../io/export/pictureraster.js'
import { el } from '../../util.js'
import { PageEngine, source } from './engine.js'

export const WORD_TPL = '__word'
export const WORD_TPL_NAME = 'Word'
const PX = 96 / 72
// הייצוא עוצר את הכתיבה, ולכן במסמך גדול מחכים להפסקה ארוכה יותר
const REST = 400,
  REST_TIMES = 8

/** לשוניות שמוצגות בתבנית "Word" @type {WeakSet<object>} */
const chosen = new WeakSet()

export const wordPaneOffered = (meta = docState.meta) => !!meta && !meta.word && !meta.leaflet && source.ready()
export const wordPaneOn = () => wordPaneOffered() && chosen.has(docState.tab)
/** @param {boolean} on */
export function setWordPane(on) {
  if (!docState.tab) return
  if (on) chosen.add(docState.tab)
  else chosen.delete(docState.tab)
  events.emit('word-pane')
}

/** כמו ברירת המחדל של הייצוא ל־Word. מה שמוסתר בעימוד מוסתר גם כאן @param {any} meta */
function noteModes(meta) {
  const profile = meta.profiles?.find(p => p.id === meta.profile)?.hide || [],
    hidden = meta.layout.sections.filter(s => s.position === 'hidden' || profile.includes(s.id)).flatMap(s => s.systems)
  return Object.fromEntries(meta.systems.map(s => [s.id, hidden.includes(s.id) ? 'omit' : wordKind(meta, s)]))
}

/** החיבור כקובץ Word, כמו שהוא מוצג כאן ומודפס @param {any} doc @param {any} meta */
export async function paneDocx(doc, meta) {
  await prepareImages(doc)
  return new Uint8Array(await exportDOCX(doc, meta, { modes: noteModes(meta) }).blob.arrayBuffer())
}

export class WordPane {
  /** @param {HTMLElement} pane @param {HTMLElement} wrap @param {() => void} placed אחרי שנוספו עמודים (גודל לפי הזום) */
  constructor(pane, wrap, placed) {
    this.pane = pane
    this.wrap = wrap
    this.placed = placed
    /** @type {PageEngine | null} */
    this.engine = null
    /** @type {HTMLElement[]} */
    this.shells = []
    this.zoom = 1
    this.cost = 0
    /** @type {{ doc: any, meta: string } | null} */
    this.shown = null
    pane.addEventListener('scroll', () => this.paintSoon(), { passive: true })
    new ResizeObserver(() => this.paintSoon()).observe(wrap)
  }
  get count() {
    return this.shells.length
  }

  /** אחרי הפסקה בכתיבה. ההמתנה לפי הזמן שהייצוא האחרון ארך @param {() => void} run */
  soon(run) {
    clearTimeout(this.timer)
    this.timer = setTimeout(run, Math.max(REST, this.cost * REST_TIMES))
  }

  /** מציג את העמודים ואת מספרם. כשהמנוע לא מצליח, חוזרים לתבנית של החיבור
   *  @param {HTMLElement} info @param {HTMLInputElement} pageInput @returns {Promise<boolean>} */
  async show(info, pageInput) {
    try {
      if (!(await this.update())) return false
    } catch (e) {
      console.error(e)
      services.logError?.(e, 'wordpane')
      setWordPane(false)
      services.toast('אי אפשר להציג את החיבור הזה בתבנית "Word". מוצגת התבנית של החיבור.')
      return false
    }
    pageInput.max = String(this.count)
    info.textContent = this.count + ' עמ׳'
    info.title = this.count + ' עמודים, כמו שהחיבור ייראה ב־Word. כך הוא גם יודפס'
    return true
  }

  /** העמודים של החיבור כפי שהוא עכשיו. מחזיר false כשהוא השתנה או נסגר באמצע */
  async update() {
    const { tab } = docState,
      doc = docState.view.state.doc,
      meta = JSON.stringify(tab.meta)
    if (this.shown?.doc === doc && this.shown.meta === meta && this.shells[0]?.isConnected) return true
    const still = () => docState.tab === tab && docState.view.state.doc === doc && wordPaneOn()
    if (!this.engine) {
      this.engine = new PageEngine()
      await this.engine.start()
    }
    const engine = this.engine
    await prepareImages(doc)
    if (!still()) return false
    const began = performance.now(),
      { blob } = exportDOCX(doc, tab.meta, { modes: noteModes(tab.meta) })
    this.cost = performance.now() - began
    const sizes = await engine.show(new Uint8Array(await blob.arrayBuffer()))
    if (!still()) return false
    this.place(sizes)
    this.shown = { doc, meta }
    return true
  }

  /** @param {Float32Array} sizes רוחב, גובה ומספר של כל עמוד */
  place(sizes) {
    const scroll = this.pane.scrollTop,
      count = sizes.length / 3
    // החלונית הציגה בינתיים תבנית אחרת
    if (!this.shells[0]?.isConnected) this.shells = []
    while (this.shells.length > count) this.shells.pop()?.remove()
    for (let i = 0; i < count; i++) {
      const shell = (this.shells[i] ||= el(
        'div',
        { class: 'sheet-shell pl-shell wp-shell', 'data-page': String(i) },
        el('div', { class: 'page-num-tag', style: { right: '0' } }, 'עמ׳ ' + (i + 1))
      ))
      shell.dataset.w = String(sizes[3 * i] * PX)
      shell.dataset.h = String(sizes[3 * i + 1] * PX)
      shell.dataset.stale = '1'
    }
    if (this.wrap.childNodes.length !== count || this.wrap.firstChild !== this.shells[0])
      this.wrap.replaceChildren(...this.shells)
    this.placed()
    this.pane.scrollTop = scroll
    this.paintSoon()
  }

  paintSoon() {
    this.painting ||= requestAnimationFrame(() => {
      void this.paint()
        .catch(e => this.engine && console.error(e))
        .finally(() => (this.painting = 0))
    })
  }
  /** רק העמודים שעל המסך ולידו מצוירים, בחדות של הזום הנוכחי */
  async paint() {
    for (let shell = this.nextToPaint(); shell && this.engine; shell = this.nextToPaint()) {
      const scale = this.pixels(shell)
      delete shell.dataset.stale
      shell.dataset.scale = String(scale)
      const [r] = await this.engine.run([['draw', this.shells.indexOf(shell), scale]])
      if (!r || !shell.isConnected) continue
      const canvas = el('canvas', { width: r.width, height: r.height })
      canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.pixels), r.width), 0, 0)
      shell.querySelector('canvas')?.remove()
      shell.prepend(canvas)
    }
  }
  /** @param {HTMLElement} shell */
  pixels(shell) {
    return (shell.clientWidth / (Number(shell.dataset.w) / PX)) * (window.devicePixelRatio || 1)
  }
  nextToPaint() {
    const view = this.pane.getBoundingClientRect(),
      room = view.height
    if (!room || !this.shells[0]?.isConnected) return null
    let next = null
    for (const shell of this.shells) {
      const r = shell.getBoundingClientRect()
      if (r.bottom < view.top - room || r.top > view.bottom + room) {
        shell.querySelector('canvas')?.remove()
        shell.dataset.stale = '1'
      } else if (r.width && (shell.dataset.stale || Number(shell.dataset.scale) !== this.pixels(shell))) next ||= shell
    }
    return next
  }

  /** חזרה לתבנית אחרת. המנוע והעמודים משתחררים מהזיכרון */
  close() {
    clearTimeout(this.timer)
    this.engine?.stop()
    this.engine = this.shown = null
    // מנוע הספר הקודם משאיר במקומם עמודים שכבר בחלונית, ואסור שימצא שם את אלה
    for (const shell of this.shells) shell.remove()
    this.shells = []
  }
}
