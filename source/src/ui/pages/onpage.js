// @ts-check
// כתיבה על הדף – עורכים ישירות בעמודי הספר המעומדים (עימוד אמיתי, כמו שיודפס).
// איך זה עובד: העורך הרגיל ממשיך להחזיק את הטקסט, אבל מוסתר מחוץ למסך (לא display:none, כדי שיקבל הקלדה, IME והעתקה).
// לחיצה על טקסט בעמוד מציבה את הסמן במקום המקביל בעורך; הסמן והסימון מצוירים מעל העמוד.
// כל הקלדה מופיעה מיד בעמוד (תיקון זמני של הטקסט בשורה), והעימוד המלא מתעדכן ברקע תוך רגע.
// ביאורים: לחיצה על ציון או על טקסט ביאור בעמוד פותחת את הביאור בחלונית צפה.
import { blockPosition } from './blockPosition.js'
import { TextSelection } from 'prosemirror-state'
import { ReplaceStep } from 'prosemirror-transform'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { events } from '../../ctx/events.js'
import { el } from '../../util.js'
import { openNoteById } from '../../editor/notes.js'

const SKIP = '.nmark,.hnum,.sl'

export const onPageActive = () =>
  userPrefs.prefs.view === 'pages' &&
  !!userPrefs.prefs.onPage &&
  !!docState.meta &&
  !docState.meta.word &&
  !docState.meta.leaflet

export class OnPage {
  constructor(pv, pane) {
    this.pv = pv
    this.pane = pane
    this.wrap = pv.wrap
    this.layer = el('div', { class: 'op-layer', 'aria-hidden': 'true' })
    this.caret = el('div', { class: 'op-caret' })
    this.layer.append(this.caret)
    this.wrap.append(this.layer)
    this.drag = null
    this.wrap.addEventListener('mousedown', e => this.down(e), true)
    window.addEventListener('mousemove', e => this.move(e))
    window.addEventListener('mouseup', () => {
      this.drag = null
    })
    events.on('selection', () => this.drawSoon())
    // shownDoc = המסמך שהעמודים מציגים עכשיו. עדכון ישיר רק כשהוא בדיוק המסמך שלפני השינוי;
    // אחרי שינוי שלא עודכן ישירות – מחכים לעימוד הבא (אחרת היסטי התווים זזים ומופיעים תווים משובשים)
    this.shownDoc = null
    events.on('layout', () => {
      this.shownDoc = docState.view?.state.doc || null
      this.ensureLayer()
      this.draw()
    })
    events.on('doc', tr => this.patch(tr))
    events.on('tab', () => this.clear())
    window.addEventListener('focus', () => this.drawSoon())
  }

  get active() {
    return onPageActive()
  }

  ensureLayer() {
    if (this.layer.parentNode !== this.wrap) this.wrap.append(this.layer)
  }
  clear() {
    this.layer.querySelectorAll('.op-sel').forEach(x => x.remove())
    this.caret.style.display = 'none'
  }

  // ---------- מיקום בעמוד ← מקום בטקסט ----------
  pieceAt(e) {
    const t = document.elementFromPoint(e.clientX, e.clientY)
    return t && this.wrap.contains(t) ? t : null
  }
  posFromPoint(x, y) {
    const t = document.elementFromPoint(x, y)
    if (!t || !this.wrap.contains(t)) return null
    const bEl = /** @type {HTMLElement|null} */ (t.closest('[data-bid]'))
    if (!bEl) return null
    const piece = /** @type {HTMLElement|null} */ (bEl.closest('.flow-piece'))
    let off = 0
    const r = document.caretRangeFromPoint ? document.caretRangeFromPoint(x, y) : null
    if (r && bEl.contains(r.startContainer)) off = textOffset(bEl, r.startContainer, r.startOffset)
    else off = textLength(bEl)
    return docPos(bEl.dataset.bid, off, +(piece?.dataset.from || 0))
  }

  down(e) {
    if (!this.active || e.button !== 0) return
    const t = e.target
    if (t.closest('.pages-head,.page-num-tag')) return
    const n = t.closest('[data-nid]')
    if (n) {
      e.preventDefault()
      e.stopPropagation()
      openNoteById(n.dataset.nid)
      return
    }
    const pos = this.posFromPoint(e.clientX, e.clientY)
    if (pos == null) return
    e.preventDefault()
    e.stopPropagation()
    const v = docState.view
    const anchor = e.shiftKey ? v.state.selection.anchor : pos
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, anchor, pos)))
    v.focus({ preventScroll: true })
    this.drag = { anchor }
    this.draw()
  }
  move(e) {
    if (!this.drag || !this.active || !(e.buttons & 1)) return
    const pos = this.posFromPoint(e.clientX, e.clientY)
    if (pos == null) return
    const v = docState.view
    if (v.state.selection.head === pos) return
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, this.drag.anchor, pos)))
  }

  // ---------- מקום בטקסט ← מיקום בעמוד ----------
  // מחזיר [צומת טקסט, היסט] בעמוד עבור מקום במסמך, או null אם הקטע לא מוצג
  domAt(pos, doc = docState.view.state.doc) {
    if (pos < 0 || pos > doc.content.size) return null
    const $p = doc.resolve(pos)
    let depth = $p.depth
    while (depth > 0 && !$p.node(depth).attrs.id) depth--
    if (depth <= 0 || !$p.node(depth).isTextblock) return null
    const block = $p.node(depth),
      id = block.attrs.id,
      inner = pos - $p.start(depth)
    const pieces = [...this.wrap.querySelectorAll('.flow-piece[data-flow-id="' + CSS.escape(String(id)) + '"]')]
    if (!pieces.length) return null
    let piece =
      pieces.find(p => +p.dataset.from <= inner && inner < +p.dataset.to) ||
      (inner >= +(pieces.at(-1).dataset.to || 0) ? pieces.at(-1) : pieces[0])
    const from = +(piece.dataset.from || 0)
    // מספר התווים (טקסט בלבד) מתחילת הקטע ועד המקום
    let chars = 0
    block.forEach((child, off) => {
      if (!child.isText) return
      const lo = Math.max(off, from),
        hi = Math.min(off + child.nodeSize, inner)
      if (hi > lo) chars += hi - lo
    })
    const bEl = piece.querySelector('[data-bid="' + CSS.escape(String(id)) + '"]') || piece
    return nodeAtChars(bEl, chars)
  }

  drawSoon() {
    if (this.raf) return
    this.raf = requestAnimationFrame(() => {
      this.raf = 0
      this.draw()
    })
  }
  draw() {
    this.layer.querySelectorAll('.op-sel').forEach(x => x.remove())
    if (!this.active) {
      this.caret.style.display = 'none'
      return
    }
    this.ensureLayer()
    const sel = docState.view.state.selection
    const base = this.wrap.getBoundingClientRect()
    const focused = docState.view.hasFocus()
    if (!sel.empty) {
      const a = this.domAt(sel.from),
        b = this.domAt(sel.to)
      if (a && b) {
        const r = document.createRange()
        try {
          r.setStart(a[0], a[1])
          r.setEnd(b[0], b[1])
        } catch {}
        for (const q of r.getClientRects()) {
          if (q.width < 1) continue
          this.layer.append(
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
        }
      }
    }
    const h = this.domAt(sel.head)
    if (!h || !focused) {
      this.caret.style.display = 'none'
      return
    }
    const q = trailingSpaceRect(sel.$head, h[0]) || caretRect(h[0], h[1])
    if (!q) {
      this.caret.style.display = 'none'
      return
    }
    Object.assign(this.caret.style, {
      display: 'block',
      left: q.left - base.left + 'px',
      top: q.top - base.top + 'px',
      height: q.height + 'px'
    })
    // התחלת ההבהוב מחדש בלי לאלץ חישוב פריסה – החלפה בין שתי אנימציות זהות בשמות שונים
    this.blinkAlt = !this.blinkAlt
    this.caret.classList.toggle('blink', !this.blinkAlt)
    this.caret.classList.toggle('blink2', this.blinkAlt)
    // הסמן נשאר בתוך החלון בזמן הקלדה
    const pr = this.pane.getBoundingClientRect()
    if (q.top < pr.top + 40 || q.bottom > pr.bottom - 20) this.pane.scrollTop += q.top - (pr.top + pr.height / 2)
  }

  // ---------- הקלדה מיידית ----------
  // עד שהעימוד המלא מתעדכן: מכניסים/מוחקים את התווים ישירות בשורה שבעמוד, כדי שההקלדה תיראה מיד
  patch(tr) {
    if (!tr || !tr.docChanged) return
    const shown = this.shownDoc
    this.shownDoc = null
    if (!this.active || shown !== tr.before || tr.steps.length !== 1) return
    if (this.patchStep(tr)) this.shownDoc = tr.doc
  }
  patchStep(tr) {
    const step = tr.steps[0]
    if (!(step instanceof ReplaceStep)) return false
    const before = tr.before
    const $a = before.resolve(step.from),
      $b = before.resolve(step.to)
    if ($a.parent !== $b.parent || !$a.parent.isTextblock) return false
    const slice = step.slice
    if (slice.openStart || slice.openEnd) return false
    let text = ''
    let ok = true
    slice.content.forEach(n => {
      if (n.isText) text += n.text
      else ok = false
    })
    if (!ok) return false
    // מיקום בעמוד לפי המסמך הקודם (העמוד עדיין מציג אותו)
    try {
      const a = this.domAt(step.from, before),
        b = step.to > step.from ? this.domAt(step.to, before) : a
      if (!a || !b) return false
      if (b[0] === a[0]) {
        a[0].data = a[0].data.slice(0, a[1]) + text + a[0].data.slice(b[1])
      } else {
        const r = document.createRange()
        r.setStart(a[0], a[1])
        r.setEnd(b[0], b[1])
        r.deleteContents()
        a[0].data = a[0].data.slice(0, a[1]) + text + a[0].data.slice(a[1])
      }
      return true
    } catch {
      return false
    }
  }
}

// ---------- עזרים: ספירת תווים כמו בתצוגת העמודים (בלי סימני ביאור ומספור) ----------
/** @returns {Text[]} */
function textNodes(root) {
  /** @type {Text[]} */
  const out = [],
    w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let n
  while ((n = w.nextNode())) if (!n.parentElement.closest(SKIP)) out.push(/** @type {Text} */ (n))
  return out
}
export function textOffset(root, node, off) {
  let count = 0
  for (const n of textNodes(root)) {
    if (n === node) return count + off
    count += n.data.length
  }
  return count
}
function textLength(root) {
  return textNodes(root).reduce((s, n) => s + n.data.length, 0)
}
function nodeAtChars(root, chars) {
  const list = textNodes(root)
  for (const n of list) {
    if (chars <= n.data.length) return [n, chars]
    chars -= n.data.length
  }
  const last = list.at(-1)
  return last ? [last, last.data.length] : null
}
/**
 * הדפדפן לא מציג רווח בסוף הפסקה, ולכן אין לו מקום בעמוד: הסמן מוזז ברוחב רווח אחד מסוף מה שמוצג.
 * אחד גם כשהוקלדו כמה, כי בעמוד רווחים רצופים מוצגים כרווח אחד
 * @param {any} $pos המקום במסמך
 * @param {Text} node צומת טקסט בשורה שבעמוד
 */
function trailingSpaceRect($pos, node) {
  const block = $pos.parent,
    bEl = node.parentElement.closest('[data-bid]')
  if (!bEl || !block.isTextblock) return null
  // ביאור או תמונה אחרי המקום – הרווח אינו בסוף
  if (/\S/.test(block.textBetween($pos.parentOffset, block.content.size, '', '￼'))) return null
  if (!/\s$/.test(block.textBetween(0, $pos.parentOffset, '', '￼'))) return null
  const style = getComputedStyle(node.parentElement)
  if (style.whiteSpace.startsWith('pre')) return null
  // רק הטקסט עצמו (גם של ציוני הביאורים): מלבן של שורה שלמה מגיע עד השוליים
  const r = document.createRange(),
    walk = document.createTreeWalker(bEl, NodeFilter.SHOW_TEXT),
    shown = []
  let t
  while ((t = /** @type {Text} */ (walk.nextNode()))) {
    const last = t.data.trimEnd().length
    if (!last) continue
    r.setStart(t, 0)
    r.setEnd(t, last)
    shown.push(...[...r.getClientRects()].filter(q => q.width >= 1))
  }
  // פסקה שיש בה רק רווחים: מתחילים מהשוליים שבהם השורה מתחילה
  if (!shown.length) {
    const b = bEl.getBoundingClientRect()
    shown.push({ left: b.right, right: b.left, top: b.top, bottom: b.bottom, height: b.height })
  }
  const bottom = Math.max(...shown.map(q => q.bottom)),
    line = shown.filter(q => q.bottom > bottom - q.height / 2),
    rtl = getComputedStyle(bEl).direction === 'rtl',
    end = rtl ? Math.min(...line.map(q => q.left)) : Math.max(...line.map(q => q.right))
  const context = document.createElement('canvas').getContext('2d')
  context.font = style.font
  const width = context.measureText(' ').width
  // הגובה והמקום האנכי – של הטקסט, לא של ציון מוגבה
  const text = caretRect(node, 0) || line[0]
  return { left: rtl ? end - width : end + width, top: text.top, height: text.height, bottom: text.bottom }
}
/**
 * מלבן הסמן לפני התו off בצומת הטקסט
 * @param {Text} node
 * @param {number} off
 * @returns {{left: number, top: number, height: number, bottom: number} | null}
 */
function caretRect(node, off) {
  const r = document.createRange()
  try {
    r.setStart(node, off)
    r.setEnd(node, off)
    /** @type {{left: number, top: number, height: number, bottom: number} | undefined} */
    let q = r.getClientRects()[0]
    if (!q && off > 0) {
      r.setStart(node, off - 1)
      const a = r.getClientRects(),
        z = a[a.length - 1]
      if (z) q = { left: z.left, top: z.top, height: z.height, bottom: z.bottom }
    }
    if (!q && off < node.data.length) {
      r.setEnd(node, off + 1)
      const z = r.getClientRects()[0]
      if (z) q = { left: z.right, top: z.top, height: z.height, bottom: z.bottom }
    }
    return q || null
  } catch {
    return null
  }
}
function docPos(bid, textOff, start) {
  return blockPosition(docState.view.state.doc, bid, textOff, start, 'end')?.cursor ?? null
}
