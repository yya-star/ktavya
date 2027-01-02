// @ts-check
// פסקה שנערכה במצב Word: בקובץ משתנה רק מה שנערך. התוכן הישן והחדש מושווים, והשינויים נכתבים לתוך ה־XML המקורי –
// כך נשארים בו קישורים, הערות (Comments), שינויים במעקב, סימניות, שדות ונוסחאות שהעורך לא מכיר.
import { nodeSig } from '../wordimport.js'
import { readHighlight } from '../../io/highlight.js'
import { hashString } from '../../util.js'
import { slimJSON } from '../../doc/lateattrs.js'
import { shadeColor } from '../../doc/textfx.js'
import { OBJECT_TEXTS } from '../../doc/objectmark.js'
import { isFormula } from '../../io/docx/formula.js'
import { isRuby } from '../../io/docx/ruby.js'
import { ownMark } from '../../io/docx/notemark.js'

const MATH = /\/math$/
const BREAK = 'ktBreak'
const LIMIT = 3e6 // גודל הטבלה בהשוואה; מעבר לזה כל מה שבין ההתחלה לסוף הזהים נחשב לשינוי אחד
const NEAR = 8 // כמה פסקאות סמוכות נבדקות בחלוקה ובצירוף

// ---------- התוכן כרצף: תו לכל אות, ופריט אחד לכל הערה, מעבר שורה או אובייקט ----------
// הערת מגיה ושינוי במעקב אינם עיצוב: הם עומדים ב־XML סביב הריצות (commentPatch.js, trackPatch.js)
const BESIDE = ['comment', 'ins', 'del']
const marksKey = all => {
  const marks = all.filter(m => !BESIDE.includes(m.type.name))
  return marks.length ? hashString(JSON.stringify(marks.map(m => slimJSON(m.toJSON())))) : ''
}
const atomKey = node => node.type.name + ':' + nodeSig(node.mark([]))

/** התוכן של הפסקה בפתיחה, להשוואה בשמירה: [טקסט, עיצוב] או ['', מפתח של פריט] */
export function contentRecord(node) {
  return node.children.map(c => (c.isText ? [c.text, marksKey(c.marks)] : ['', atomKey(c)]))
}

export function oldItems(records) {
  const items = [],
    marks = []
  for (const [text, key] of records.flat()) {
    if (!text) {
      items.push(key)
      marks.push('')
    } else
      for (let i = 0; i < text.length; i++) {
        items.push(text[i])
        marks.push(key)
      }
  }
  return { items, marks }
}

export function newItems(nodes) {
  const items = [],
    marks = [],
    where = [],
    links = []
  nodes.forEach((node, n) => {
    if (n) {
      items.push(BREAK)
      marks.push('')
      where.push(null)
      links.push(false)
    }
    node.forEach((c, pos) => {
      const key = c.isText ? marksKey(c.marks) : ''
      const linked = c.isText && c.marks.some(m => m.type.name === 'link' && m.attrs.href)
      for (let i = 0; i < (c.isText ? c.text.length : 1); i++) {
        items.push(c.isText ? c.text[i] : atomKey(c))
        marks.push(key)
        where.push({ n, from: pos + i, to: c.isText ? pos + i + 1 : pos + c.nodeSize })
        links.push(linked)
      }
    })
  })
  return { items, marks, where, links }
}

const isChar = item => item.length === 1
const isLetter = item => isChar(item) && /[\p{L}\p{M}\p{N}]/u.test(item)
// תווים שנכתבים ב־Word כאלמנט משלהם ולא כחלק מהטקסט
const isOwnElement = item => item === '\u00ad' || item === '\u2011'
export const isSpace = item => isChar(item) && /\s/.test(item)

// מילים ולא אותיות: השוואה לפי אותיות מוצאת התאמות מקריות בתוך מילים שונות
function words(items) {
  const out = []
  let i = 0
  while (i < items.length) {
    let j = i + 1
    if (isLetter(items[i])) while (j < items.length && isLetter(items[j])) j++
    out.push({ at: i, size: j - i, key: j - i > 1 ? items.slice(i, j).join('') : items[i] })
    i = j
  }
  return out
}

/** לכל פריט ישן – המקום שלו בתוכן החדש, או ‎-1 */
export function match(before, after) {
  const map = new Int32Array(before.length).fill(-1)
  const a = words(before),
    b = words(after)
  let start = 0,
    endA = a.length,
    endB = b.length
  const keep = (x, y) => {
    for (let i = 0; i < x.size; i++) map[x.at + i] = y.at + i
  }
  while (start < endA && start < endB && a[start].key === b[start].key) keep(a[start], b[start++])
  while (endA > start && endB > start && a[endA - 1].key === b[endB - 1].key) keep(a[--endA], b[--endB])
  const n = endA - start,
    m = endB - start
  if (n && m && n * m <= LIMIT) {
    const w = m + 1,
      best = new Uint16Array((n + 1) * w)
    for (let i = n - 1; i >= 0; i--)
      for (let j = m - 1; j >= 0; j--)
        best[i * w + j] =
          a[start + i].key === b[start + j].key
            ? best[(i + 1) * w + j + 1] + 1
            : Math.max(best[(i + 1) * w + j], best[i * w + j + 1])
    for (let i = 0, j = 0; i < n && j < m;) {
      if (a[start + i].key === b[start + j].key) keep(a[start + i++], b[start + j++])
      else if (best[(i + 1) * w + j] >= best[i * w + j + 1]) i++
      else j++
    }
  }
  // רווחים בלבד אינם המשך של אותו טקסט
  if (!before.some((item, i) => map[i] >= 0 && !isSpace(item))) return map.fill(-1)
  // אות שנוספה בתוך מילה: שאר המילה נשארת
  for (const h of hunks(map, after.length)) {
    let { a: a1, b: b1, c: c1, d: d1 } = h
    while (a1 < b1 && c1 < d1 && before[a1] === after[c1]) map[a1++] = c1++
    while (b1 > a1 && d1 > c1 && before[b1 - 1] === after[d1 - 1]) map[--b1] = --d1
  }
  return map
}

/** הקטעים שהשתנו: ‎[a,b) בתוכן הישן הוחלף ב־‎[c,d) בחדש */
function hunks(map, size) {
  const out = []
  let a = 0,
    c = 0
  for (let i = 0; i <= map.length; i++) {
    const to = i < map.length ? map[i] : size
    if (to < 0) continue
    if (i > a || to > c) out.push({ a, b: i, c, d: to })
    a = i + 1
    c = to + 1
  }
  return out
}

// ---------- ה־XML המקורי ----------
const isWord = node => !!node.namespaceURI && /wordprocessingml/.test(node.namespaceURI)
export const is = (node, ...names) => !!node && isWord(node) && names.includes(node.localName)
const attr = (node, name) => node.getAttributeNS(node.namespaceURI, name)
export const attrOf = attr
export const parseIn = (/** @type {string} */ root, /** @type {string} */ xml) =>
  new DOMParser().parseFromString(root + xml + '</w:document>', 'application/xml')
const up = (node, test) => {
  let at = node
  while (at && !test(at)) at = at.parentElement
  return at
}
export const inside = (node, name) => up(node, n => is(n, name))
const HIDDEN = ['pPr', 'rPr', 'sdtPr', 'instrText', 'delInstrText'],
  ERASED = ['del', 'moveFrom', 'delText']
const DRAWN = ['AlternateContent', 'drawing', 'pict', 'object']

/**
 * החלקים שמציגים תוכן, לפי הסדר, כמו שהקריאה מפרקת אותם (inline ב־io/docx/read.js).
 * tracked – גם טקסט שנמחק במעקב הוא חלק מהתוכן; בטיוטה מגרסה קודמת הוא לא נקרא.
 * whole – אלמנט שעריכה בתוכו מחליפה אותו כולו: נוסחה, שדה פשוט, פקד שקשור לנתונים.
 */
export const readUnits = (paragraph, items, tracked = false) =>
  unitsOf(paragraph, items, tracked, true) || unitsOf(paragraph, items, tracked, false)
/** marks – הסימן של הערה הוא חלק מהציון שלה. בטיוטה מגרסה קודמת הוא נקרא כטקסט */
function unitsOf(paragraph, items, tracked, marks) {
  const units = [],
    skip = new Set()
  let at = 0
  const add = (el, size, whole) => {
    const last = units.at(-1)
    if (whole && last?.whole === whole) last.size += size
    else units.push({ el, at, size, whole, text: is(el, 't') && !whole })
    at += size
  }
  const same = text => {
    for (let i = 0; i < text.length; i++) if (items[at + i] !== text[i]) return false
    return true
  }
  const walk = (parent, whole) => {
    for (const el of parent.children) {
      if (skip.has(el) || is(el, ...HIDDEN) || (!tracked && is(el, ...ERASED))) continue
      // מעבר עמוד שנמחק אינו נקרא
      if (is(el, 'br') && attr(el, 'type') === 'page' && (inside(el, 'del') || inside(el, 'moveFrom'))) continue
      const name = el.localName
      // מה שנוסף כאן ונכתב כשדה: פריט אחד. בלי זה הפסקה הייתה נכתבת מחדש, ומה שהעורך לא מציג בה היה אובד
      if (!whole && isOwnField(el, items[at])) {
        add(el, 1, el)
        continue
      }
      if (isFormula(el) && /^word_object:/.test(items[at] || '')) {
        add(el, 1, whole || el)
        continue
      }
      if (isRuby(el) && /^word_object:/.test(items[at] || '')) {
        add(el, 1, whole)
        continue
      }
      if (DRAWN.includes(name)) {
        if (/^(word_object|inline_image):/.test(items[at] || '')) add(el, 1, whole)
        else {
          const mark = OBJECT_TEXTS.find(same)
          if (!mark) return false
          add(el, mark.length, whole || el)
        }
        continue
      }
      let text = null
      if ((name === 't' && (isWord(el) || MATH.test(el.namespaceURI))) || is(el, 'delText')) text = el.textContent
      else if (is(el, 'tab')) text = '\t'
      else if (is(el, 'noBreakHyphen')) text = '\u2011'
      // בטיוטה שנפתחה לפני שהמקף האופציונלי נקרא, הוא חסר בתוכן
      else if (is(el, 'softHyphen')) text = items[at] === '\u00ad' ? '\u00ad' : ''
      else if (is(el, 'sym')) {
        const code = parseInt(attr(el, 'char') || '', 16)
        text = code && !(code >= 0xf000 && code <= 0xf0ff) ? String.fromCodePoint(code) : ''
      }
      if (text != null) {
        if (!same(text)) return false
        if (text) add(el, text.length, whole)
      } else if (is(el, 'br', 'cr')) {
        if (!items[at]?.startsWith('hard_break:')) return false
        add(el, 1, whole)
      } else if (is(el, 'footnoteReference', 'endnoteReference')) {
        if (!items[at]?.startsWith('note:')) return false
        const own = marks ? ownMark(el) : null
        if (own) for (const part of own.parts) skip.add(part)
        add(el, 1, whole || own?.run || null)
      } else {
        const bound = is(el, 'sdt') && [...el.children].some(c => is(c, 'sdtPr') && [...c.children].some(isBinding))
        const computed = is(el, 'fldSimple') && !LINK.test(attr(el, 'instr') || '')
        const sealed = bound || computed || is(el, 'ruby') || (MATH.test(el.namespaceURI) && /^oMath/.test(name))
        if (!walk(el, whole || (sealed ? el : null))) return false
      }
    }
    return true
  }
  return walk(paragraph, null) && at === items.length ? units : null
}
/** @param {Element} el @param {string} [item] */
function isOwnField(el, item) {
  if (/^(?:xref|seq|cite):/.test(item || '')) return is(el, 'fldSimple')
  return /^index_entry:/.test(item || '') && is(el, 'r') && /^\s*XE\b/.test(el.textContent || '') && isWholeField(el)
}
const isWholeField = run => [...run.children].filter(c => is(c, 'fldChar')).length === 2
const isBinding = node => node.localName === 'dataBinding'
const LINK = /^\s*HYPERLINK\b/i // קישור שכתוב כשדה: בשונה משאר השדות, Word לא מחשב מחדש את מה שהוא מציג

// סוף של דבר שהתחיל קודם: טקסט שנכתב אחרי קטע כזה נכנס אחריו
const CLOSING = ['bookmarkEnd', 'commentRangeEnd', 'moveFromRangeEnd', 'moveToRangeEnd', 'permEnd', 'proofErr']
const isClosing = node =>
  is(node, ...CLOSING) ||
  (is(node, 'r') &&
    [...node.children].every(
      c => is(c, 'rPr', 'commentReference') || (is(c, 'fldChar') && attr(c, 'fldCharType') === 'end')
    ) &&
    [...node.children].some(c => !is(c, 'rPr')))

const isEmptyRun = run => is(run, 'r') && [...run.children].every(c => is(c, 'rPr'))
const CONTAINERS = [
  'hyperlink',
  'ins',
  'moveTo',
  'del',
  'moveFrom',
  'smartTag',
  'customXml',
  'fldSimple',
  'sdt',
  'dir',
  'bdo'
]

const HEBREW = /[\u0590-\u05ff]/
const isHollow = el => ![...el.getElementsByTagName('*')].some(c => is(c, 'r') || MATH.test(c.namespaceURI))

// מאפייני ריצה שהעורך לא מציג, לפי הסדר ש־Word דורש
const RUN_ORDER =
  'rStyle rFonts b bCs i iCs caps smallCaps strike dstrike outline shadow emboss imprint noProof snapToGrid vanish webHidden color spacing w kern position sz szCs highlight u effect bdr shd fitText vertAlign rtl cs em lang eastAsianLayout specVanish oMath rPrChange'.split(
    ' '
  )
const UNSEEN = ['emboss', 'imprint', 'noProof', 'webHidden', 'effect', 'em', 'lang', 'fitText', 'rPrChange']
// מאפיין שכובה במפורש מול הסגנון (למשל w:i w:val="0"): העורך לא מציג אותו, ובלעדיו הטקסט היה חוזר לסגנון
const TOGGLES = 'b bCs i iCs caps smallCaps strike dstrike outline shadow vanish'.split(' ')
// מה נשאר מהמאפיינים הישנים כשהעיצוב מוחלף: מה שהעורך לא מציג, ורקע שלא השתנה (גם מרקר שחור או הצללה בדוגמה, שהוא מציג
// בקירוב). במסמך שנפתח בגרסה שעוד לא קראה מסגרת והצללה של תווים (seenShade) הן נשארות גם כשהעורך לא מכיר אותן
function unseenProps(old, made, seenShade, hidden) {
  const shade = props => {
    const el = [...props.children].find(c => is(c, 'shd'))
    return el ? shadeColor(el, attr) : null
  }
  const has = (props, name) => [...props.children].some(c => is(c, name))
  const kept = c =>
    is(c, ...UNSEEN, ...hidden) ||
    (is(c, 'highlight') && readHighlight(old) === readHighlight(made)) ||
    (is(c, 'shd') && (shade(old) === shade(made) || (!seenShade && !shade(made)))) ||
    (is(c, 'bdr') && !seenShade && !has(made, 'bdr')) ||
    (is(c, ...TOGGLES) && /^(?:0|false|off)$/.test(attr(c, 'val') || '') && !has(made, c.localName))
  return [...old.children].filter(kept)
}

export class ParagraphPatch {
  constructor(paragraph, units, parse, seenShade, hidden) {
    this.seenShade = seenShade
    this.hidden = hidden
    this.p = paragraph
    this.units = units
    this.parse = parse
    // מה שהיה ריק מלכתחילה נשאר כמו שהוא
    this.empty = new Set(this.containers().filter(isHollow))
    this.fields = this.readFields()
  }

  containers() {
    return [...this.p.getElementsByTagName('*')].filter(el => is(el, ...CONTAINERS) && !inside(el, 'pPr'))
  }

  // שדות שמתחילים ומסתיימים בפסקה, עם הטווח של מה שהם מציגים
  readFields() {
    const open = [],
      fields = []
    const parts = [...this.p.getElementsByTagName('*')].filter(el => is(el, 'fldChar', 'instrText', 'delInstrText'))
    for (const el of parts) {
      for (const f of open) f.parts.push(el)
      const type = is(el, 'fldChar') ? attr(el, 'fldCharType') : ''
      if (type === 'begin') open.push({ parts: [el] })
      else if (type === 'end' && open.length) {
        const f = open.pop()
        const after = (x, y) => !!(x.compareDocumentPosition(y) & 4)
        const shown = this.units.filter(u => after(f.parts[0], u.el) && after(u.el, el))
        if (shown.length) fields.push({ ...f, from: shown[0].at, to: shown.at(-1).at + shown.at(-1).size })
      }
    }
    return fields
  }

  holder(unit) {
    const el = unit.whole || unit.el
    return inside(el, 'r') || el
  }

  // גבול בין ריצות במקום הזה בתוכן
  cutAt(offset) {
    const i = this.units.findIndex(u => u.at <= offset && offset < u.at + u.size)
    if (i < 0) return
    let unit = this.units[i]
    const run = inside(unit.el, 'r')
    if (unit.whole || !run) return
    if (unit.at < offset) {
      const left = unit.el,
        right = left.cloneNode(false),
        text = left.textContent,
        size = offset - unit.at
      left.textContent = text.slice(0, size)
      right.textContent = text.slice(size)
      for (const t of [left, right]) t.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve')
      left.after(right)
      unit = { ...unit, el: right, at: offset, size: unit.size - size }
      this.units[i].size = size
      this.units.splice(i + 1, 0, unit)
    }
    if (![...run.children].some(c => !is(c, 'rPr') && c.compareDocumentPosition(unit.el) & 4)) return
    const rest = run.cloneNode(false)
    const props = [...run.children].find(c => is(c, 'rPr'))
    if (props) rest.append(props.cloneNode(true))
    let next = unit.el
    while (next) {
      const el = next
      next = next.nextSibling
      rest.append(el)
    }
    run.after(rest)
  }

  // מוציא נקודת הכנסה אל מחוץ לאלמנט שהיא בתוכו, ומחלק אותו לשניים כשיש תוכן משני הצדדים
  lift(point) {
    let { parent, before } = point
    // פקד תוכן אינו נחלק לשניים: הוא נשאר על מה שלפני המקום, וההמשך עומד אחריו
    if (is(parent, 'sdtContent')) {
      const sdt = parent.parentElement,
        outer = sdt.parentElement
      if (before && before === parent.firstElementChild) return { parent: outer, before: sdt }
      const next = before || sdt.nextSibling,
        end = sdt.nextSibling
      while (before) {
        const el = before
        before = before.nextSibling
        outer.insertBefore(el, end)
      }
      return { parent: outer, before: next }
    }
    const outer = parent.parentElement
    if (!before) return { parent: outer, before: parent.nextSibling }
    if (before === parent.firstElementChild) return { parent: outer, before: parent }
    const rest = parent.cloneNode(false)
    while (before) {
      const el = before
      before = before.nextSibling
      rest.append(el)
    }
    parent.after(rest)
    return { parent: outer, before: rest }
  }

  start() {
    let at = this.p.firstElementChild
    while (is(at, 'pPr', 'bookmarkStart')) at = at.nextElementSibling
    return { parent: this.p, before: at }
  }

  point(a, b) {
    const removed = this.units.filter(u => u.at >= a && u.at < b)
    if (removed.length) {
      const first = this.holder(removed[0]),
        last = this.holder(removed.at(-1))
      let at = { parent: first.parentElement, before: first }
      while (!at.parent.contains(last)) at = this.lift(at)
      return at
    }
    const left = this.units.findLast(u => u.at + u.size <= a),
      right = this.units.find(u => u.at >= a)
    if (!left) return this.start()
    const l = this.holder(left),
      r = right && this.holder(right)
    const parent = r ? up(l.parentElement, n => n.contains(r)) : this.p
    let at = up(l, n => n.parentElement === parent).nextElementSibling
    while (at && !(r && at.contains(r)) && isClosing(at)) at = at.nextElementSibling
    return { parent, before: at }
  }

  // טקסט באותו עיצוב נכנס לתוך הריצה הקיימת, ומקבל גם מאפיינים שהעורך לא מכיר
  replaceInside({ a, b }, text) {
    let unit = this.units.find(u => u.at <= a && b <= u.at + u.size && (b > a || u.at < a) && a < u.at + u.size)
    if (!unit && a === b) {
      // בסוף ריצה – רק כשהמקום של טקסט חדש הוא מיד אחריה
      const left = this.units.findLast(u => u.at + u.size === a)
      const at = left && this.point(a, b)
      const run = left && this.holder(left)
      if (run && !run.contains(at.before) && at.parent === run.parentElement && at.before === run.nextElementSibling)
        if (run.lastElementChild === left.el) unit = left
    }
    if (!unit?.text) return false
    const old = unit.el.textContent,
      run = inside(unit.el, 'r')
    if (HEBREW.test(text) && !HEBREW.test(old) && !run?.getElementsByTagName('w:rtl').length) return false
    unit.el.textContent = old.slice(0, a - unit.at) + text + old.slice(b - unit.at)
    unit.el.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve')
    return true
  }

  // xml – מחרוזת לכל פסקה חדשה שהקטע נוגע בה; בין שתיים עובר גבול של פסקה
  replace({ a, b }, xml) {
    this.cutAt(b)
    this.cutAt(a)
    if (xml.some(x => x) || xml.length > 1) {
      let at = this.point(a, b)
      if (xml.some(x => x.includes('<w:hyperlink'))) while (inside(at.parent, 'hyperlink')) at = this.lift(at)
      xml.forEach((x, i) => {
        if (i)
          at.parent.insertBefore(this.p.ownerDocument.createElementNS(this.p.namespaceURI, 'w:' + BREAK), at.before)
        if (x) for (const el of this.parse(x)) at.parent.insertBefore(el, at.before)
      })
    }
    for (const unit of this.units.filter(u => u.at >= a && u.at < b)) this.remove(unit.whole || unit.el)
    this.units = this.units.filter(u => u.at < a || u.at >= b)
  }

  remove(el) {
    const run = el.parentElement
    el.remove()
    if (isEmptyRun(run)) run.remove()
  }

  // אותו טקסט בעיצוב אחר: מתחלפים רק מאפייני הריצה. bare – העיצוב לא השתנה, ויורדים רק הגופן והגודל שהעורך אינו מציג
  restyle(a, b, xml, bare = false) {
    this.cutAt(b)
    this.cutAt(a)
    const made = this.parse(xml).find(el => is(el, 'r'))
    const style = made && [...made.children].find(c => is(c, 'rPr'))
    const runs = new Set(
      this.units.flatMap(u => {
        if (u.at < a || u.at >= b) return []
        if (!u.whole) return [inside(u.el, 'r')]
        // פקד שקשור לנתונים: הטקסט שלו לא משתנה, והעיצוב כן
        return is(u.whole, 'sdt') && u.at + u.size <= b ? [...u.whole.getElementsByTagName('w:r')] : []
      })
    )
    for (const run of runs) {
      if (!run) continue
      const old = [...run.children].find(c => is(c, 'rPr'))
      if (bare) {
        for (const el of old ? [...old.children] : [])
          if (is(el, 'rFonts', 'sz', 'szCs') && ![...(style?.children || [])].some(c => is(c, el.localName)))
            el.remove()
        continue
      }
      const props = style?.cloneNode(true) || run.ownerDocument.createElementNS(run.namespaceURI, 'w:rPr')
      for (const kept of old ? unseenProps(old, props, this.seenShade, this.hidden) : []) {
        const order = RUN_ORDER.indexOf(kept.localName)
        const twin = [...props.children].find(c => c.localName === kept.localName)
        if (twin) {
          if (is(kept, 'shd')) twin.replaceWith(kept) // אותו צבע, בדוגמה המקורית
          continue
        }
        props.insertBefore(kept, [...props.children].find(c => RUN_ORDER.indexOf(c.localName) > order) || null)
      }
      old?.remove()
      if (props.children.length) run.prepend(props)
    }
  }

  /** @param {{ parts: Element[] }} field */
  isLink(field) {
    const code = field.parts.filter(el => is(el, 'instrText')).map(el => el.textContent)
    return LINK.test(code.join(''))
  }

  /** @param {(from: number, to: number) => boolean} gone @param {(from: number, to: number) => boolean} retyped בדיוק במקום הזה נכתב טקסט אחר */
  finish(gone, retyped) {
    // שדה שכל מה שהוא מציג נמחק – נמחק, אחרת Word היה מחזיר את הטקסט בעדכון השדות
    // קישור של מילה אחת נחשב כולו מוחלף גם כשתיקנו בו אות, והטקסט החדש עומד בתוכו
    for (const f of this.fields)
      if (gone(f.from, f.to) && !(this.isLink(f) && retyped(f.from, f.to)))
        for (const el of f.parts) if (el.parentElement) this.remove(el)
    for (const el of this.containers()) {
      if (this.empty.has(el) || !el.isConnected || !isHollow(el)) continue
      const content = is(el, 'sdt') ? [...el.children].find(c => is(c, 'sdtContent')) : el
      el.replaceWith(...(content?.childNodes || []))
    }
  }

  // התוכן של כל פסקה חדשה
  split() {
    const tails = []
    const breaks = [...this.p.getElementsByTagName('*')].filter(el => is(el, BREAK))
    for (const mark of breaks.reverse()) {
      let at = { parent: mark.parentElement, before: mark.nextSibling }
      mark.remove()
      while (at.parent !== this.p) at = this.lift(at)
      const tail = []
      while (at.before) {
        const el = at.before
        at.before = el.nextSibling
        tail.push(el)
        el.remove()
      }
      tails.unshift(tail)
    }
    return [[...this.p.childNodes].filter(el => !is(/** @type {Element} */ (el), 'pPr')), ...tails]
  }
}

/** התוכן של היחידה נשאר רצוף */
function isKept(map, { at, size }) {
  for (let i = 1; i < size; i++) if (map[at] < 0 || map[at + i] !== map[at] + i) return false
  return true
}
/** w:fldSimple ← אותו שדה עם סימוני התחלה, הפרדה וסוף. התוכן שלו נשאר */
function openField(field) {
  const make = name => field.ownerDocument.createElementNS(field.namespaceURI, 'w:' + name),
    char = type => {
      const run = make('r'),
        el = make('fldChar')
      el.setAttributeNS(field.namespaceURI, 'w:fldCharType', type)
      if (type === 'begin')
        for (const name of ['fldLock', 'dirty'])
          if (attr(field, name)) el.setAttributeNS(field.namespaceURI, 'w:' + name, attr(field, name))
      run.append(el)
      return run
    }
  const code = make('instrText'),
    instr = make('r'),
    begin = char('begin')
  code.textContent = attr(field, 'instr') || ''
  code.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve')
  instr.append(code)
  const data = [...field.children].find(c => is(c, 'fldData'))
  if (data) begin.firstChild.append(data)
  field.replaceWith(begin, instr, char('separate'), ...field.childNodes, char('end'))
}

/**
 * @param {any[]} records הפסקאות המקוריות (W.orig), לפי הסדר; יותר מאחת כשפסקאות צורפו
 * @param {any[]} nodes הפסקאות כפי שהן עכשיו; יותר מאחת כשפסקה נחלקה
 * @param {string} root תג הפתיחה של document.xml, עם הגדרות הקידומות
 * @param {{ runs: (node: any) => string, moved?: (node: any) => string | null }} write כתיבת תוכן חדש; moved – כשהוא הגיע ממקום אחר בקובץ
 * @param {boolean} [seenShade] המסמך נפתח בגרסה שמציגה הצללת תווים (w:shd) כצבע רקע
 * @param {string[]} [hidden] מאפייני ריצה נוספים שהעורך לא מציג כאן, ולכן נשארים גם כשהעיצוב מוחלף
 * @param {boolean} [tracked] כמו ב־readUnits
 * @param {boolean[] | null} [only] רק מה שמסומן כאן בתוכן הישן נחשב להמשך של אותו טקסט
 * @returns {string[] | null} התוכן של כל פסקה, בלי מאפייני הפסקה; null כשהמבנה לא מוכר
 */
export function patchContent(
  records,
  nodes,
  root,
  write,
  seenShade = false,
  hidden = [],
  tracked = false,
  only = null
) {
  if (!root || records.some(r => !r?.[4])) return null
  const xml = new DOMParser().parseFromString(
    root + records.map(r => r[1]).join('') + '</w:document>',
    'application/xml'
  )
  const [p, ...joined] = xml.documentElement.children
  if (xml.getElementsByTagName('parsererror').length || joined.length !== records.length - 1) return null
  for (const other of joined) p.append(...[...other.childNodes].filter(n => !is(/** @type {Element} */ (n), 'pPr')))
  const before = oldItems(records.map(r => r[4])),
    after = newItems(nodes)
  let units = readUnits(p, before.items, tracked)
  if (!units) return null
  // סגנון פסקה אחר: גודל וגופן שנכתבו בריצות והיו כמו בסגנון הקודם אינם סימונים בעורך, והטקסט מוצג שם לפי הסגנון החדש
  const styles = records.flatMap(r => Array(oldItems([r[4]]).items.length).fill(styleOf(r)))
  const newLook = i =>
    map[i] >= 0 && styles[i] !== undefined && styles[i] !== (nodes[after.where[map[i]].n].attrs.style ?? null)
  const map = match(only ? before.items.map((x, i) => (only[i] ? x : 'kept:' + i)) : before.items, after.items)
  // עריכה או עיצוב בתוך שדה פשוט: הוא נכתב כשדה רגיל, שאפשר לשנות בו את הטקסט המוצג
  const restyled = u => {
    for (let i = u.at; i < u.at + u.size; i++) if (before.marks[i] !== after.marks[map[i]] || newLook(i)) return true
    return false
  }
  const simple = units.filter(u => is(u.whole, 'fldSimple') && (!isKept(map, u) || restyled(u)))
  if (simple.length) {
    for (const u of simple) openField(u.whole)
    units = readUnits(p, before.items, tracked)
    if (!units) return null
  }
  // קישור שנוסף ברושם נכתב כתוכן חדש
  map.forEach((to, i) => {
    if (to >= 0 && after.links[to]) map[i] = -1
  })
  for (const u of units.filter(u => u.whole)) if (!isKept(map, u)) map.fill(-1, u.at, u.at + u.size)
  const slice = (from, to) => {
    const node = nodes[after.where[from].n]
    return node.copy(node.content.cut(after.where[from].from, after.where[to - 1].to))
  }
  const parse = text => {
    const made = new DOMParser().parseFromString(root + text + '</w:document>', 'application/xml')
    if (made.getElementsByTagName('parsererror').length) throw Error('לא ניתן לשמור את העריכה בפסקה.')
    return [...made.documentElement.children].map(el => xml.importNode(el, true))
  }
  const patch = new ParagraphPatch(p, units, parse, seenShade, hidden)
  // קודם העיצוב ואחר כך הטקסט, ומהסוף להתחלה: המקומות בתוכן הישן נשארים נכונים
  for (let i = map.length; i > 0;) {
    const end = i--
    const look = isChar(before.items[i]) && newLook(i)
    if (map[i] < 0 || (before.marks[i] === after.marks[map[i]] && !look) || !isChar(before.items[i])) continue
    const from = before.marks[i],
      to = after.marks[map[i]]
    while (
      i > 0 &&
      map[i - 1] === map[i] - 1 &&
      before.marks[i - 1] === from &&
      after.marks[map[i - 1]] === to &&
      newLook(i - 1) === look
    )
      i--
    patch.restyle(i, end, write.runs(slice(map[i], map[i] + end - i)), from === to)
  }
  const changes = hunks(map, after.items.length)
  for (const h of [...changes].reverse()) {
    const text = after.items.slice(h.c, h.d).join('')
    const near = h.b > h.a ? before.marks[h.a] : h.a > 0 ? after.marks[map[h.a - 1]] : null
    const plain =
      h.d > h.c &&
      after.items
        .slice(h.c, h.d)
        .every((item, i) => isChar(item) && item >= ' ' && !isOwnElement(item) && after.marks[h.c + i] === near) &&
      !after.links.slice(h.c, h.d).some(Boolean)
    const moved = plain && text.trim().length > 1 ? write.moved?.(slice(h.c, h.d)) : null
    if (plain && !moved && patch.replaceInside(h, text)) continue
    const parts = ['']
    for (let i = h.c; i < h.d;) {
      if (!after.where[i]) {
        parts.push('')
        i++
        continue
      }
      let j = i
      while (j < h.d && after.where[j]) j++
      const node = slice(i, j)
      parts[parts.length - 1] = moved ?? write.moved?.(node) ?? write.runs(node)
      i = j
    }
    patch.replace(h, parts)
  }
  patch.finish(
    (from, to) => map.subarray(from, to).every(x => x < 0),
    (from, to) =>
      changes.some(h => h.a === from && h.b === to && h.d > h.c && !after.links.slice(h.c, h.d).some(Boolean))
  )
  return patch.split().map(content => content.map(el => serialize(el, root)).join(''))
}

/** הסגנון שהיה לפסקה בפתיחה, או undefined כשהוא לא נרשם (הערה, טיוטה מגרסה קודמת) @param {any} record */
const styleOf = record => (record[3]?.attrs ? (record[3].attrs.style ?? null) : undefined)

/** בלי ההגדרות של הקידומות, שכבר כתובות בתג הפתיחה @param {Node} el @param {string} root */
export function serialize(el, root) {
  let text = new XMLSerializer().serializeToString(el)
  for (const [ns] of root.matchAll(/\sxmlns(?::\w+)?="[^"]*"/g)) text = text.split(' ' + ns.trim()).join('')
  return text
}

/**
 * סימונים שאינם תוכן (טווח של הערת מגיה), במקום מסוים בטקסט של פסקה כתובה. שאר הפסקה לא משתנה.
 * @param {string} xml הפסקה כמו שהיא נכתבת @param {any} node אותה פסקה במסמך @param {string} root תג הפתיחה של document.xml
 * @param {{ at: number, xml: string, end: boolean }[]} marks at – המקום בתוכן של הפסקה; end – אחרי מה שלפניו, ולא לפני מה שאחריו
 * @param {boolean} tracked כמו ב־readUnits
 * @returns {string | null} null כשהמבנה לא מוכר */
export function insertInContent(xml, node, root, marks, tracked) {
  const parse = text => new DOMParser().parseFromString(root + text + '</w:document>', 'application/xml')
  const doc = parse(xml),
    [p, ...more] = doc.documentElement.children
  if (!is(p, 'p') || more.length || doc.getElementsByTagName('parsererror').length) return null
  const { items, where } = newItems([node]),
    units = readUnits(p, items, tracked)
  if (!units?.length) return null
  const patch = new ParagraphPatch(p, units, null, false, [])
  for (const mark of marks) {
    const found = where.findIndex(w => w.from >= mark.at),
      at = found < 0 ? items.length : found
    patch.cutAt(at)
    const unit = mark.end
      ? patch.units.findLast(u => u.at < at)
      : patch.units.find(u => u.at + u.size > at) || patch.units.at(-1)
    const made = [...parse(mark.xml).documentElement.children].map(el => doc.importNode(el, true))
    if (!mark.end) patch.holder(unit).before(...made)
    else {
      let last = patch.holder(unit)
      while (isClosing(last.nextElementSibling)) last = last.nextElementSibling
      last.after(...made)
    }
  }
  return serialize(p, root)
}

// ---------- חלוקה וצירוף ----------
const isText = node => !!node?.isTextblock
/** מה שנכנס ברושם באמצע פסקה ומחלק אותה: מעבר, קו מפריד, תמונה או טבלה */
const isInserted = (node, orig) => {
  if (!['page_break', 'column_break', 'divider', 'image', 'table'].includes(node.type.name) || orig[node.attrs.id])
    return false
  let own = false
  node.descendants(n => {
    own ||= !!orig[n.attrs.id]
    return !own && !n.isTextblock
  })
  return !own
}
/** האם רוב הטקסט (בלי רווחים) נשאר */
const mostly = (items, from, to, kept) => {
  let all = 0,
    same = 0
  for (let i = from; i < to; i++) {
    if (isSpace(items[i])) continue
    all++
    if (kept(i)) same++
  }
  return all > 0 && same * 2 >= all
}

function related(records, nodes) {
  const before = oldItems(records.map(r => r[4])),
    after = newItems(nodes)
  const map = match(before.items, after.items),
    used = new Set(map)
  let at = 0
  const olds = records.map(r => {
    const from = at
    for (const [text] of r[4]) at += text.length || 1
    return mostly(before.items, from, at, i => map[i] >= 0)
  })
  const news = [[]]
  after.items.forEach((item, i) => (after.where[i] ? news.at(-1).push(i) : news.push([])))
  return {
    olds: olds.lastIndexOf(true) + 1,
    news:
      news.map(ids => ids.length && mostly(after.items, ids[0], ids.at(-1) + 1, i => used.has(i))).lastIndexOf(true) + 1
  }
}

/**
 * פסקה שנחלקה (אחריה פסקאות שאין להן מקור) או שצורפה אליה הבאה אחריה (המקור נשאר בלי פסקה):
 * לכל פסקה ראשונה כזו – המקורות והפסקאות ששייכים יחד.
 */
export function paragraphGroups(doc, orig = {}) {
  const groups = new Map(),
    present = new Set()
  doc.descendants(n => {
    if (n.attrs.id) present.add(n.attrs.id)
    return !n.isTextblock
  })
  const ids = Object.keys(orig),
    place = new Map(ids.map((id, i) => [id, i]))
  const record = n => (isText(n) ? orig[n.attrs.id] : null)
  const visit = parent => {
    const list = parent.children
    list.forEach((n, i) => {
      if (!n.isTextblock) return visit(n)
      const own = record(n)
      if (!own?.[4] || own[0] === nodeSig(n)) return
      const nodes = [n],
        keys = [n.attrs.id]
      let near = 0 // כמה פסקאות עומדות ברצף, עד מעבר או קו שנכנס באמצע הפסקה
      for (let j = i + 1; nodes.length < NEAR && list[j]; j++) {
        if (isText(list[j]) && !record(list[j])) nodes.push(list[j])
        else if (isInserted(list[j], orig)) near ||= nodes.length
        else break
      }
      for (let j = place.get(n.attrs.id) + 1; keys.length < NEAR && j < ids.length; j++) {
        if (present.has(ids[j])) break
        if (!orig[ids[j]][4]) continue // מעבר או תמונה שעמדו ביניהן ונמחקו
        keys.push(ids[j])
      }
      if (nodes.length + keys.length === 2) return
      const kin = related(
        keys.map(k => orig[k]),
        nodes
      )
      const group = {
        records: keys.slice(0, Math.max(1, kin.olds)).map(k => orig[k]),
        nodes: nodes.slice(0, Math.max(1, kin.news)),
        near: near || nodes.length
      }
      if (group.records.length + group.nodes.length > 2) groups.set(n, group)
    })
  }
  visit(doc)
  return groups
}

/** שדה שהתחיל בפסקה אחת והסתיים באחרת שנמחקה: בלי בן הזוג הסימון מיותר, ו־Word היה בולע את ההמשך לתוך השדה */
export function closeFields(body) {
  const open = [],
    drop = []
  for (const m of body.matchAll(
    /<w:fldChar\b[^>]*?w:fldCharType="(\w+)"[^>]*?(?:\/>|>[\s\S]*?<\/w:fldChar>)|<w:instrText\b[^>]*>[\s\S]*?<\/w:instrText>/g
  )) {
    if (m[1] === 'begin') open.push([m])
    else if (!open.length) drop.push(m)
    else {
      open.at(-1).push(m)
      if (m[1] === 'end') open.pop()
    }
  }
  drop.push(...open.flat())
  for (const m of drop.sort((x, y) => y.index - x.index))
    body = body.slice(0, m.index) + body.slice(m.index + m[0].length)
  return body
}

/** השדות שבפסקה, והמקום בתוכן של מה שהם מציגים @param {string} xml @param {any} node @param {string} root
 * @returns {{ from: number, to: number, code: string }[]} */
export function shownFields(xml, node, root) {
  const [p] = new DOMParser().parseFromString(root + xml + '</w:document>', 'application/xml').documentElement.children
  if (!is(p, 'p')) return []
  const { items, where } = newItems([node]),
    units = readUnits(p, items, true)
  if (!units?.length) return []
  const at = (from, to) => ({ from: where[from].from, to: where[to - 1].from + 1 }),
    simple = new Map()
  for (const u of units)
    if (is(u.whole, 'fldSimple'))
      simple.set(u.whole, { ...at(u.at, u.at + u.size), code: attr(u.whole, 'instr') || '' })
  const complex = new ParagraphPatch(p, units, null, false, []).fields.map(f => ({
    ...at(f.from, f.to),
    code: f.parts
      .filter(x => is(x, 'instrText'))
      .map(x => x.textContent)
      .join('')
  }))
  return [...simple.values(), ...complex]
}
