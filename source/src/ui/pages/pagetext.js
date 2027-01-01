// @ts-check
// הטקסט שבעמוד המעומד מול הטקסט של המסמך, תו מול תו: איפה בעמוד מצויר כל תו, ואיזה תו נמצא בנקודה.
// העימוד לא מצייר הכול (רווחים בסוף שורה, טקסט מוסתר, ערך למפתח), ולכן ההתאמה מדלגת על מה שאין בעמוד

const ATOM = '\ufffc'
// מספרים ותוויות שהעימוד מוסיף, ואינם תווים של הפסקה
const ADDED = '.hnum, .sl, .page-num-tag'
// צומת אחד במסמך שמצויר כאלמנט: ציון של ביאור, הפניה, תמונה בשורה
const OBJECT = '.nmark, .nhid, .xref, .capno, .fl-mark, .cite, .ixe, .inl-note, .pw-nested-text, .word-object, .inpic'
/** הטקסט של ביאור בעמוד, ולא הציון שלו */
export const NOTE = '.flow-note[data-nid], .sn[data-nid]'
// רווח, מקף אופציונלי וניקוד יכולים להיות במסמך ולא בעמוד
const MAY_MISS = /[\s\u00ad\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7]/
const LTR = /[A-Za-z0-9\u00c0-\u024f]/
const WORD = /[\p{L}\p{M}\p{N}'"׳״]/u
const MAX_PATCH = 200

/**
 * @typedef {{ chars: string[], at: number[], absent: boolean[], ids: (string | null)[], size: number }} Letters
 *   התווים של פסקה והמקום של כל אחד בה; absent – טקסט מוסתר
 * @typedef {{ n: Text | HTMLElement, index: number[] }} Part צומת בעמוד, ומספר התו של כל אות שבו
 * @typedef {{ left: number, right: number, top: number, bottom: number }} Box
 * @typedef {{ x: number, top: number, bottom: number, line: HTMLElement | null }} CaretBox
 * @typedef {{ n: Text | HTMLElement, k: number, index: number, host: HTMLElement, box: DOMRect }} Spot
 */

/** @type {WeakMap<object, Letters>} */
const known = new WeakMap()

/** @param {import('prosemirror-model').Node} node @returns {Letters} */
export function lettersOf(node) {
  let l = known.get(node)
  if (l) return l
  l = { chars: [], at: [], absent: [], ids: [], size: node.content.size }
  node.forEach((child, offset) => {
    const text = child.isText ? child.text || '' : child.type.name === 'hard_break' ? '\n' : ATOM,
      absent = child.marks.some(m => m.type.name === 'hidden')
    for (let i = 0; i < text.length; i++) {
      l.chars.push(text[i])
      l.at.push(offset + i)
      l.absent.push(absent)
      l.ids.push(text[i] === ATOM ? child.attrs.id || null : null)
    }
  })
  known.set(node, l)
  return l
}

/** מספר התו הראשון שמקומו בפסקה pos או אחריו @param {Letters} l @param {number} pos */
export function indexAt(l, pos) {
  let low = 0,
    high = l.at.length
  while (low < high) {
    const mid = (low + high) >> 1
    if (l.at[mid] < pos) low = mid + 1
    else high = mid
  }
  return low
}

/** @param {Letters} l @param {number} index */
export const offsetAt = (l, index) => (index < l.at.length ? l.at[Math.max(0, index)] : l.size)

/** המילה שסביב התו @param {Letters} l @param {number} index @returns {[number, number]} */
export function wordAround(l, index) {
  const is = i => i >= 0 && i < l.chars.length && WORD.test(l.chars[i])
  let a = is(index) ? index : is(index - 1) ? index - 1 : -1
  if (a < 0) return [index, Math.min(index + 1, l.chars.length)]
  let z = a + 1
  while (is(a - 1)) a--
  while (is(z)) z++
  // מירכאות שסביב המילה אינן חלק ממנה, ובתוכה (רש"י) כן
  while (z - a > 1 && /['"]/.test(l.chars[a])) a++
  while (z - a > 1 && /["]/.test(l.chars[z - 1])) z--
  return [a, z]
}

/** @param {Node} n @param {number} k */
function boxOf(n, k) {
  if (n instanceof HTMLElement) return n.getBoundingClientRect()
  const r = document.createRange()
  r.setStart(n, k)
  r.setEnd(n, k + 1)
  return r.getBoundingClientRect()
}
/** המלבן של הטקסט עצמו, בלי השוליים שלידו @param {HTMLElement} e */
export function textBox(e) {
  const r = document.createRange()
  r.selectNodeContents(e)
  return r.getBoundingClientRect()
}
/** @param {Node} n @returns {HTMLElement | null} */
const lineOf = n => {
  const e = n instanceof HTMLElement ? n : n.parentElement
  return /** @type {HTMLElement | null} */ (e?.closest('.ln.run') || e?.closest('.ln') || null)
}
const ltrAt = (n, k) => n.nodeType === Node.TEXT_NODE && LTR.test(/** @type {Text} */ (n).data[k] || '')

export class PageText {
  /** @param {HTMLElement} wrap */
  constructor(wrap) {
    this.wrap = wrap
    /** @type {WeakMap<HTMLElement, { node: object, parts: Part[] }>} */
    this.parts = new WeakMap()
  }

  /** האלמנטים שבהם מצוירת הפסקה או הביאור (כשהיא נחלקת בין עמודים – יותר מאחד) @param {string} id @returns {HTMLElement[]} */
  hosts(id) {
    const key = CSS.escape(id),
      find = (/** @type {string} */ name) =>
        /** @type {HTMLElement[]} */ ([...this.wrap.querySelectorAll(`[${name}="${key}"]`)]).filter(e =>
          e.closest('.page')
        ),
      blocks = find('data-bid')
    return blocks.length ? blocks : find('data-nid').filter(e => e.matches(NOTE))
  }

  /** @param {HTMLElement} host @param {import('prosemirror-model').Node} node @returns {Part[]} */
  partsOf(host, node) {
    const old = this.parts.get(host)
    if (old?.node === node) return old.parts
    const l = lettersOf(node),
      piece = /** @type {HTMLElement | null} */ (host.closest('.flow-piece')),
      // פסקה בתוך טבלה או מסגרת: המקום שרשום בקטע הוא של הטבלה
      from =
        piece && piece.dataset.flowId === (host.dataset.bid || piece.dataset.flowId) ? +(piece.dataset.from || 0) : 0
    /** @type {Part[]} */
    const parts = []
    let i = indexAt(l, from)
    const letter = c => {
      if (l.chars[i] === c && !l.absent[i]) return i++
      let j = i
      while (j < l.chars.length && (l.chars[j] !== c || l.absent[j])) {
        if (!l.absent[j] && l.chars[j] !== ATOM && !MAY_MISS.test(l.chars[j])) break
        j++
      }
      if (j < l.chars.length && l.chars[j] === c) i = j + 1
      // תו שהעימוד שינה או הוסיף: נשארים במקום, וסופרים אותו רק כשהוא בא במקום תו
      else if (/[-\u200e]/.test(c) || i >= l.chars.length) return Math.min(i, l.chars.length)
      else {
        while (j > i && /\s/.test(c) && !/\s/.test(l.chars[i])) i++
        return i++
      }
      return j
    }
    const object = e => {
      const id = e.dataset.nid
      for (let j = i; j < l.chars.length; j++) {
        if (l.chars[j] === ATOM && !l.absent[j] && (!id || l.ids[j] === id)) {
          i = j + 1
          return j
        }
        if (!id && l.chars[j] !== ATOM && !l.absent[j] && !MAY_MISS.test(l.chars[j])) break
      }
      return -1
    }
    const walk = parent => {
      for (const n of parent.childNodes) {
        if (n instanceof Text) {
          if (n.data) parts.push({ n, index: Array.from({ length: n.data.length }, (_, k) => letter(n.data[k])) })
        } else if (n instanceof HTMLElement && !n.matches(ADDED)) {
          if (n.matches(OBJECT)) {
            const index = object(n)
            if (index >= 0) parts.push({ n, index: [index] })
          } else walk(n)
        }
      }
    }
    walk(host)
    this.parts.set(host, { node, parts })
    return parts
  }

  /**
   * התו המצויר הקרוב ל־index: ממנו והלאה, או (back) ממנו ואחורה.
   * לרווח בסוף שורה הדפדפן נותן גובה בלי רוחב, והוא אינו נחשב מצויר
   * @param {string} id @param {import('prosemirror-model').Node} node @param {number} index @param {boolean} [back]
   * @returns {Spot | null}
   */
  drawn(id, node, index, back = false) {
    /** @type {Spot | null} */
    let best = null
    for (const host of this.hosts(id))
      for (const { n, index: map } of this.partsOf(host, node)) {
        if (back ? map[0] > index : map[map.length - 1] < index) continue
        for (let step = 0; step < map.length; step++) {
          const k = back ? map.length - 1 - step : step,
            at = map[k]
          if (back ? at > index : at < index) continue
          if (best && (back ? at <= best.index : at >= best.index)) break
          const box = boxOf(n, k)
          if (!box.height || (!box.width && (n instanceof HTMLElement || /\s/.test(n.data[k])))) continue
          best = { n, k, index: at, host, box }
          break
        }
      }
    return best
  }

  /** הגובה של הטקסט בשורה: ציון מוגבה או תמונה לא קובעים את גובה הסמן @param {Spot} spot @param {import('prosemirror-model').Node} node */
  tall(spot, node) {
    if (!(spot.n instanceof HTMLElement)) return spot.box
    const line = lineOf(spot.n)
    for (const { n } of this.partsOf(spot.host, node).filter(p => p.n instanceof Text && lineOf(p.n) === line)) {
      const k = /** @type {Text} */ (n).data.search(/\S/),
        box = k >= 0 && boxOf(n, k)
      if (box && box.height && box.top < spot.box.bottom && box.bottom > spot.box.top) return box
    }
    return spot.box
  }

  /**
   * הסמן שלפני התו index. atEnd – להעמיד אותו בסוף השורה שלפניו גם כשהתו עצמו פותח שורה חדשה
   * @param {string} id @param {import('prosemirror-model').Node} node @param {number} index @param {boolean} [atEnd]
   * @returns {CaretBox | null}
   */
  caret(id, node, index, atEnd = false) {
    const next = this.drawn(id, node, index)
    /** @type {CaretBox | null} */
    let start = null
    if (next) {
      const { top, bottom } = this.tall(next, node)
      const line = lineOf(next.n),
        ltr = ltrAt(next.n, next.k)
      start = { x: ltr ? next.box.left : next.box.right, top, bottom, line }
      // מספר או מילה לועזית בתחילת השורה: הסמן בקצה של השורה לפי כיוון הפסקה
      if (line && !line.matches('.run') && ltr === (getComputedStyle(line).direction === 'rtl')) {
        const first = this.ends(id, node, line, top, bottom)[0],
          all = textBox(line)
        if (index <= first) start.x = ltr ? all.right : all.left
      }
      if (next.index === index && !atEnd) return start
    }
    const last = index > 0 ? this.drawn(id, node, index - 1, true) : null
    if (last) {
      const line = lineOf(last.n),
        { top, bottom } = this.tall(last, node),
        sameLine = start && start.line === line && start.top < bottom && start.bottom > top,
        frame = (line || last.host).getBoundingClientRect(),
        rtl = getComputedStyle(line || last.host).direction === 'rtl',
        ltr = ltrAt(last.n, last.k)
      let x = ltr ? last.box.right : last.box.left
      const spaces = sameLine
        ? false
        : lettersOf(node)
            .chars.slice(last.index + 1, index)
            .some(c => /\s/.test(c))
      // בסוף השורה הסמן בקצה שלה לפי כיוון הפסקה, גם אחרי מספר או מילה לועזית
      if (!sameLine && ltr === rtl && !line?.matches('.run')) {
        const all = textBox(line || last.host)
        x = rtl ? all.left : all.right
      }
      // הסמן זז ברוחב רווח אחד גם כשהוקלדו כמה, כי בעמוד רווחים רצופים מוצגים כרווח אחד
      if (spaces) x += spaceWidth(last) * (rtl ? -1 : 1)
      // הסמן לא יוצא אל השוליים או אל הטור שליד
      return {
        x: Math.max(Math.min(frame.left, last.box.left), Math.min(Math.max(frame.right, last.box.right), x)),
        top,
        bottom,
        line
      }
    }
    if (start) return start
    const host = this.hosts(id)[0]
    if (!host) return null
    const line = /** @type {HTMLElement | null} */ (host.querySelector('.ln')),
      frame = (line || host).getBoundingClientRect(),
      style = getComputedStyle(line || host),
      rtl = style.direction === 'rtl',
      middle = style.textAlign === 'center',
      // ביאור ריק: אחרי התווית שלו
      label = host.querySelector('.sl')?.getBoundingClientRect(),
      edge = label
        ? rtl
          ? label.left
          : label.right
        : middle
          ? (frame.left + frame.right) / 2
          : rtl
            ? frame.right
            : frame.left,
      x = edge + index * (frame.height || 16) * 0.18 * (rtl ? -1 : 1)
    return { x: Math.max(frame.left, Math.min(frame.right, x)), top: frame.top, bottom: frame.bottom, line }
  }

  /** המלבנים של התווים a עד z בחלק המצויר של הפסקה @returns {DOMRect[]} */
  rects(id, node, a, z) {
    const out = []
    for (const host of this.hosts(id))
      for (const { n, index } of this.partsOf(host, node)) {
        let from = 0,
          to = index.length
        while (from < to && index[from] < a) from++
        while (to > from && index[to - 1] >= z) to--
        if (from === to) continue
        if (n instanceof HTMLElement) out.push(n.getBoundingClientRect())
        else {
          const r = document.createRange()
          r.setStart(n, from)
          r.setEnd(n, to)
          out.push(...r.getClientRects())
        }
      }
    return out.filter(r => r.width > 0.5)
  }

  /**
   * המקום הקרוב לנקודה מבין האלמנטים
   * @param {{ host: HTMLElement, id: string, node: import('prosemirror-model').Node, within?: Element }[]} among
   * @param {number} x @param {number} y
   * @returns {{ id: string, index: number, host: HTMLElement } | null}
   */
  nearest(among, x, y) {
    let best = null,
      least = Infinity
    // מרחק לגובה נחשב הרבה יותר: לחיצה בשוליים שליד השורה שייכת לשורה
    const far = (/** @type {Box} */ r) =>
      Math.max(0, r.top - y, y - r.bottom) * 50 + Math.max(0, r.left - x, x - r.right)
    for (const { host, id, node, within } of among) {
      const parts = this.partsOf(host, node).filter(p => !within || within.contains(p.n))
      if (!parts.length) {
        const d = far((within || host).getBoundingClientRect())
        if (d < least) {
          least = d
          best = { id, index: 0, host }
        }
        continue
      }
      for (const { n, index } of parts) {
        const r = document.createRange()
        r.selectNodeContents(n)
        const all = n instanceof HTMLElement ? [n.getBoundingClientRect()] : [...r.getClientRects()]
        if (!all.some(q => far(q) < least)) continue
        for (let k = 0; k < index.length; k++) {
          const box = boxOf(n, k)
          if (!box.width) continue
          const d = far(box)
          if (d >= least) continue
          least = d
          const right = x > (box.left + box.right) / 2
          best = { id, index: index[k] + (right === ltrAt(n, k) ? 1 : 0), host }
        }
      }
    }
    return best
  }

  /** התו הראשון בשורה והמקום שאחרי האחרון שבה. בלי line – השורה לפי הגובה, בפסקה שהדפדפן שבר לשורות */
  ends(id, node, line, top, bottom) {
    const l = lettersOf(node),
      y = (top + bottom) / 2
    let a = Infinity,
      z = -1
    for (const host of this.hosts(id))
      for (const { n, index } of this.partsOf(host, node)) {
        if (line && !line.contains(n)) continue
        for (let k = 0; k < index.length; k++) {
          if (!line) {
            const box = boxOf(n, k)
            if (!box.width || box.top > y || box.bottom < y) continue
          }
          a = Math.min(a, index[k])
          z = Math.max(z, index[k] + 1)
        }
      }
    if (z < 0) return [0, l.chars.length]
    const blank = (from, to) => l.chars.slice(from, to).every(c => /\s/.test(c))
    if (blank(0, a)) a = 0
    if (blank(z, l.chars.length)) z = l.chars.length
    // המקום שאחרי הרווח שבסוף השורה הוא כבר תחילת השורה הבאה
    else while (z > a && /\s/.test(l.chars[z - 1])) z--
    return [a, z]
  }

  /**
   * הקלדה ומחיקה נראות מיד בשורה, עוד לפני העימוד. false – השינוי לא יוצג עד העימוד
   * @param {string} id @param {import('prosemirror-model').Node} before @param {import('prosemirror-model').Node} after
   */
  patch(id, before, after) {
    const old = lettersOf(before),
      now = lettersOf(after),
      most = Math.min(old.chars.length, now.chars.length),
      hosts = this.hosts(id)
    let a = 0,
      tail = 0
    while (a < most && old.chars[a] === now.chars[a] && old.ids[a] === now.ids[a]) a++
    while (tail < most - a && old.chars[old.chars.length - 1 - tail] === now.chars[now.chars.length - 1 - tail]) tail++
    const end = old.chars.length - tail,
      added = now.chars.slice(a, now.chars.length - tail),
      gone = old.chars.slice(a, end)
    if (!hosts.length || (!added.length && !gone.length)) return true
    if (added.length > MAX_PATCH || gone.length > MAX_PATCH || [...added, ...gone].some(c => c === ATOM || c === '\n'))
      return false
    let text = added.join('')
    const last = a > 0 ? this.drawn(id, before, a - 1, true) : null,
      next = last?.index === a - 1 ? null : this.drawn(id, before, a),
      spot = next?.index === a ? next : last || next
    /** @type {{ n: Text, from: number, count: number }[]} */
    const cuts = []
    for (const host of hosts)
      for (const { n, index } of this.partsOf(host, before)) {
        if (!(n instanceof Text)) continue
        const from = index.findIndex(i => i >= a && i < end),
          count = index.filter(i => i >= a && i < end).length
        if (count) cuts.push({ n, from, count })
      }
    if (!spot) {
      // פסקה ריקה: שורה שיש בה רק מעבר שורה
      const line = hosts[0].querySelector('.ln') || hosts[0]
      if (line.querySelector('*:not(br)')) return false
      line.replaceChildren(text)
      return true
    }
    const after_ = spot === last
    // רווחים שנכתבו קודם בסוף השורה לא מצוירים, ומופיעים עם האות שאחריהם
    if (after_) text = old.chars.slice(spot.index + 1, a).join('') + text
    let place = spot.n,
      offset = spot.k + (after_ ? 1 : 0)
    if (place instanceof HTMLElement) {
      const t = document.createTextNode('')
      if (after_) place.after(t)
      else place.before(t)
      place = t
      offset = 0
    }
    // תווים שאחרי המקום נמחקים לפני ההוספה, ולכן ההיסט שלה לא זז
    for (const { n, from, count } of cuts) n.deleteData(from, count)
    place.insertData(Math.min(offset, place.length), text)
    return true
  }
}

/** רוחב של רווח במידה שהעמוד מוצג בה @param {Spot} spot */
function spaceWidth({ n, host }) {
  const context = document.createElement('canvas').getContext('2d'),
    e = n instanceof HTMLElement ? n.parentElement || n : n.parentElement || host
  if (!context) return 0
  context.font = getComputedStyle(e).font
  const scale = host.offsetWidth ? host.getBoundingClientRect().width / host.offsetWidth : 1
  return context.measureText(' ').width * scale
}
