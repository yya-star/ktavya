// כלי עזר כלליים: מזהים, גימטריה, מספור, ניקוד

let idCounter = 0
export function newId(prefix = 'b') {
  idCounter = (idCounter + 1) % 1679616
  return prefix + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 6) + idCounter.toString(36)
}

const ONES = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט']
const TENS = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ']
const HUNDREDS = ['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק']

// צירופים שנמנעים מהם במספור (כמו בשנים: תשד״מ ולא תשמ״ד, תרח״צ ולא תרצ״ח). לפי הגדרת החיבור (settings.numReorder)
export const NUMBER_REORDER = [
  ['רעב', 'ערב'],
  ['רעה', 'ערה'],
  ['רצח', 'רחצ'],
  ['שמד', 'שדמ'],
  ['רע', 'ער'],
  ['שד', 'דש']
]
let reorderOn = () => false
/** מאיפה לקרוא אם ההחלפה פעילה (נקבע פעם אחת באתחול) @param {() => boolean} fn */
export function setNumberReorderSource(fn) {
  reorderOn = fn
}
function reorder(s) {
  for (const [bad, good] of NUMBER_REORDER) if (s.endsWith(bad)) return s.slice(0, -bad.length) + good
  return s
}

// מספר לאותיות עבריות (ללא גרשיים)
export function gematria(n) {
  n = Math.floor(n)
  if (n <= 0) return String(n)
  let out = ''
  if (n >= 1000) {
    out += gematria(Math.floor(n / 1000)) + '׳'
    n = n % 1000
    if (!n) return out
  }
  const r = n % 100
  let low = HUNDREDS[Math.floor(n / 100)]
  if (r === 15) low += 'טו'
  else if (r === 16) low += 'טז'
  else low += TENS[Math.floor(r / 10)] + ONES[r % 10]
  return out + (reorderOn() ? reorder(low) : low)
}

// עם גרש / גרשיים: א׳, י״א
export function gematriaG(n) {
  const s = gematria(n)
  if (s.includes('׳')) {
    // אלפים: מוסיפים גרשיים לחלק האחרון אם יש בו יותר מאות אחת
    const [th, rest] = s.split('׳')
    if (!rest) return s
    return th + '׳' + addGershayim(rest)
  }
  return addGershayim(s)
}
function addGershayim(s) {
  if (s.length === 1) return s + '׳'
  return s.slice(0, -1) + '״' + s.slice(-1)
}

// פירוש מספר עברי בחזרה למספר
const VAL = {
  א: 1,
  ב: 2,
  ג: 3,
  ד: 4,
  ה: 5,
  ו: 6,
  ז: 7,
  ח: 8,
  ט: 9,
  י: 10,
  כ: 20,
  ך: 20,
  ל: 30,
  מ: 40,
  ם: 40,
  נ: 50,
  ן: 50,
  ס: 60,
  ע: 70,
  פ: 80,
  ף: 80,
  צ: 90,
  ץ: 90,
  ק: 100,
  ר: 200,
  ש: 300,
  ת: 400
}
export function parseGematria(s) {
  // אלפים מסומנים בגרש שאחריו באות נוספות: ה׳תשפ״ז
  const m = s.match(/^([א-ת])['׳](?=[א-ת])/)
  let total = 0
  if (m) {
    total = (VAL[m[1]] || 0) * 1000
    s = s.slice(2)
  }
  for (const ch of s) if (VAL[ch]) total += VAL[ch]
  return total
}

const ALPHA = 'abcdefghijklmnopqrstuvwxyz'
function alpha(n) {
  let s = ''
  while (n > 0) {
    n--
    s = ALPHA[n % 26] + s
    n = Math.floor(n / 26)
  }
  return s
}

/** @type {[string, number][]} */
const ROMAN = [
  ['m', 1000],
  ['cm', 900],
  ['d', 500],
  ['cd', 400],
  ['c', 100],
  ['xc', 90],
  ['l', 50],
  ['xl', 40],
  ['x', 10],
  ['ix', 9],
  ['v', 5],
  ['iv', 4],
  ['i', 1]
]
/** @param {number} n */
export function roman(n) {
  let s = ''
  for (const [letter, value] of ROMAN)
    while (n >= value) {
      s += letter
      n -= value
    }
  return s
}

// פורמטים של סימון / מספור
export const MARK_FORMATS = {
  heb: { name: 'א ב ג', f: n => gematria(n) },
  'heb-g': { name: 'א׳ ב׳ ג׳', f: n => gematriaG(n) },
  'paren-heb': { name: '(א) (ב)', f: n => '(' + gematria(n) + ')' },
  'bracket-heb': { name: '[א] [ב]', f: n => '[' + gematria(n) + ']' },
  num: { name: '1 2 3', f: n => String(n) },
  'paren-num': { name: '(1) (2)', f: n => '(' + n + ')' },
  'bracket-num': { name: '[1] [2]', f: n => '[' + n + ']' },
  alpha: { name: 'a b c', f: n => alpha(n) },
  'alpha-up': { name: 'A B C', f: n => alpha(n).toUpperCase() },
  roman: { name: 'i ii iii', f: n => roman(n) },
  'roman-up': { name: 'I II III', f: n => roman(n).toUpperCase() },
  signs: { name: '* † ‡ §', f: n => ['*', '†', '‡', '§'][(n - 1) % 4].repeat(Math.floor((n - 1) / 4) + 1) },
  star: { name: '* ** ***', f: n => '*'.repeat(((n - 1) % 4) + 1) },
  star1: { name: '* (קבוע)', f: () => '*' },
  dagger: { name: '† ‡', f: n => ['†', '‡', '§', '¶'][(n - 1) % 4].repeat(Math.floor((n - 1) / 4) + 1) },
  none: { name: 'ללא ציון', f: () => '' }
}
export function formatNumber(fmt, n, prefix = '', suffix = '') {
  const F = MARK_FORMATS[fmt] || MARK_FORMATS.num
  const s = F.f(n)
  if (!s) return ''
  return prefix + s + suffix
}

// מספור אוטומטי של פסקאות לפי סגנון (סעיפים): מתחיל מחדש אחרי כותרת
export const PARA_NUM_FORMATS = {
  none: { name: 'ללא', f: () => '' },
  'heb-dot': { name: 'א.', f: n => gematria(n) + '.' },
  'heb-g': { name: 'א׳', f: n => gematriaG(n) },
  'paren-heb': { name: '(א)', f: n => '(' + gematria(n) + ')' },
  'heb-paren': { name: 'א)', f: n => gematria(n) + ')' },
  'bracket-heb': { name: '[א]', f: n => '[' + gematria(n) + ']' },
  seif: { name: 'סעיף א׳', f: n => 'סעיף ' + gematriaG(n) },
  ot: { name: 'אות א׳', f: n => 'אות ' + gematriaG(n) },
  'num-dot': { name: '1.', f: n => n + '.' }
}

// מספור כותרות
export const HEADING_FORMATS = {
  none: { name: 'ללא מספור', f: () => '' },
  num: { name: '1', f: n => n + '.' },
  hier: { name: '1.1 (היררכי)', f: (n, path) => path.join('.') },
  heb: { name: 'א.', f: n => gematria(n) + '.' },
  'heb-g': { name: 'א׳', f: n => gematriaG(n) },
  siman: { name: 'סימן א׳', f: n => 'סימן ' + gematriaG(n) },
  perek: { name: 'פרק א׳', f: n => 'פרק ' + gematriaG(n) },
  seif: { name: 'סעיף א׳', f: n => 'סעיף ' + gematriaG(n) },
  anaf: { name: 'ענף א׳', f: n => 'ענף ' + gematriaG(n) },
  ot: { name: 'אות א׳', f: n => 'אות ' + gematriaG(n) },
  maamar: { name: 'מאמר א׳', f: n => 'מאמר ' + gematriaG(n) },
  klal: { name: 'כלל א׳', f: n => 'כלל ' + gematriaG(n) },
  helek: { name: 'חלק א׳', f: n => 'חלק ' + gematriaG(n) },
  shaar: { name: 'שער א׳', f: n => 'שער ' + gematriaG(n) },
  custom: { name: 'התאמה אישית', f: () => '' }
}
// צורת המספר במספור בהתאמה אישית. בחלק מהגופנים אין גרש עברי או שהוא נראה הפוך, ולכן יש גם צורה עם הגרש שבמקלדת
export const NUMBER_FORMS = {
  heb: { name: 'א, יא', f: n => gematria(n) },
  'heb-g': { name: 'א׳, י״א (גרש עברי)', f: n => gematriaG(n) },
  'heb-q': { name: 'א\', י"א (גרש רגיל)', f: n => gematriaG(n).replace(/׳/g, "'").replace(/״/g, '"') },
  num: { name: '1, 2, 3', f: n => String(n) }
}
/** המספר של כותרת לפי הסגנון שלה (num; ובהתאמה אישית – numBefore, numForm, numAfter)
 * @param {any} st @param {number} n @param {number[]} path */
export function headingNumber(st, n, path) {
  if (st?.num !== 'custom') return HEADING_FORMATS[st?.num]?.f(n, path) || ''
  const before = st.numBefore || '',
    // "סימן" בלי רווח אחריו נדבק למספר
    space = /[א-ת\w]$/.test(before) ? ' ' : ''
  return before + space + (NUMBER_FORMS[st.numForm] || NUMBER_FORMS['heb-g']).f(n) + (st.numAfter || '')
}

// ניקוד וטעמים
export const NIKUD_RE = /[֑-ׇֽֿׁׂׅׄ]/g
export function isNikud(ch) {
  return /[֑-ׇ]/.test(ch) && !/[־׀׃׆]/.test(ch)
}
export function stripNikud(s) {
  return s.replace(NIKUD_RE, '')
}

// תו השייך למילה (לצורך מיקום ציון)
export function isWordChar(ch) {
  if (!ch) return false
  if (/\s/.test(ch)) return false
  if (/[.,;:!?()\[\]{}<>«»“”„–—…׃׀]/.test(ch)) return false
  return true // אותיות, ניקוד, גרש, גרשיים, מקף עברי, ספרות, מירכאות בתוך מילה
}

export function debounce(fn, ms) {
  let t = null
  const d = (...a) => {
    clearTimeout(t)
    t = setTimeout(() => fn(...a), ms)
  }
  d.flush = (...a) => {
    clearTimeout(t)
    fn(...a)
  }
  d.cancel = () => clearTimeout(t)
  return d
}

export function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue
    if (k === 'class') e.className = v
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v)
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v)
    else if (k === 'html') e.innerHTML = v
    else e.setAttribute(k, v === true ? '' : v)
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue
    e.append(c.nodeType ? c : document.createTextNode(String(c)))
  }
  return e
}

export function escapeHtml(s) {
  return String(s).replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  )
}

export const MM = 96 / 25.4

export function clone(o) {
  return JSON.parse(JSON.stringify(o))
}

export function hashString(s) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(16)
}

// חתימה קצרה לתוכן קובץ (FNV-1a + אורך) – לזיהוי שקובץ השתנה מחוץ לעורך גם אחרי הפעלה מחדש
export function textStamp(t) {
  let h = 0x811c9dc5
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return t.length.toString(36) + '.' + h.toString(36)
}

/**
 * מחלקה גדולה שמחולקת לקבצים לפי נושא: כל קובץ מגדיר מחלקה עם קבוצת שיטות, וכאן הן מצטרפות
 * למחלקה אחת – בלי שרשרת ירושה. שם שיטה שמופיע בשני מקומות הוא טעות, ולכן נעצר מיד.
 * @param {Function} target @param {Function[]} parts
 */
export function composeParts(target, parts) {
  for (const part of parts)
    for (const name of Object.getOwnPropertyNames(part.prototype)) {
      if (name === 'constructor') continue
      if (Object.prototype.hasOwnProperty.call(target.prototype, name))
        throw new Error(target.name + ': השיטה ' + name + ' מוגדרת פעמיים')
      Object.defineProperty(target.prototype, name, Object.getOwnPropertyDescriptor(part.prototype, name))
    }
}
