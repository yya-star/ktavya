// @ts-check
// כתיבה על הדף – עורכים ישירות בעמודי הספר המעומדים (עימוד אמיתי, כמו שיודפס).
// איך זה עובד: העורך הרגיל ממשיך להחזיק את הטקסט, אבל מוסתר מחוץ למסך (לא display:none, כדי שיקבל הקלדה, IME והעתקה).
// לחיצה על טקסט בעמוד מציבה את הסמן במקום המקביל בעורך; הסמן והסימון מצוירים מעל העמוד (ui/pages/pagetext.js).
// חצים למעלה ולמטה, Home, End ודפדוף הולכים לפי השורות של העמוד, ולא לפי אלה של העורך המוסתר.
// כל הקלדה מופיעה מיד בעמוד (תיקון זמני של הטקסט בשורה), והעימוד המלא מתעדכן ברקע תוך רגע.
// ביאורים: כותבים בהם באותה דרך, על הדף עצמו (ui/pages/onpagenotes.js). ביאור שבתוך ביאור נפתח בחלונית צפה.
import { TextSelection } from 'prosemirror-state'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { events } from '../../ctx/events.js'
import { el } from '../../util.js'
import { findNote, openNoteById } from '../../editor/notes.js'
import { goInNote } from './innote.js'
import {
  nextNote,
  noteAround,
  notesIn,
  pageNote,
  selectInNote,
  selectionNow,
  sideStep,
  writesNotes,
  writingView
} from './onpagenotes.js'
import { drawNear } from './linepages.js'
import { PageDrag } from './pagedrag.js'
import { NOTE, PageText, indexAt, lettersOf, offsetAt, textBox, wordAround } from './pagetext.js'

const KEYS = ['ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']
// כמה מגובה החלונית עוברים בדפדוף, וכמה גוללים בכל צעד של גרירה אל מחוץ לחלונית
const PAGE_STEP = 0.85,
  DRAG_STEP = 30,
  WAIT = 600, // אלפיות שנייה
  MOST_RUN = 60 // ביאורים קצרים באותה שורה

/**
 * @typedef {import('prosemirror-model').Node} PMNode
 * @typedef {{ id: string, node: PMNode, start: number, index: number, lineEnd?: boolean }} Place מקום בפסקה או בביאור: start – תחילת התוכן שלה במסמך
 */

export const onPageActive = () =>
  userPrefs.prefs.view === 'pages' &&
  !!userPrefs.prefs.onPage &&
  !!docState.meta &&
  !docState.meta.word &&
  !docState.meta.leaflet

/** @type {WeakMap<PMNode, Map<string, { node: PMNode, start: number }>>} */
const blocks = new WeakMap()
/** הפסקאות והביאורים של המסמך לפי מזהה @param {PMNode} doc */
function blocksOf(doc) {
  let all = blocks.get(doc)
  if (all) return all
  all = new Map()
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    if (node.attrs.id) all.set(node.attrs.id, { node, start: pos + 1 })
    for (const x of notesIn(node)) all.set(x.id, { node: x.node, start: pos + 1 + x.offset + 1 })
    return false
  })
  blocks.set(doc, all)
  return all
}

/** @param {PMNode} doc @param {number} pos @returns {Place | null} */
function placeAt(doc, pos) {
  if (pos < 0 || pos > doc.content.size) return null
  const note = noteAround(doc, pos)
  if (note) return { ...note, index: indexAt(lettersOf(note.node), pos - note.start) }
  const $p = doc.resolve(pos)
  for (let d = 1; d <= $p.depth; d++) {
    const node = $p.node(d)
    if (!node.isTextblock) continue
    const start = $p.start(d)
    return node.attrs.id ? { id: node.attrs.id, node, start, index: indexAt(lettersOf(node), pos - start) } : null
  }
  return null
}
/** @param {Place} p */
const posOf = p => p.start + offsetAt(lettersOf(p.node), p.index)

/** הפסקה היחידה שהשתנתה בין שני מסמכים, או הביאור היחיד שהשתנה בה; או null @param {PMNode} a @param {PMNode} b @returns {[PMNode, PMNode] | null} */
function changedBlock(a, b) {
  while (!a.isTextblock) {
    if (a.childCount !== b.childCount) return null
    let first = 0,
      last = a.childCount - 1
    while (first <= last && a.child(first) === b.child(first)) first++
    while (last > first && a.child(last) === b.child(last)) last--
    if (first !== last) return null
    a = a.child(first)
    b = b.child(first)
    if (a.type !== b.type || a.attrs.id !== b.attrs.id || a.isLeaf) return null
  }
  if (!b.isTextblock || !a.attrs.id) return null
  const was = notesIn(a),
    now = notesIn(b),
    other = a.childCount === b.childCount ? b.content.content.filter((n, i) => n !== a.child(i)) : [],
    i = other.length === 1 ? now.findIndex(x => x.node === other[0]) : -1
  return i >= 0 && was[i]?.node.sameMarkup(now[i].node) ? [was[i].node, now[i].node] : [a, b]
}

export class OnPage {
  /** @param {{ wrap: HTMLElement }} pv @param {HTMLElement} pane */
  constructor(pv, pane) {
    this.pane = pane
    this.wrap = pv.wrap
    this.text = new PageText(this.wrap)
    this.layer = el('div', { class: 'op-layer', 'aria-hidden': 'true' })
    this.caret = el('div', { class: 'op-caret' })
    this.layer.append(this.caret)
    this.wrap.append(this.layer)
    /** העימוד המוצג @type {any} */
    this.result = null
    // המסמך שהעמודים מציגים, והשינויים מאז שעוד לא נראים בהם: כל המידות בעמוד נעשות לפי המסמך הזה
    /** @type {PMNode | null} */
    this.shown = null
    /** @type {import('prosemirror-transform').StepMap[]} */
    this.since = []
    /** @type {{ anchor: number } | null} */
    this.drag = null
    /** המקום לרוחב בתנועה בין שורות @type {number | null} */
    this.goal = null
    /** הסמן בסוף שורה, כשאותו מקום במסמך הוא גם תחילת השורה הבאה @type {number | null} */
    this.lineEnd = null
    this.follow = false
    /** העורך שהסמן שלו צויר לאחרונה @type {any} */
    this.seen = null
    /** ביאור חדש שנכתב בחלונית עד העימוד @type {any} */
    this.waiting = null
    /** ביאור שעובר עכשיו לחלונית @type {PMNode | null} */
    this.refused = null
    this.objects = new PageDrag(this)
    this.wrap.addEventListener('mousedown', e => this.down(e), true)
    window.addEventListener('mousemove', e => this.move(e))
    window.addEventListener('mouseup', () => (this.drag = null))
    document.addEventListener('keydown', e => this.key(e))
    pane.addEventListener('scroll', () => this.drawSoon(), { passive: true })
    events.on('selection', from => {
      // חזרה לחלון ממקדת שוב את אותו עורך, והסמן לא זז: גלילה אליו הייתה מזיזה את הדף מתחת ללחיצה
      if (from !== 'focus' || this.seen !== writingView()) this.follow = true
      this.drawSoon()
    })
    events.on('layout', r => {
      const nv = pageNote()
      // ביאור חדש מופיע עכשיו בפעם הראשונה: גוללים אליו
      if (nv && !this.blockOf(nv.node.attrs.id)) this.follow = true
      this.result = r
      this.shown = docState.view?.state.doc || null
      this.since = []
      this.ensureLayer()
      this.keepNote()
      this.draw()
    })
    events.on('doc', tr => this.changed(tr))
    for (const name of ['noteOpen', 'noteClose'])
      events.on(name, nv => {
        this.follow = true
        this.drawSoon()
        if (name === 'noteOpen' && nv) this.waitFor(nv)
      })
    events.on('tab', () => this.clear())
    window.addEventListener('focus', () => this.drawSoon())
    // רוחב החלונית משתנה גם כשנפתח סרגל, והעמודים זזים איתו
    new ResizeObserver(() => this.drawSoon()).observe(this.wrap)
  }

  get active() {
    return onPageActive()
  }

  ensureLayer() {
    if (this.layer.parentNode !== this.wrap) this.wrap.append(this.layer)
  }
  clear() {
    this.result = this.shown = this.goal = this.lineEnd = this.seen = null
    this.since = []
    this.wipe()
  }
  wipe() {
    this.layer.querySelectorAll('.op-sel').forEach(x => x.remove())
    this.objects.wipe()
    this.caret.style.display = 'none'
  }

  // ---------- בין המסמך לעמוד ----------
  /** @param {number} pos @returns {Place | null} */
  toPage(pos) {
    return (
      this.shown &&
      placeAt(
        this.shown,
        this.since.reduceRight((at, step) => step.invert().map(at), pos)
      )
    )
  }
  /** @param {Place} place */
  toDoc(place) {
    return this.since.reduce((at, step) => step.map(at), posOf(place))
  }

  /** הפסקה כמו שהיא בעמודים המוצגים @param {string} id */
  blockOf(id) {
    return this.shown ? blocksOf(this.shown).get(id) : undefined
  }
  /** איפה בעמוד עומד מקום במסמך @param {number} pos */
  boxAt(pos) {
    const place = this.toPage(pos)
    return place && this.text.caret(place.id, place.node, place.index)
  }
  /** הפסקאות של הגוף שמצוירות בתוך האלמנט */
  drawnIn(root) {
    const all = this.shown ? blocksOf(this.shown) : new Map(),
      found = []
    const hosts = [root.closest('[data-bid]'), ...root.querySelectorAll('[data-bid]')]
    for (const host of hosts) {
      const block = host && all.get(host.dataset.bid)
      if (block)
        found.push({ host, id: host.dataset.bid, node: block.node, within: root.contains(host) ? undefined : root })
    }
    return found
  }

  // ---------- ביאורים ----------
  /** לערוך את הביאור על הדף? ביאור שעוד לא נראה בעמודים (חדש) – כן, עד העימוד הבא (keepNote)
   * @param {{ node: PMNode, outerView: any }} nv */
  takes(nv) {
    if (!this.active || !writesNotes() || nv.outerView !== docState.view || nv.node === this.refused) return false
    return !!this.shown && (!this.blockOf(nv.node.attrs.id) || this.hasNote(nv.node.attrs.id))
  }
  /** הביאור מצויר בעמודים, ואפשר לכתוב בו @param {string} id */
  hasNote(id) {
    const node = this.blockOf(id)?.node
    if (node?.type.name !== 'note') return false
    this.reveal({ id, node, start: 0, index: 0 })
    return this.text.hosts(id).length > 0
  }
  /** אחרי עימוד: ביאור שהעמודים לא מציגים עובר לחלונית הצפה, וביאור חדש שחיכה בה חוזר לעמוד */
  keepNote() {
    const nv = docState.activeInner
    if (!nv?.innerView || nv.innerView.composing || !this.active) return
    const drawn = this.hasNote(nv.node.attrs.id)
    if (nv.onPage && !drawn) this.reopen(nv, false)
    else if (!nv.onPage && nv === this.waiting && drawn) this.reopen(nv, true)
    this.waiting = null
  }
  /** בחיבור גדול העימוד נמשך, וביאור חדש לא נראה עד שהוא נגמר: עד אז כותבים בו בחלונית @param {any} nv */
  waitFor(nv) {
    if (!nv.onPage || this.blockOf(nv.node.attrs.id)) return
    setTimeout(() => {
      if (pageNote() !== nv || nv.innerView.composing || this.blockOf(nv.node.attrs.id)) return
      this.reopen(nv, false)
      this.waiting = nv
    }, WAIT)
  }
  /** אותו ביאור בעורך אחר: הבחירה והמקום לחזור אליו נשארים @param {any} nv @param {boolean} onPage */
  reopen(nv, onPage) {
    const { anchor, head } = nv.innerView.state.selection,
      { isNew, returnGap, returnDelta, returnAfter } = nv
    this.refused = onPage ? null : nv.node
    nv.close()
    nv.open()
    this.refused = null
    Object.assign(nv, { isNew, returnGap, returnDelta, returnAfter })
    const { tr, doc } = nv.innerView.state
    nv.innerView.dispatch(tr.setSelection(TextSelection.create(doc, anchor, head)))
  }
  /** הביאורים שמצוירים בתוך האלמנט @param {Element} root */
  notesDrawn(root) {
    const own = /** @type {HTMLElement[]} */ ([root.closest(NOTE), ...root.querySelectorAll(NOTE)].filter(Boolean))
    return own.flatMap(host => {
      const id = host.dataset.nid || '',
        node = this.blockOf(id)?.node
      return node ? [{ host, id, node, within: root.contains(host) ? undefined : root }] : []
    })
  }

  /** המקום הקרוב לנקודה: בשורה שתחתיה, או הקרובה ביותר באותו עמוד. נקודה שבתוך ביאור – בביאור
   * @param {number} x @param {number} y @param {string | null} [only] רק בביאור הזה @returns {Place | null} */
  hit(x, y, only = null) {
    const t = document.elementFromPoint(x, y),
      page = t && this.wrap.contains(t) && t.closest('.page')
    if (!page) return null
    const inside = writesNotes() && t.closest(NOTE)
    if (only)
      return this.near(
        this.notesDrawn(page).filter(n => n.id === only),
        x,
        y
      )
    if (inside) return this.near(this.notesDrawn(t.closest('.ln') || inside), x, y)
    const line = t.closest('.ln') || t.closest('[data-bid]')
    return this.pastEdge(this.near((line && this.drawnIn(line)) || [], x, y) || this.near(this.drawnIn(page), x, y), x)
  }
  /** לחיצה בשוליים שליד השורה: בתחילת השורה או בסופה, גם כשיש שם מספר או מילה לועזית @returns {Place | null} */
  pastEdge(at, x) {
    const c = at && this.text.caret(at.id, at.node, at.index)
    if (!c?.line) return at
    const box = textBox(c.line),
      rtl = getComputedStyle(c.line).direction === 'rtl'
    if (x >= box.left && x <= box.right) return at
    const [a, z] = this.text.ends(at.id, at.node, c.line, c.top, c.bottom)
    return x < box.left === rtl ? { ...at, index: z, lineEnd: true } : { ...at, index: a }
  }
  near(among, x, y) {
    const at = this.text.nearest(among, x, y),
      block = at && this.shown && blocksOf(this.shown).get(at.id)
    return at && block ? { id: at.id, index: at.index, ...block } : null
  }

  // ---------- לחיצה וגרירה ----------
  /** @param {MouseEvent} e */
  down(e) {
    const t = /** @type {HTMLElement} */ (e.target)
    if (!this.active || e.button !== 0 || t.closest('.pages-head,.page-num-tag')) return
    const note = /** @type {HTMLElement | null} */ (t.closest('[data-nid]'))
    if (this.objects.down(e, note ? () => this.openNote(note, e) : null)) {
      e.preventDefault()
      return e.stopPropagation()
    }
    if (note && (t.closest('.nmark') || !writesNotes() || !this.hasNote(note.dataset.nid || ''))) {
      e.preventDefault()
      e.stopPropagation()
      return this.openNote(note, e)
    }
    const at = this.hit(e.clientX, e.clientY)
    if (!at) return
    e.preventDefault()
    e.stopPropagation()
    if (e.detail > 1) {
      const letters = lettersOf(at.node),
        [a, z] = e.detail === 2 ? wordAround(letters, at.index) : [0, letters.chars.length]
      return this.select(this.toDoc({ ...at, index: a }), this.toDoc({ ...at, index: z }))
    }
    const pos = this.toDoc(at),
      anchor = e.shiftKey ? selectionNow().anchor : pos
    this.select(anchor, pos, { lineEnd: at.lineEnd })
    this.drag = { anchor }
  }
  /** @param {MouseEvent} e */
  move(e) {
    if (!this.drag || !this.active || !(e.buttons & 1)) return
    const box = this.pane.getBoundingClientRect()
    if (e.clientY < box.top + 10) this.pane.scrollTop -= DRAG_STEP
    else if (e.clientY > box.bottom - 10) this.pane.scrollTop += DRAG_STEP
    const y = Math.max(box.top + 2, Math.min(box.bottom - 2, e.clientY)),
      at = this.hit(e.clientX, y, pageNote()?.node.attrs.id),
      pos = at && this.toDoc(at)
    if (pos != null && selectionNow().head !== pos) this.select(this.drag.anchor, pos)
  }

  /** ציון פותח את הביאור; לחיצה בתוך הטקסט של הביאור – במקום שלחצו בו @param {HTMLElement} e @param {MouseEvent} at */
  openNote(e, at) {
    const id = e.dataset.nid || '',
      node = findNote(docState.view.state.doc, id)?.node,
      host = /** @type {HTMLElement} */ (e.closest('.flow-piece') || e)
    if (!node || e.matches('.nmark') || (host !== e && host.dataset.flowId !== id)) return void openNoteById(id)
    const line = /** @type {HTMLElement} */ (at.target).closest('.ln') || host,
      spot = this.text.nearest([{ host, id, node, within: line }], at.clientX, at.clientY)
    void goInNote(id, spot ? offsetAt(lettersOf(node), spot.index) : 0)
  }

  /** @param {number} anchor @param {number} head @param {{ goal?: number | null, lineEnd?: boolean }} [keep] */
  select(anchor, head, { goal = null, lineEnd = false } = {}) {
    const { view } = docState,
      { doc, tr } = view.state
    this.goal = goal
    this.lineEnd = lineEnd ? head : null
    this.follow = true
    // סימון לא חוצה את הגבול של הביאור
    const note = noteAround(doc, anchor) || noteAround(doc, head)
    if (note && writesNotes()) {
      const into = pos => Math.max(note.start, Math.min(pos, note.end))
      if (anchor !== into(anchor)) anchor = into(head)
      if (selectInNote(note.id, anchor, into(head))) return this.draw()
    }
    const a = doc.resolve(Math.min(anchor, doc.content.size)),
      h = doc.resolve(Math.min(head, doc.content.size))
    view.dispatch(tr.setSelection(a.parent.inlineContent ? TextSelection.between(a, h) : TextSelection.near(h)))
    view.focus({ preventScroll: true })
    this.draw()
  }

  // ---------- תנועה לפי השורות של העמוד ----------
  /** @param {KeyboardEvent} e */
  key(e) {
    if (e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt') return
    const plain = !e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing
    const side = plain && !e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
    if (side && !e.defaultPrevented && this.active && pageNote()?.innerView.hasFocus() && sideStep(this, e.key))
      return e.preventDefault()
    if (!plain || !KEYS.includes(e.key)) {
      this.goal = this.lineEnd = null
      return
    }
    // מקש שהעורך או תפריט פתוח כבר טיפלו בו
    if (e.defaultPrevented || !this.active || !writingView().hasFocus() || !this.shown) return
    if (this.go(e.key, e.shiftKey)) e.preventDefault()
  }

  /** @param {string} key @param {boolean} extend */
  go(key, extend) {
    const sel = selectionNow(),
      head = this.toPage(sel.head)
    if (!head) return false
    const c = this.caretAt(head, sel.head === this.lineEnd)
    if (!c) return false
    const to = (/** @type {Place | null} */ at, keep = {}) => {
      if (!at) return true
      const pos = this.toDoc(at)
      this.select(extend ? sel.anchor : pos, pos, keep)
      return true
    }
    if (key === 'Home' || key === 'End') {
      const [a, z] = this.text.ends(head.id, head.node, c.line, c.top, c.bottom)
      return to({ ...head, index: key === 'Home' ? a : z }, { lineEnd: key === 'End' })
    }
    const left = this.pane.getBoundingClientRect().left - this.pane.scrollLeft,
      goal = this.goal ?? c.x - left,
      x = left + goal,
      y = (c.top + c.bottom) / 2
    if (key === 'PageUp' || key === 'PageDown') {
      const step = this.pane.clientHeight * PAGE_STEP * (key === 'PageUp' ? -1 : 1),
        was = this.pane.scrollTop
      this.pane.scrollTop += step
      drawNear(this.pane, this.wrap, this.result)
      return to(this.hit(x, Math.abs(this.pane.scrollTop - was) > 1 ? y : y + step), { goal })
    }
    return to(this.nextLine(head, c, key === 'ArrowDown', x), { goal })
  }

  /** המקום בשורה הבאה (או הקודמת) של הטקסט, גם כשהיא בטור או בעמוד אחר @returns {Place} */
  nextLine(head, c, down, x) {
    const { text } = this,
      letters = lettersOf(head.node),
      [a, z] = text.ends(head.id, head.node, c.line, c.top, c.bottom)
    let place = head,
      index = down ? z : a - 1
    while (index > 0 && index < letters.chars.length && /\s/.test(letters.chars[index])) index += down ? 1 : -1
    const inNote = head.node.type.name === 'note'
    if (inNote && (index < 0 || index >= letters.chars.length)) {
      const next = this.noteLine(head, c, down)
      if (!next) return { ...head, index: down ? z : a }
      place = next
      index = next.index
    } else if (index < 0 || index >= letters.chars.length) {
      const edge = down ? head.start + head.node.content.size + 1 : head.start - 1,
        found = this.shown && TextSelection.findFrom(this.shown.resolve(edge), down ? 1 : -1, true),
        next = found && this.shown && placeAt(this.shown, found.head)
      if (!next) return { ...head, index: down ? z : a }
      place = next
      index = down ? 0 : Math.max(0, lettersOf(next.node).chars.length - 1)
    }
    this.reveal({ ...place, index })
    const there = text.drawn(place.id, place.node, index, !down) || text.drawn(place.id, place.node, index, down),
      n = there?.n,
      line = n && (n instanceof HTMLElement ? n : n.parentElement)?.closest('.ln'),
      host = there?.host || text.hosts(place.id)[0]
    if (!host) return { ...place, index }
    // בשורה יכולים להיות כמה ביאורים ברצף
    const run = inNote && line && this.near(this.notesDrawn(line), x, (there.box.top + there.box.bottom) / 2)
    if (run) return run
    // בטבלה ממשיכים לתא שמתחת (או מעל) הסמן, ולא לתא הבא בסדר הטקסט
    if (host.closest('td, th') && place !== head) {
      const r = (there?.n instanceof HTMLElement ? there.n : host).getBoundingClientRect(),
        cell = this.hit(x, (r.top + r.bottom) / 2)
      if (cell) return cell
    }
    const box = line ? line.getBoundingClientRect() : there ? there.box : host.getBoundingClientRect(),
      at = text.nearest(
        [{ host, id: place.id, node: place.node, within: line || undefined }],
        x,
        (box.top + box.bottom) / 2
      )
    return { ...place, index: at ? at.index : index }
  }

  /** הביאור הראשון מאותו סוג שעומד בשורה אחרת, והמקום בו @returns {Place | null} */
  noteLine(head, c, down) {
    let id = head.id
    for (let turn = 0; turn < MOST_RUN && this.shown; turn++) {
      const next = nextNote(this.shown, id, down ? 1 : -1)
      if (!next) return null
      const size = lettersOf(next.node).chars.length
      let at = { ...next, index: down ? 0 : Math.max(0, size - 1) },
        box = this.caretAt(at)
      if (box && box.line === c.line && box.line) {
        // הביאור מתחיל באותה שורה: השורה הבאה שלו, אם יש לו
        const [a, z] = this.text.ends(next.id, next.node, c.line, c.top, c.bottom),
          on = down ? z : a - 1
        if (on < 0 || on >= size) {
          id = next.id
          continue
        }
        at = { ...at, index: on }
      }
      return at
    }
    return null
  }

  // ---------- ציור ----------
  /** עמוד רחוק מהמסך אינו מצויר: מציירים אותו כדי למדוד בו @param {Place} place */
  reveal(place) {
    const page = this.result?.pageOf?.(place.id, offsetAt(lettersOf(place.node), place.index))
    if (page != null) this.result.draw?.(page)
  }
  /** @param {Place} place @param {boolean} [atEnd] */
  caretAt(place, atEnd) {
    this.reveal(place)
    return this.text.caret(place.id, place.node, place.index, atEnd)
  }

  drawSoon() {
    if (this.raf || !this.active) return
    this.raf = requestAnimationFrame(() => {
      this.raf = 0
      this.draw()
    })
  }
  draw() {
    this.wipe()
    if (!this.active || !this.shown) return
    this.ensureLayer()
    const view = writingView(),
      sel = selectionNow(),
      head = this.toPage(sel.head)
    if (!pageNote() && this.objects.draw()) return
    if (!sel.empty) this.drawSelection(this.toPage(sel.from), this.toPage(sel.to))
    const follow = this.follow
    this.follow = false
    // הסמן זז כשהמיקוד בחיפוש או בחלונית: הגלילה אליו מחכה לחזרה לעורך
    if (follow && !view.hasFocus()) this.seen = null
    if (!head || !view.hasFocus()) return
    this.seen = view
    const atEnd = sel.head === this.lineEnd
    let c = follow ? this.caretAt(head, atEnd) : this.text.caret(head.id, head.node, head.index, atEnd)
    if (!c) return
    const pane = this.pane.getBoundingClientRect()
    if (follow && (c.top < pane.top + 40 || c.bottom > pane.bottom - 20)) {
      this.pane.scrollTop += c.top - (pane.top + pane.height / 2)
      drawNear(this.pane, this.wrap, this.result)
      c = this.text.caret(head.id, head.node, head.index, atEnd) || c
    }
    const base = this.wrap.getBoundingClientRect()
    Object.assign(this.caret.style, {
      display: 'block',
      left: c.x - base.left + 'px',
      top: c.top - base.top + 'px',
      height: c.bottom - c.top + 'px'
    })
    // התחלת ההבהוב מחדש בלי לאלץ חישוב פריסה – החלפה בין שתי אנימציות זהות בשמות שונים
    this.blinkAlt = !this.blinkAlt
    this.caret.classList.toggle('blink', !this.blinkAlt)
    this.caret.classList.toggle('blink2', this.blinkAlt)
  }
  /** הסימון מצויר רק ליד המסך, ומצויר שוב בגלילה @param {Place | null} from @param {Place | null} to */
  drawSelection(from, to) {
    if (!from || !to) return
    const base = this.wrap.getBoundingClientRect(),
      pane = this.pane.getBoundingClientRect(),
      near = r => r.bottom > pane.top - pane.height && r.top < pane.bottom + pane.height,
      seen = new Set(),
      found = []
    const mark = ({ id, node }, a, z) => {
      if (!seen.has(id)) found.push(...this.text.rects(id, node, a, z).filter(near))
      seen.add(id)
    }
    if (from.id === to.id) mark(from, from.index, to.index)
    else
      for (const { host, id, node } of this.drawnIn(this.wrap)) {
        const start = blocksOf(/** @type {PMNode} */ (this.shown)).get(id)?.start ?? -1
        if (start < from.start || start > to.start || !near(host.getBoundingClientRect())) continue
        mark({ id, node }, id === from.id ? from.index : 0, id === to.id ? to.index : Infinity)
      }
    this.layer.append(
      ...found.map(q =>
        el('div', {
          class: 'op-sel',
          style: {
            left: q.left - base.left + 'px',
            top: q.top - base.top + 'px',
            width: q.width + 'px',
            height: q.height + 'px'
          }
        })
      )
    )
  }

  // ---------- הקלדה מיידית ----------
  /** שינוי בתוך פסקה אחת נראה מיד בשורה שבעמוד. שינוי אחר נראה בעימוד הבא @param {any} tr */
  changed(tr) {
    if (!tr?.docChanged || !this.shown) return
    this.follow = true
    const pair = !this.since.length && this.shown === tr.before && this.active && changedBlock(tr.before, tr.doc)
    if (pair && this.text.patch(pair[0].attrs.id, pair[0], pair[1])) this.shown = tr.doc
    else this.since.push(...tr.mapping.maps)
    this.drawSoon()
  }
}
