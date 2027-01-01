// מדידה: כל פסקה הופכת לשורות עם גובה, ומכאן החלוקה לעמודים היא חשבון בלבד.
// הדפדפן נשאל רק על סגנונות (פעם אחת לכל סגנון), על גובה של צירופי סגנונות בשורה, ועל ספרות ולועזית
import { lengthInDoc } from '../../doc/spacing.js'
import { textLines } from '../decor/linecount.js'
import { make } from './content.js'
import { Style } from './widths.js'
import { notSupported, OBJECTS } from './support.js'
import { wrapped, readRows, hasLabel, labelLook, labelIndent } from './blocks.js'
import { fitTabs } from '../tabfit.js'
import { shapedLines, figureBox, capBox } from './shape.js'

// הדפדפן מעגל רוחב ל־1/64 פיקסל
const EPS = 1 / 64
// כיווץ רווחים: כמה מותר להקטין רווח כדי שעוד מילה תיכנס בשורה, ועוד מעט בכל רווח כדי שעיגול לא יוציא אותה מהטור
const SHRINK = 0.2
export const SHRINK_SPARE = 0.02
/** כמה אפשר לחסוך בשורה שיש בה count רווחים, והצר שבהם least */
export const shrinkRoom = (count, least) => (count ? count * (least * SHRINK - SHRINK_SPARE) : 0)
// שבירה שמשווה את הרווחים (evenBreaks): המחיר של שורה הוא ריבוע המתיחה שלה – בכמה גדל הרווח לעומת הרגיל (1 = כפול)
const EVEN_LINE = 0.5, // ועוד מחיר קבוע לשורה, כדי שפסקה לא תתארך בשביל שיפור קטן
  EVEN_JOINED = 4, // שבירה בלי רווח, אחרי מקף: כמו שורה שהרווחים בה גדלו פי שלושה
  // שורה בלי רווחים שאינה האחרונה (מילה אחת, או מילים שמחוברות במקף) לא יכולה להתיישר: רק כשאין שבירה אחרת
  EVEN_LONE = 1e6
const INLINE_ATOMS = [
  'nmark',
  'nhid',
  'xref',
  'capno',
  'fl-mark',
  'cite',
  'ixe',
  'inl-note',
  'pw-nested-text',
  'word-object'
]
const SPACE = /[ \t\n\r]/
/** מקף אופציונלי: לא נראה באמצע השורה, ובסופה מצויר מקף. הרוחב של המקף הזה הוא hyphen של הקטע */
export const SOFT_HYPHEN = '\u00ad'
/** הרווח שבין שני קטעים כשהרווחים שונו (scale). בקטע עם מרווחים משלו הרווח נשאר כמו שהוא */
export const spaceAfter = (s, next, scale) => (scale === 1 || s.fixed || next?.fixed ? s.sp : s.sp * scale)
/** כמה להוריד מכל רווח בציור. בשורה מיושרת רווח גדול יותר נוצר מהיישור, ורק שורה אחרונה צריכה אותו במפורש
 * @param {number} space @param {number} scale @param {boolean} last */
export const spaceChange = (space, scale, last) => (scale < 1 || (scale > 1 && last) ? space * (1 - scale) : 0)
// ספרות ולועזית שלפניהן אין בשורה אות עברית יכולות להיות מוצגות ברוחב אחר משנמדדו בתוך הפסקה
export const UNSURE = /^[^\u05d0-\u05ea]*[0-9A-Za-z]/

// האות האחרונה שלפני המקום (ובתחילת הפסקה – הראשונה שאחריו) קובעת לפי איזה כתב יוצגו ספרות ופיסוק
function scriptBefore(text, at) {
  for (let i = at - 1; i >= 0; i--) {
    if (/[\u05d0-\u05ea]/.test(text[i])) return 'he'
    if (/\p{L}/u.test(text[i])) return 'la'
  }
  const next = /\p{L}/u.exec(text.slice(at))
  return next && !/[\u05d0-\u05ea]/.test(next[0]) ? 'la' : 'he'
}

// רכיב ריק בתחילת השורה: התחתית שלו היא קו הבסיס
function baseMark(line) {
  const m = make('span')
  m.style.cssText = 'display:inline-block;width:0;height:0'
  line.prepend(m)
  return m
}

export class Measure {
  /** @param {Element} host המקום בעמוד לדוגמה (draw.js) שבו הפסקאות יצוירו, כדי שאותם כללי CSS יחולו גם במדידה
   * @param {number} width @param {(root: Element) => void} [typeset] קובע מידות של פסקה שמצוירת כיחידה אחת (טאבים) */
  constructor(host, width, typeset) {
    this.typeset = typeset
    this.host = host
    this.width = width
    this.blockStyles = new Map()
    this.styles = new Map()
    this.heights = new Map()
    this.pageHeight = Infinity
    this.tallRow = Infinity // שורת טבלה גבוהה מזה נחלקת
    this.shrink = false // כיווץ רווחים בשורות מיושרות
    this.even = false // שבירה שמשווה את הרווחים בין השורות של הפסקה (evenBreaks); לטורים צרים
    this.least = 40 // פיקסלים: שורה צרה מזה לא נבנית כאן
    this.tight = 0 // כמה הטורים שלצד הגוף יכולים להצר שורה (around.js)
    this.breaks = new Intl.v8BreakIterator('he', { type: 'line' })
  }

  /** מודד קבוצת בלוקים יחד, כדי שהדפדפן יחשב סגנונות ומידות פעם אחת לכל הקבוצה */
  run(blocks) {
    this.readSolid(blocks.filter(b => b.solid))
    for (const b of blocks) {
      if (
        b.solid &&
        b.heading &&
        !b.rows &&
        b.lines[0]?.h > this.pageHeight &&
        b.el.textContent &&
        !b.el.classList.contains('has-float')
      ) {
        b.solid = false
      }
    }
    const flowing = blocks.filter(b => !b.solid)
    this.fitTabs(flowing)
    for (const b of flowing) this.scan(b)
    this.readStyles()
    for (const b of flowing) {
      const { label } = b.style
      if (label) b.style = { ...b.style, indent: b.style.indent + labelIndent(label, b.wrap) }
      if (b.shape?.figure) figureBox(this, b)
      if (b.shape?.cap) capBox(this, b)
      this.segment(b)
    }
    this.readInContext(flowing.filter(b => b.odd))
    for (const b of flowing) {
      const { padTop, padBottom } = b.style
      this.margins(b, b.style.marginTop, b.style.marginBottom, b.style.wraps)
      Object.assign(b, { top: b.outTop + padTop, bottom: b.outBottom + padBottom, padTop, padBottom, enter: padTop })
    }
    // ביאורים נשברים לשורות רק בזמן החלוקה לעמודים (notes.js)
    const own = flowing.filter(b => !b.note),
      even = own.filter(b => !b.shape)
    for (const b of even) this.breakLines(b)
    this.readHeights(even)
    for (const b of own) {
      if (b.shape) b.lines = shapedLines(this, b)
      if (b.keep && b.lines.reduce((height, line) => height + line.h, b.padTop + b.padBottom) > this.pageHeight)
        b.keep = false
    }
  }

  /** פסקאות עם טאבים: הרוחב של כל טאב נקבע כשהפסקה עומדת בטור, ומכאן הוא רכיב ברוחב קבוע */
  fitTabs(blocks) {
    const tabbed = blocks.filter(b => b.el.classList.contains('tabfit'))
    const pieces = tabbed.map(b => {
      const piece = make('div', 'flow-piece')
      piece.append(wrapped(b.wrap || [], b.el))
      this.host.append(piece)
      return piece
    })
    fitTabs(tabbed.map(b => b.el))
    for (const p of pieces) p.remove()
  }

  // המרווח שמעל הבלוק ומתחתיו. העוטף שהוא פותח או סוגר (רשימה, ציטוט) רק משלים את המרווח שלו, כמו שוליים מתלכדים
  margins(b, top, bottom, wraps = []) {
    const wrap = b.wrap || []
    b.marginTop = top
    b.marginBottom = bottom
    b.outTop = Math.max(top, ...wraps.filter((_, i) => wrap[i].first).map(w => w.top))
    b.outBottom = Math.max(bottom, ...wraps.filter((_, i) => wrap[i].last).map(w => w.bottom))
  }

  // ---- סריקת התוכן: טקסט הפסקה ברצף, ומאיזה צומת וסגנון כל קטע ----
  scan(b) {
    const look = e => e.tagName + '|' + e.className + '|' + e.style.cssText + '|' + (e.dir || ''),
      base =
        look(b.el) +
        '|' +
        b.note +
        b.runIn +
        // המסגרת של אות פתיחה והגובה שלה נמדדים מהסגנון השמור
        (b.el.dataset.cap ? `[${b.el.dataset.cap} ${b.el.dataset.dropcap}]` : '') +
        (b.wrap || []).map(w => '<' + look(w.el) + (hasLabel(w) ? '#' : '')).join('')
    b.style = this.blockStyles.get(base)
    if (!b.style) {
      // עותק: האלמנט של הפסקה עצמה עוד משתנה, והסגנון משמש גם פסקאות אחרות. האות הפותחת נמדדת לחוד (shape.js)
      const el = b.el.cloneNode(false)
      el.classList.remove('dropcap')
      this.blockStyles.set(
        base,
        (b.style = { el, wrap: b.wrap || [], key: base, read: false, runIn: b.runIn, id: this.blockStyles.size })
      )
    }
    const atoms = []
    b.node.forEach(c => c.isText || atoms.push(c.nodeSize))
    const runs = (b.runs = [])
    let text = '',
      pos = 0
    const walk = (parent, key, atom) => {
      for (const n of parent.childNodes) {
        if (n.nodeType === 3) {
          const size = lengthInDoc(n)
          if (!n.data) {
            if (!atom) pos += size
            continue
          }
          runs.push({ n, start: text.length, len: n.data.length, style: this.styleOf(b, parent, key), pos, atom })
          text += n.data
          if (!atom) pos += size
        } else if (n.nodeType === 1) {
          if (n.tagName === 'BR') {
            runs.push({ n, start: text.length, len: 1, br: true, style: this.styleOf(b, parent, key), pos, atom })
            text += '\n'
            if (!atom) pos += atoms.shift() || 0
            continue
          }
          // תמונה, תיבה או טאב שכבר נמדד בתוך השורה: תו אחד, ברוחב שלו
          const tab = n.classList.contains('tabch')
          if (!atom && (tab || n.matches(OBJECTS))) {
            const style = this.styleOf(b, parent, key + '#' + this.styles.size)
            style.obj = n
            runs.push({ n, start: text.length, len: 1, style, pos, atom: true })
            text += '\ufffc'
            pos += tab ? 1 : atoms.shift() || 0
            continue
          }
          const own = !atom && INLINE_ATOMS.some(c => n.classList.contains(c)),
            prefix = n.classList.contains('hnum') || n.classList.contains('sl')
          walk(
            n,
            key + '>' + n.tagName + '.' + n.className + '[' + n.style.cssText + (n.dataset.sys || '') + ']',
            atom || own || prefix
          )
          if (own) pos += atoms.shift() || 0
        }
      }
    }
    walk(b.el, base, false)
    // המיקומים בחיבור נחוצים ללחיצה על העמוד ולבדיקת הרצף – אי־התאמה פירושה תוכן שלא מוכר כאן
    if (pos !== b.node.content.size) throw notSupported('תוכן שלא מוכר בפסקה')
    b.text = text
  }

  styleOf(b, parent, key) {
    let s = this.styles.get(key)
    if (!s) {
      s = { key, id: this.styles.size, chain: [], block: b.style, style: null, start: 0, end: 0 }
      for (let e = parent; e !== b.el; e = e.parentElement) s.chain.unshift(e)
      this.styles.set(key, s)
    }
    return s
  }

  // עותק ריק של הפסקה ושל שרשרת הסגנונות, בשטח המדידה
  shell(style) {
    const piece = make('div', 'flow-piece' + (style.runIn ? ' runin' : '')),
      el = style.el.cloneNode(false)
    piece.append(wrapped(style.wrap, el))
    this.host.append(piece)
    return { piece, el }
  }
  chain(s, into, text) {
    let at = into
    for (const e of s.chain) {
      const c = e.cloneNode(false)
      at.append(c)
      at = c
    }
    at.append(s.obj ? s.obj.cloneNode(true) : text)
    return at
  }

  readStyles() {
    const blocks = [...this.blockStyles.values()].filter(x => !x.read),
      inline = [...this.styles.values()].filter(x => !x.style)
    const pieces = []
    for (const x of blocks) {
      const { piece, el } = this.shell(x)
      x.probe = el
      pieces.push(piece)
    }
    for (const s of inline) {
      if (!s.block.probe) {
        const { piece, el } = this.shell(s.block)
        s.block.probe = el
        pieces.push(piece)
      }
      s.probe = this.chain(s, s.block.probe, 'א')
    }
    const px = v => parseFloat(v) || 0
    for (const x of blocks) {
      const cs = getComputedStyle(x.probe),
        side = s =>
          ['marginLeft', 'marginRight', 'paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'].reduce(
            (a, k) => a + px(s[k]),
            0
          )
      const outer = []
      for (let e = x.probe.parentElement; outer.length < x.wrap.length; e = e.parentElement)
        outer.unshift(getComputedStyle(e))
      x.wraps = outer.map(s => ({ top: px(s.marginTop), bottom: px(s.marginBottom) }))
      Object.assign(x, {
        marginTop: px(cs.marginTop),
        marginBottom: px(cs.marginBottom),
        padTop: px(cs.paddingTop) + px(cs.borderTopWidth),
        padBottom: px(cs.paddingBottom) + px(cs.borderBottomWidth),
        sides: [cs, ...outer].reduce((a, s) => a + side(s), 0),
        // כמה נשאר בין הפסקה לקצה הטור מכל צד; שלילי – היא יוצאת ממנו
        room: ['Start', 'End'].map(k =>
          [cs, ...outer].reduce((a, s) => a + px(s['marginInline' + k]) + px(s['paddingInline' + k]), 0)
        ),
        indent: x.runIn ? 0 : px(cs.textIndent),
        label: labelLook(x.wrap, x.probe),
        space: x.runIn ? new Style(cs, false).width(' ') : 0,
        word: px(cs.wordSpacing),
        align: cs.textAlign,
        lastAlign: cs.textAlignLast
      })
      x.read = true
    }
    for (const s of inline) {
      s.style = new Style(getComputedStyle(s.probe), s.chain.length > 0)
      // רווח פנימי של ציון (docCSS) נוסף לרוחב הטקסט שלו
      for (let e = s.probe; e !== s.block.probe; e = e.parentElement) {
        const cs = getComputedStyle(e)
        s.start += px(cs.paddingInlineStart) + px(cs.marginInlineStart) + px(cs.borderInlineStartWidth)
        s.end += px(cs.paddingInlineEnd) + px(cs.marginInlineEnd) + px(cs.borderInlineEndWidth)
      }
      s.probe = null
    }
    for (const x of this.blockStyles.values()) x.probe = null
    for (const p of pieces) p.remove()
  }

  readSolid(blocks) {
    const pieces = blocks.map(b => {
      const piece = make('div', 'flow-piece')
      piece.append(b.wrap?.length ? wrapped(b.wrap, b.el) : b.el)
      this.host.append(piece)
      return piece
    })
    // הזחת טאבים וצורת הפסקה נקבעות אחרי שהבלוק עומד בדף
    pieces.forEach((p, i) => blocks[i].node.isTextblock && this.typeset?.(p))
    // וכך גם הטאבים שבתאי טבלה ובדף שער
    fitTabs(pieces.flatMap((p, i) => (blocks[i].node.isTextblock ? [] : [...p.querySelectorAll('.blk.tabfit')])))
    const px = v => Math.max(0, parseFloat(v) || 0)
    const outers = blocks.map(b => {
      const out = []
      for (let e = b.el.parentElement; out.length < (b.wrap?.length || 0); e = e.parentElement) {
        const cs = getComputedStyle(e)
        out.unshift({ top: px(cs.marginTop), bottom: px(cs.marginBottom) })
      }
      return out
    })
    const boxes = blocks.map(b => {
      const cs = getComputedStyle(b.el)
      // כמה שורות יש בפסקה שלא מתחלקת, למספור השורות
      if (b.node.isTextblock && !b.note) b.textLines = textLines(b.el).length
      return { box: b.el.getBoundingClientRect(), top: px(cs.marginTop), bottom: px(cs.marginBottom) }
    })
    const hs = pieces.map(
      (p, i) =>
        p.getBoundingClientRect().height -
        boxes[i].top -
        boxes[i].bottom -
        outers[i].reduce((a, w) => a + w.top + w.bottom, 0)
    )
    // כותרת לא מסיימת טור, ולכן קו הבסיס נחוץ רק בפסקה ריקה
    const marks = blocks.map(b => (b.note || b.node.type.name !== 'paragraph' ? null : baseMark(b.el)))
    const bases = marks.map((m, i) => m && m.getBoundingClientRect().bottom - boxes[i].box.top)
    for (const m of marks) m?.remove()
    blocks.forEach((b, i) => {
      this.margins(b, boxes[i].top, boxes[i].bottom, outers[i])
      if (b.rows) this.rowLines(b, boxes[i].box)
      else {
        const lanes = b.note ? [] : b.notes.map(x => x.lane)
        b.lines = [{ h: hs[i], base: bases[i] ?? hs[i], from: 0, to: b.size, notes: lanes }]
        Object.assign(b, { padTop: 0, padBottom: 0, enter: 0 })
      }
      Object.assign(b, { top: b.outTop + b.padTop, bottom: b.outBottom + b.padBottom })
    })
    for (const p of pieces) p.remove()
  }
  // שורה לכל יחידה של טבלה או של תוכן עניינים, עם הביאורים שבה
  rowLines(b, box) {
    b.boxWidth = box.width
    const heights = readRows(b, box, this.tallRow),
      { ends, list } = b.rows
    let from = 0,
      k = 0
    // ציון שבשורה מחולקת – בחלק שבו הוא נראה
    const until = b.notes.map(({ off, id }) => {
      const i = ends ? ends.findIndex(e => off < e) : off,
        { tall, part } = list[i] || {}
      if (!tall) return i
      const mark = tall.tr.querySelector(`[data-nid="${CSS.escape(id)}"]`)
      return i - part + (mark ? tall.partOf(mark) : 0)
    })
    // בשורה מחולקת המקום של הציון לפי התוכן אינו המקום שבו הוא נראה
    b.marks = until.map(i => (i ? (ends ? ends[i - 1] : i) : 0))
    b.lines = heights.map((h, i) => {
      const to = ends ? ends[i] : i + 1,
        notes = []
      while (k < b.notes.length && until[k] <= i) notes.push(b.notes[k++].lane)
      const line = { h, base: h, from, to, notes }
      from = to
      return line
    })
    b.lines.at(-1).to = b.size
  }

  // ---- קטעים שאפשר לשבור אחריהם ----
  segment(b) {
    const T = b.text,
      runs = b.runs,
      seg = (b.seg = [])
    b.odd = false
    if (!T) return
    b.lineWidth = this.width - b.style.sides
    let narrow = b.lineWidth - Math.max(0, b.style.indent) - this.tight
    if (narrow - (b.shape?.inset || 0) < this.least) throw notSupported('פסקה צרה מאוד')
    const cuts = []
    this.breaks.adoptText(T)
    let a = this.breaks.first(),
      z
    while ((z = this.breaks.next()) !== -1) {
      // מנתח השורות של הדפדפן מתיר שבירה גם בין מקף לספרה שאחריו
      const m = /[0-9A-Za-z]-(?=[0-9])/g
      const part = T.slice(a, z)
      for (let x; (x = m.exec(part));) cuts.push(a + x.index + 2)
      cuts.push(z)
      a = z
    }
    let ri = 0,
      from = 0
    for (const to of cuts) {
      while (ri < runs.length - 1 && runs[ri].start + runs[ri].len <= from) ri++
      const last = this.runAt(runs, ri, to - 1)
      // בתוך ציון של ביאור אין שבירה
      if (last.style.style.nowrap && to < last.start + last.len) continue
      let end = to
      while (end > from && SPACE.test(T[end - 1])) end--
      const s = { from, end, to, w: 0, sp: 0, hard: !!last.br, fixed: false, odd: null, notes: null, hyphen: 0 }
      if (T[to - 1] === SOFT_HYPHEN && to < T.length) s.hyphen = last.style.style.width('-')
      for (let i = ri; i < runs.length && runs[i].start < to; i++) {
        const r = runs[i]
        const x = Math.max(from, r.start),
          y = Math.min(end, r.start + r.len)
        if (r.br) continue
        // ריווח מילים של עיצוב בתוך הפסקה גובר על זה של השורה
        if (r.style.style.word !== b.style.word) s.fixed = true
        if (x === r.start) s.w += r.style.start
        if (r.start + r.len <= Math.max(end, y) && r.start + r.len > from) s.w += r.style.end
        if (y > x) {
          const word = r.style.obj ? '\ufffc' : r.n.data.slice(x - r.start, y - r.start)
          // גם רווח בתוך קטע שלא נשבר מושפע מ-word-spacing; הוא מגביל את הכיווץ,
          // אבל אינו נספר כרווח בין קטעים בחישוב החיסכון.
          if (this.shrink && /[ \u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/.test(word)) {
            const style = r.style.style
            if (style.odd || /[\u1680\u2000-\u200a\u202f\u205f\u3000]/.test(word)) s.fixed = true
            else {
              const ordinary = word.includes(' ') ? style.width(' ') : Infinity
              const hard = word.includes('\u00a0') ? style.width('\u00a0') : Infinity
              // מרווח ביטחון לעיגול המדידה של הרווח בתוך הטקסט.
              s.innerSpace = Math.min(s.innerSpace ?? Infinity, Math.max(0, Math.min(ordinary, hard) - 2 * EPS))
            }
          }
          if (r.style.style.plain(word)) s.w += r.style.style.width(word)
          else {
            const script = scriptBefore(T, x),
              known = r.style.obj ? undefined : r.style.style.seen(word, script)
            if (known !== undefined) s.w += known
            else (s.odd ||= []).push({ r, from: x - r.start, to: y - r.start, word, script })
          }
        }
        if (end < to && !s.sp && end < r.start + r.len) s.sp = r.style.style.width(' ')
      }
      if (s.odd) b.odd = true
      seg.push(s)
      from = to
    }
    this.anchorNotes(b)
    b.narrow = narrow -= b.shape?.inset || 0
    if (!b.odd) this.splitLong(b, narrow)
  }
  runAt(runs, i, at) {
    while (i < runs.length - 1 && runs[i].start + runs[i].len <= at) i++
    return runs[i]
  }

  // הקטע שבו נמצא כל ציון – לפי המיקום בחיבור
  anchorNotes(b) {
    if (b.note || !b.notes.length) return
    let k = 0
    for (const s of b.seg) {
      const end = this.posAt(b, s.to)
      while (k < b.notes.length && b.notes[k].off < end) (s.notes ||= []).push(b.notes[k++].lane)
    }
    for (; k < b.notes.length; k++) (b.seg.at(-1).notes ||= []).push(b.notes[k].lane)
  }
  // המיקום בתוכן הצומת של תו בטקסט הפסקה
  posAt(b, at) {
    if (at >= b.text.length) return b.size
    let lo = 0,
      hi = b.runs.length - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (b.runs[mid].start <= at) lo = mid
      else hi = mid - 1
    }
    const r = b.runs[lo]
    return r.atom || r.br ? r.pos : r.pos + at - r.start
  }

  // מילה רחבה מהשורה מתחילה בשורה חדשה ונחתכת בין אותיות, כמו overflow-wrap: anywhere
  splitLong(b, narrow) {
    if (!b.seg.some(s => s.w > narrow)) return
    const chars = new Intl.Segmenter('he', { granularity: 'grapheme' })
    b.seg = b.seg.flatMap(s => {
      if (s.w <= narrow) return [s]
      const parts = []
      let run = null
      for (const c of chars.segment(b.text.slice(s.from, s.end))) {
        const from = s.from + c.index,
          to = from + c.segment.length,
          r = this.runAt(b.runs, 0, from),
          w =
            (r.style.obj ? 0 : r.style.style.width(c.segment)) +
            (from === r.start ? r.style.start : 0) +
            (to === r.start + r.len ? r.style.end : 0)
        // ציון של ביאור נשאר שלם
        if (r === run && r.style.style.nowrap) {
          const last = parts.at(-1)
          Object.assign(last, { end: to, to, w: last.w + w })
        } else
          parts.push({
            from,
            end: to,
            to,
            w,
            sp: 0,
            hard: false,
            notes: null,
            fixed: s.fixed,
            innerSpace: s.innerSpace,
            hyphen: 0
          })
        run = r
      }
      if (s.odd) {
        const sum = parts.reduce((a, x) => a + x.w, 0) || 1
        for (const x of parts) x.w *= s.w / sum
      }
      parts[0].fresh = true
      Object.assign(parts.at(-1), { to: s.to, sp: s.sp, hard: s.hard, notes: s.notes, hyphen: s.hyphen })
      return parts
    })
  }

  // ספרות, לועזית וסגנונות מיוחדים – נמדדים בפסקה עצמה, בשורה אחת ארוכה
  readInContext(blocks) {
    if (!blocks.length) return
    const holders = blocks.map(b => {
      const piece = make('div', 'flow-piece')
      piece.style.cssText = 'position:absolute;top:0;right:0;white-space:nowrap;width:max-content;contain:layout'
      piece.append(b.el)
      b.ownIndent = b.el.style.textIndent
      b.el.style.textIndent = '0'
      this.host.append(piece)
      return piece
    })
    const range = document.createRange()
    for (const b of blocks)
      for (const s of b.seg)
        for (const { r, from, to, word, script } of s.odd || []) {
          if (r.style.obj) {
            s.w += r.n.getBoundingClientRect().width
            continue
          }
          range.setStart(r.n, from)
          range.setEnd(r.n, to)
          let w = 0
          for (const q of range.getClientRects()) w += q.width
          s.w += w
          r.style.style.keep(word, script, w)
        }
    for (const b of blocks) {
      b.el.style.textIndent = b.ownIndent
      this.splitLong(b, b.narrow)
    }
    for (const h of holders) h.remove()
  }

  // ---- שורות ----
  breakLines(b) {
    const ends = this.evenBreaks(b)
    b.lines = []
    for (let i = 0; i < b.seg.length; i = b.lines.at(-1).next)
      b.lines.push(this.lineFrom(b, i, this.width, 0, 0, 1, ends?.[b.lines.length]))
  }
  /** סוף כל שורה (הקטע שאחריה) כשהרווחים בשורות המיושרות של הפסקה קרובים זה לזה ככל האפשר. שבירה של "כמה שנכנס"
   * ממלאת כל שורה בלי להתחשב בבאה אחריה, ובטור צר זה משאיר שורות עם רווחים גדולים מאוד; כאן מילה עוברת לשורה הבאה
   * כשזה מקטין את הרווחים בשתיהן. אותם כללים כמו ב־lineFrom: מה נכנס בשורה, מעבר שורה ידני ומילה שנחתכה.
   * @returns {number[] | null} null – שבירה רגילה */
  evenBreaks(b) {
    const S = b.seg,
      N = S.length
    if (!this.even || this.shrink || N < 3 || b.style.align !== 'justify') return null
    /** @type {({ cost: number, from: number } | undefined)[]} */
    const best = new Array(N + 1)
    best[0] = { cost: 0, from: -1 }
    for (let i = 0; i < N; i++) {
      const start = best[i]
      if (!start) continue
      const room = this.width - b.style.sides - (i ? 0 : b.style.indent) + EPS
      let x = 0,
        gap = 0,
        spaces = 0
      for (let k = i; k < N; k++) {
        const s = S[k]
        if (k > i && (s.fresh || x + gap + s.w + s.hyphen > room)) break
        spaces += gap
        x += gap + s.w
        gap = x ? spaceAfter(s, S[k + 1], 1) : 0
        // שורה אחרונה, או לפני מעבר שורה ידני, לא נמתחת; שורה של מילה אחת לא יכולה להתיישר
        const last = k + 1 === N || s.hard,
          loose = last ? 0 : spaces ? ((room - x - s.hyphen) / spaces) ** 2 : EVEN_LONE,
          // שורה שנגמרת באמצע צירוף (אחרי מקף) – רק כשזה משפר הרבה
          cost = start.cost + loose + EVEN_LINE + (last || s.sp ? 0 : EVEN_JOINED)
        if (!best[k + 1] || cost < best[k + 1].cost) best[k + 1] = { cost, from: i }
        if (s.hard) break
      }
    }
    const ends = []
    for (let e = N; e > 0; e = best[e].from) ends.unshift(e)
    return ends
  }
  /** השורה שמתחילה בקטע i, ברוחב נתון; next – הקטע שאחריה. start ו־end – כמה השורה צרה מכל צד;
   * scale – הרווחים בין המילים לעומת הרגיל (notes.js); upto – השורה נגמרת לכל המאוחר לפני הקטע הזה (evenBreaks) */
  lineFrom(b, i, width, start = 0, end = 0, scale = 1, upto = b.seg.length) {
    const S = b.seg,
      room = width - b.style.sides - (i ? 0 : b.style.indent) - start - end + EPS,
      notes = [],
      shrink = this.shrink && scale === 1 && b.style.align === 'justify'
    let x = 0,
      gap = 0,
      gaps = 0,
      least = Infinity, // הרווח הצר ביותר בשורה
      fixed = false,
      space = 0,
      k = i
    while (k < upto) {
      const s = S[k]
      fixed ||= s.fixed
      const over = x + gap + s.w + s.hyphen - room
      if (k > i && (s.fresh || over > 0)) {
        const count = gap ? gaps + 1 : gaps,
          most = Math.min(least, gap || Infinity, s.innerSpace ?? Infinity)
        if (s.fresh || !shrink || fixed || !count) break
        if (over > shrinkRoom(count, most) || UNSURE.test(b.text.slice(S[i].from, s.to))) break
      }
      if (gap) {
        gaps++
        least = Math.min(least, gap)
      }
      least = Math.min(least, s.innerSpace ?? Infinity)
      x += gap + s.w
      gap = x ? spaceAfter(s, S[k + 1], scale) : 0 // רווח בתחילת שורה (אחרי מעבר שורה ידני) לא נראה
      space ||= s.sp
      if (s.notes) notes.push(...s.notes)
      k++
      if (s.hard) break
    }
    const z = S[k - 1],
      last = k === S.length || z.hard,
      loose = !fixed && S.slice(i, k).every(s => s.innerSpace == null)
    return {
      a: S[i].from,
      // עם הרווח שבסוף השורה: הוא לא נראה, אבל נחוץ להעתקה ולחישוב המקום של לחיצה
      z: z.to,
      w: x + z.hyphen,
      // כמה להוריד מכל רווח
      squeeze: shrink && gaps && x > room ? (x - room) / gaps : spaceChange(space, scale, last && loose),
      h: 0,
      base: 0,
      // שורה אחרונה בפסקה, או לפני מעבר שורה ידני
      last,
      from: i ? this.posAt(b, S[i].from) : 0,
      to: k === S.length ? b.size : this.posAt(b, z.to),
      next: k,
      start,
      end,
      notes
    }
  }

  /** הגובה של שורה שיש בה חלקים מכמה ביאורים ברצף */
  lineOf(parts) {
    const byBlock = new Map() // סגנון הביאור → הסגנונות שבתוכו
    for (const { block, a, z } of parts) {
      if (!byBlock.has(block.style)) byBlock.set(block.style, new Set())
      for (const r of block.runs) {
        if (r.start >= z) break
        if (r.start + r.len > a) byBlock.get(block.style).add(r.style)
      }
    }
    const key = [...byBlock]
      .map(([s, set]) => s.id + ':' + [...set].map(x => x.id).sort((x, y) => x - y))
      .sort()
      .join('|')
    let h = this.heights.get(key)
    if (!h) {
      const ln = make('div', 'ln run')
      for (const [style, set] of byBlock) {
        const { piece, el } = this.shell(style)
        for (const s of set) this.chain(s, el, 'א')
        ln.append(piece)
      }
      this.host.append(ln)
      const box = ln.getBoundingClientRect()
      this.heights.set(key, (h = { h: box.height, base: baseMark(ln).getBoundingClientRect().bottom - box.top }))
      ln.remove()
    }
    return h
  }

  // גובה שורה תלוי בסגנונות שבה: לכל צירוף – שורה לדוגמה אחת בדף
  readHeights(blocks) {
    const want = [],
      got = []
    for (const b of blocks) {
      let ri = 0
      for (const l of b.lines) {
        while (ri < b.runs.length - 1 && b.runs[ri].start + b.runs[ri].len <= l.a) ri++
        got.push([l, this.heightOf(b, l, ri, want)])
      }
    }
    this.probeHeights(want)
    for (const [l, { h, base }] of got) Object.assign(l, { h, base })
  }
  /** שורה בודדת עם הגובה שלה */
  sized(b, l) {
    const want = [],
      height = this.heightOf(b, l, 0, want)
    this.probeHeights(want)
    return Object.assign(l, { h: height.h, base: height.base })
  }
  heightOf(b, l, ri, want) {
    const set = new Set()
    for (let i = ri; i < b.runs.length && b.runs[i].start < Math.max(l.z, l.a + 1); i++)
      if (b.runs[i].start + b.runs[i].len > l.a) set.add(b.runs[i].style)
    const ids = [...set].map(s => s.id).sort((x, y) => x - y),
      key = b.style.key + '#' + ids.join(',')
    let height = this.heights.get(key)
    if (!height) {
      this.heights.set(key, (height = { h: 0, base: 0, block: b.style, set }))
      want.push(height)
    }
    return height
  }
  probeHeights(want) {
    if (!want.length) return
    const probes = want.map(height => {
      const { piece, el } = this.shell(height.block),
        ln = make('div', 'ln')
      el.append(ln)
      for (const s of height.set) this.chain(s, ln, 'א')
      return { height, piece, ln }
    })
    for (const p of probes) p.height.h = p.ln.getBoundingClientRect().height
    const marks = probes.map(p => baseMark(p.ln))
    probes.forEach(
      (p, i) => (p.height.base = marks[i].getBoundingClientRect().bottom - p.ln.getBoundingClientRect().top)
    )
    for (const p of probes) p.piece.remove()
  }
}
