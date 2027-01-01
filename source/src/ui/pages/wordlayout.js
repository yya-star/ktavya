// @ts-check
// תצוגת עימוד תורני של מסמך Word פתוח, ליד העורך (docs/word-layout.md). העמודים נבנים מעותק של המסמך (word/wordlayout/copy.js),
// ושום דבר לא נכתב מכאן למסמך. נטען רק בלחיצה על הכפתור שבסרגל "מסמך Word", והכפתור קיים רק כשההעדפה wordLayout דולקת
import { TextSelection } from 'prosemirror-state'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { templateList } from '../../doc/model.js'
import { closeNote, openNoteById } from '../../editor/notes.js'
import { layoutDocument } from '../../layout/layout.js'
import { MM, el } from '../../util.js'
import { LayoutCopy, missing, recordOf } from '../../word/wordlayout/copy.js'
import { wordFacts } from '../../word/wordlayout/notestyles.js'
import { placeInSource } from '../../word/wordlayout/place.js'
import { parseRecord, recordable, templateIn } from '../../word/wordlayout/record.js'
import { menu } from '../dom.js'
import { ChoicesPanel } from './wordlayoutpanel.js'
import { drawAll, drawNear, mountPages, nearScreen } from './linepages.js'
import { printBook } from './printbook.js'

// אחרי הפסקה בכתיבה: קצרה במסמך קטן, וארוכה ככל שהעימוד עצמו ארוך
const SHORT = 300,
  LONG = 4000

const UNTOUCHED = 'תצוגת עימוד. קובץ ה־Word לא משתנה',
  RECORDED = 'תצוגת עימוד. בשמירה נרשמות בקובץ ה־Word הבחירות של "מקום ומראה" בלבד'

/** מה שבסימון הזה בעמוד אינו מהטקסט של הפסקה */
const NOT_TEXT = '.nmark,.hnum,.sl,.fl-mark'

/** @type {WeakMap<object, string>} התבנית שנבחרה לכל לשונית, כל עוד היא פתוחה */
const chosen = new WeakMap()

class WordLayoutView {
  constructor() {
    this.select = el(
      'select',
      { class: 'rsel', title: 'תבנית עימוד', 'aria-label': 'תבנית עימוד' },
      ...templateList().map(([key, t]) => el('option', { value: key }, t.name))
    )
    this.select.onchange = () => {
      chosen.set(this.tab, this.select.value)
      this.run()
    }
    this.info = el('span', { class: 'info', role: 'status' })
    this.gaps = el('button', { class: 'btn sm wl-gaps', hidden: true, onclick: () => this.showGaps() })
    this.panel = new ChoicesPanel(() =>
      this.shown ? { copy: this.shown, template: this.select.value, record: recordOf(this.tab.meta, this.facts) } : null
    )
    this.choices = el(
      'button',
      {
        class: 'btn sm wl-choose',
        title: 'איפה כל סגנון הערה עומד בעמוד, ואיך הוא נראה',
        'aria-pressed': 'false',
        onclick: () => this.choices.setAttribute('aria-pressed', String(this.panel.toggle()))
      },
      'מקום ומראה'
    )
    this.note = el('p', { class: 'wl-note' }, UNTOUCHED)
    this.head = el(
      'div',
      { class: 'pages-head' },
      this.select,
      this.choices,
      this.gaps,
      this.info,
      el('button', { class: 'tb-btn', title: 'הקטנה', onclick: () => this.setZoom(this.zoom - 0.1) }, '−'),
      el('button', { class: 'tb-btn', title: 'הגדלה', onclick: () => this.setZoom(this.zoom + 0.1) }, '+'),
      el('button', { class: 'tb-btn', title: 'התאמה לרוחב', onclick: () => this.fit() }, '↔'),
      el(
        'button',
        { class: 'btn sm wl-print', title: 'הדפסת העמודים שבתצוגה, או שמירה שלהם כ־PDF', onclick: () => this.print() },
        'הדפסה / PDF'
      ),
      el('button', { class: 'tb-btn', title: 'סגירת תצוגת העימוד', onclick: () => close() }, '✕')
    )
    this.wrap = el('div', { class: 'pages-wrap' })
    this.pane = el(
      'section',
      { class: 'pages-pane wl-pane', 'aria-label': 'תצוגת עימוד', tabindex: '-1' },
      this.head,
      this.note,
      this.panel.el,
      this.wrap
    )
    this.root = el('div', { class: 'wl-measure', 'aria-hidden': 'true' })
    this.zoom = 0.6
    this.fitted = true
    this.timer = 0
    this.took = 0
    this.wrap.addEventListener('click', e => this.toSource(/** @type {MouseEvent} */ (e)))
    this.pane.addEventListener('scroll', () => drawNear(this.pane, this.wrap, this.result), { passive: true })
    this.sizes = new ResizeObserver(() => this.fitted && this.fit())
    this.offs = [events.on('doc', () => this.later()), events.on('meta', () => this.later())]
  }

  /** @param {any} tab */
  async open(tab) {
    this.tab = tab
    this.maker = new LayoutCopy()
    /** @type {any} */
    this.reuse = {}
    this.result = null
    this.shown = null
    this.wrap.replaceChildren()
    if (!this.pane.isConnected) {
      document.querySelector('.main > .pages-pane')?.after(this.pane)
      document.body.append(this.root)
      this.sizes.observe(this.pane)
    }
    const facts = await wordFacts(tab.wordPkg)
    if (this.tab !== tab) return
    this.facts = facts
    if (!chosen.has(tab)) {
      const record = recordOf(tab.meta, facts)
      chosen.set(tab, templateIn(parseRecord(record)) || (facts.styles.size ? 'mb' : 'regular'))
    }
    this.select.value = chosen.get(tab) || 'regular'
    await this.run()
  }

  destroy() {
    clearTimeout(this.timer)
    this.tab = null
    for (const off of this.offs) off?.()
    this.sizes.disconnect()
    this.pane.remove()
    this.root.remove()
  }

  later() {
    if (!this.tab) return
    clearTimeout(this.timer)
    this.timer = window.setTimeout(() => this.run(), Math.min(LONG, Math.max(SHORT, this.took * 2)))
  }

  async run() {
    clearTimeout(this.timer)
    if (!this.tab) return
    if (this.running) {
      this.again = true
      return
    }
    this.running = true
    const { tab } = this,
      { doc } = docState.view.state,
      template = this.select.value,
      stale = () =>
        this.tab !== tab || docState.tab !== tab || docState.view.state.doc !== doc || this.select.value !== template
    const start = performance.now()
    this.info.textContent = 'מעמד…'
    try {
      const copy = await this.maker.make({ doc, meta: tab.meta, wordPkg: tab.wordPkg, template })
      if (stale()) return this.redo()
      const output = document.createElement('div')
      const r = await layoutDocument(copy.doc, copy.meta, this.root, output, {
        stale,
        reuse: this.reuse,
        lazy: nearScreen(this.pane, this.wrap, copy.meta.layout.page.h * MM * this.zoom)
      })
      if (stale()) return this.redo()
      this.result = r
      this.shown = copy
      this.laid = doc
      this.show(r, output)
      this.took = performance.now() - start
      const { pageSizes, heads } = this.facts
      this.lacks = [
        ...lackLines(missing(doc), pageSizes, heads),
        ...copy.left.map(name => 'הגדרה שבקובץ ולא הוחלה: ' + name),
        ...new Set(r.issues.map(i => i.msg))
      ]
      this.gaps.hidden = !this.lacks.length
      this.gaps.textContent = 'לא מוצג במלואו: ' + this.lacks.length
      this.info.textContent = r.pages.length + ' עמ׳'
      this.info.title = Math.round(this.took) + ' מ״ש'
      this.choices.disabled = !recordable(template)
      this.panel.el.classList.toggle('hidden', !recordable(template))
      this.panel.render()
      this.note.textContent = tab.meta.word.layoutRecord == null ? UNTOUCHED : RECORDED
      events.emit('word-layout-ready', r)
    } catch (e) {
      if (stale()) return this.redo()
      this.result = null
      this.wrap.replaceChildren(el('p', { class: 'layout-error' }, 'לא ניתן להפיק את העמודים: ' + e.message))
      this.info.textContent = ''
      services.logError?.(e, 'wordlayout')
    } finally {
      this.running = false
      if (this.again && this.tab) {
        this.again = false
        this.later()
      }
    }
  }

  /** העמודים שבתצוגה, אחרי עימוד מלא. ההדפסה הרגילה (Ctrl+P) היא של דפי העורך, ולא משתנה */
  print() {
    const view = this,
      state = {
        get running() {
          return !!view.running
        },
        get result() {
          return view.result
        },
        get laidDoc() {
          return view.laid
        },
        partial: false
      }
    const run = async () => {
      await view.run()
      drawAll(view.result)
    }
    return printBook(state, this.wrap, run, { page: () => view.shown.meta.layout.page, exact: true })
  }

  // המסמך או התבנית השתנו באמצע העימוד
  redo() {
    this.again = true
  }

  /** @param {any} r @param {HTMLElement} output */
  show(r, output) {
    const { scrollTop } = this.pane
    if (r.engine === 'lines') mountPages(this.wrap, r)
    else {
      this.wrap.replaceChildren(...output.childNodes)
      for (const page of r.els) {
        const shell = el('div', { class: 'sheet-shell' })
        page.replaceWith(shell)
        shell.append(page)
      }
    }
    this.fitted ? this.fit() : this.setZoom(this.zoom)
    this.pane.scrollTop = scrollTop
    drawNear(this.pane, this.wrap, r)
  }

  /** @param {number} zoom */
  setZoom(zoom, fitted = false) {
    this.fitted = fitted
    this.zoom = Math.max(0.2, Math.min(3, Math.round(zoom * 100) / 100))
    for (const page of this.result?.els || []) {
      const shell = page.parentElement
      if (!shell) continue
      shell.style.width = parseFloat(page.style.width) * this.zoom + 'px'
      shell.style.height = parseFloat(page.style.height) * this.zoom + 'px'
      page.style.transform = `scale(${this.zoom})`
    }
    drawNear(this.pane, this.wrap, this.result)
  }

  fit() {
    const widest = Math.max(0, ...(this.result?.els || []).map(p => parseFloat(p.style.width) || 0))
    if (widest && this.pane.clientWidth > 60)
      this.setZoom(Math.floor((100 * (this.pane.clientWidth - 24)) / widest) / 100, true)
  }

  showGaps() {
    menu(
      this.gaps,
      this.lacks.map(label => ({ label, run() {} }))
    )
  }

  /** לחיצה בעמוד: הסמן עובר למקום המקביל במסמך @param {MouseEvent} e */
  toSource(e) {
    const target = /** @type {Element} */ (e.target),
      mark = target.closest('.nmark[data-nid]')
    if (!this.shown || docState.tab !== this.tab) return
    if (mark instanceof HTMLElement) return void openNoteById(mark.dataset.nid)
    const piece = target.closest('.flow-piece[data-flow-id]'),
      block = target.closest('[data-bid]') || piece
    if (!(block instanceof HTMLElement)) return
    const id = block.dataset.bid || block.dataset.flowId || '',
      // פסקה בתא של טבלה יושבת בתוך החלק של הטבלה, והמקום שלו אינו שלה
      start = piece instanceof HTMLElement && piece.dataset.flowId === id ? +(piece.dataset.from || 0) : 0,
      range = document.caretRangeFromPoint(e.clientX, e.clientY),
      chars = range && block.contains(range.startContainer) ? textBefore(block, range) : 0
    const place = placeInSource(this.shown.doc, docState.view.state.doc, id, chars, start)
    if (place) go(place)
  }
}

/** @param {{ drawings: number, boxes: number, rows: number }} count @param {number} pageSizes @param {boolean} heads */
function lackLines({ drawings, boxes, rows }, pageSizes, heads) {
  return [
    drawings && 'ציורים שבמקומם כתוב "תמונה או אובייקט": ' + drawings,
    boxes && 'תיבות טקסט שמהן מוצג הטקסט בלבד: ' + boxes,
    rows && 'שורות של טבלה מורכבת שמהן מוצג הטקסט בלבד: ' + rows,
    pageSizes > 1 && 'במסמך יש דפים בגדלים שונים, וכאן כולם בגודל של הראשון',
    heads && 'הכותרת העליונה והתחתונה של Word לא מוצגות'
  ].filter(Boolean)
}

/** @param {HTMLElement} root @param {Range} range */
function textBefore(root, range) {
  let count = 0
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const inside = n === range.startContainer
    if (n.parentElement?.closest(NOT_TEXT)) {
      if (inside) return count
      continue
    }
    if (inside) return count + range.startOffset
    count += n.textContent?.length || 0
  }
  return count
}

/** העורך של ההערה נפתח רגע אחרי הבחירה בה @param {string} id @param {number} offset */
async function goInNote(id, offset) {
  const { tab } = docState
  if (!openNoteById(id)) return
  for (let turn = 0; turn < 20; turn++) {
    const { activeInner } = docState,
      inner = activeInner?.innerView
    if (docState.tab !== tab) return
    if (inner && !inner.isDestroyed && activeInner.node.attrs.id === id) {
      const { doc, tr } = inner.state
      inner.dispatch(
        tr.setSelection(TextSelection.near(doc.resolve(Math.min(offset, doc.content.size)))).scrollIntoView()
      )
      return inner.focus()
    }
    await new Promise(requestAnimationFrame)
  }
}

/** @param {{ id: string, note: boolean, pos: number, offset: number }} place */
function go({ id, note, pos, offset }) {
  if (note) return void goInNote(id, offset)
  if (docState.activeInner) closeNote(docState.activeInner)
  const { view } = docState,
    { doc, tr } = view.state
  view.dispatch(
    tr.setSelection(TextSelection.near(doc.resolve(Math.min(pos + 1 + offset, doc.content.size)))).scrollIntoView()
  )
  view.focus()
}

/** @type {WordLayoutView | null} */
let view = null

export const wordLayoutView = () => view

export function close() {
  view?.destroy()
  view = null
  events.emit('word-layout')
}

/** פותח או סוגר את התצוגה של הלשונית הפעילה */
export async function toggle() {
  if (view) return close()
  const { tab } = docState
  if (!tab?.meta?.word || !userPrefs.prefs.wordLayout) return
  view = new WordLayoutView()
  const opened = view.open(tab)
  events.emit('word-layout')
  await opened
}

// לשונית אחרת: מסמך Word אחר מוצג במקומו, ובכל חיבור אחר התצוגה נסגרת
events.on('tab', () => {
  if (!view || view.tab === docState.tab) return
  if (docState.tab?.meta?.word) view.open(docState.tab)
  else close()
})
events.on('word-layout', () => {
  if (view && !userPrefs.prefs.wordLayout) close()
})
