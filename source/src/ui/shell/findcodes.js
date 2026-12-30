// @ts-check
// הקודים שמתחילים ב־^ והתווים הכלליים של Word: קריאת הקוד, והפיכת תבנית לביטוי רגולרי על הטקסט הרציף (findwords.js).

// תווים שמייצגים צמתים בטקסט הרציף
export const NOTE = '\ufffc'
export const FIELD = '\ue001'
export const GRAPHIC = '\ue002'

// קוד לחיפוש: ביטוי לתו אחד, או מחלקת תווים שאפשר לשלב גם בתוך [ ]
const SET = {
  p: '\\r',
  l: '\\n',
  t: '\\t',
  m: '\\f',
  n: '\\u000b',
  b: '\\u001d',
  s: '\\u00a0',
  '~': '\\u2011',
  '-': '\\u00ad',
  '=': '\\u2013',
  '+': '\\u2014',
  '%': '\\u00a7',
  v: '\\u00b6',
  x: '\\u200c',
  z: '\\u200d',
  f: '\\ufffc',
  e: '\\ufffc',
  d: '\\ue001',
  g: '\\ue002',
  '#': '\\d',
  $: '\\p{L}',
  '^': '\\^'
}
const ANY = {
  '?': '[^\\r\\n\\f\\u000b\\u001d\\ue001\\ue002]',
  w: '[ \\t\\u00a0]+'
}
// מספרים שב־Word מציינים סימן ולא תו
const NUMBER_SET = {
  2: SET.f,
  9: SET.t,
  11: SET.l,
  12: '\\f\\u001d',
  13: SET.p,
  14: SET.n,
  30: SET['~'],
  31: SET['-']
}
const NUMBER_CODE = { 9: 't', 11: 'l', 12: 'm', 13: 'p', 14: 'n', 30: '~', 31: '-' }

export const TEXT_CODES = {
  t: '\t',
  s: '\u00a0',
  '~': '\u2011',
  '-': '\u00ad',
  '=': '\u2013',
  '+': '\u2014',
  '%': '\u00a7',
  v: '\u00b6',
  x: '\u200c',
  z: '\u200d',
  '^': '^'
}
export const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
const escapeSet = s => s.replace(/[\\\]^[-]/g, '\\$&')

let ansi
const ansiChar = n => {
  if (n < 128) return String.fromCharCode(n)
  ansi ??= new TextDecoder('windows-1255')
  return ansi.decode(new Uint8Array([n]))
}

/** הקוד שמתחיל במקום i, או null כשאין שם קוד: ‎^13‏, ‎^0225‏, ‎^u1488‏ או אות
 * @param {string} s @param {number} i @returns {{ len: number, key?: string, char?: string, num?: number } | null} */
export function readCode(s, i) {
  if (s[i] !== '^' || i + 1 >= s.length) return null
  const rest = s.slice(i + 1, i + 8)
  const uni = /^u(\d{1,6})/.exec(rest)
  if (uni && +uni[1] > 0 && +uni[1] <= 0x10ffff) return { len: uni[0].length + 1, char: String.fromCodePoint(+uni[1]) }
  const num = /^(?:0\d{3}|\d{1,3})/.exec(rest)
  if (num) {
    const n = +num[0]
    if (n > 0 && n < 256) return { len: num[0].length + 1, num: n, char: ansiChar(n) }
  }
  return { len: 2, key: rest[0] }
}

// הקוד כמחלקת תווים, או null כשהוא לא תו יחיד
function codeSet(c) {
  if (c.num && NUMBER_SET[c.num]) return NUMBER_SET[c.num]
  if (c.char) return escapeSet(c.char)
  return Object.hasOwn(SET, c.key) ? SET[c.key] : null
}

export function hasCode(q) {
  for (let i = 0; i < q.length; i++) {
    const c = readCode(q, i)
    if (c && (codeSet(c) || Object.hasOwn(ANY, c.key))) return true
  }
  return false
}

// שאילתה רגילה עם קודים. literal – הנרמול של הטקסט הרגיל (ניקוד, פיסוק, סופיות)
export function plainPattern(q, literal) {
  let src = '',
    lit = ''
  const flush = () => {
    src += escapeRe(literal(lit))
    lit = ''
  }
  for (let i = 0; i < q.length; i++) {
    const c = readCode(q, i)
    const one = c && codeSet(c)
    const any = c && !one && Object.hasOwn(ANY, c.key) ? ANY[c.key] : null
    if (one || any) {
      flush()
      src += any || `[${one}]`
      i += c.len - 1
    } else lit += q[i]
  }
  flush()
  return src
}

const LETTER = '[\\p{L}\\p{M}\\p{N}]'
// כוכבית חוצה פסקאות כמו ב־Word, אבל לא עוברת על חיבור שלם כשהסוף שלה לא נמצא
const STAR = '[\\s\\S]{0,2000}?'

export class PatternError extends Error {}

function readSet(q, start) {
  let i = start + 1,
    not = false,
    out = ''
  if (q[i] === '!') {
    not = true
    i++
  }
  const one = () => {
    if (q[i] === '\\' && i + 1 < q.length) {
      i += 2
      return { set: escapeSet(q[i - 1]), char: q[i - 1] }
    }
    const c = readCode(q, i),
      set = c && codeSet(c)
    if (set) {
      i += c.len
      return { set, char: c.char }
    }
    const char = String.fromCodePoint(q.codePointAt(i))
    i += char.length
    return { set: escapeSet(char), char }
  }
  while (i < q.length && q[i] !== ']') {
    const a = one()
    if (q[i] === '-' && i + 1 < q.length && q[i + 1] !== ']') {
      i++
      const b = one()
      if (!a.char || !b.char || a.char.codePointAt(0) > b.char.codePointAt(0))
        throw new PatternError('הטווח בסוגריים המרובעים הפוך')
      out += a.set + '-' + b.set
    } else out += a.set
  }
  if (i >= q.length) throw new PatternError('חסר ] בסוף')
  if (!out) throw new PatternError('הסוגריים המרובעים ריקים')
  return { src: `[${not ? '^' : ''}${out}]`, next: i + 1 }
}

/** תבנית של תווים כלליים ← ביטוי. זורק PatternError עם הסבר למשתמש. @param {string} q */
export function wildPattern(q) {
  let src = '',
    canRepeat = false,
    afterGroup = false,
    open = 0,
    groups = 0
  const add = (s, group = false) => {
    src += s
    canRepeat = true
    afterGroup = group
  }
  for (let i = 0; i < q.length;) {
    const ch = q[i]
    if (ch === '\\') {
      if (i + 1 >= q.length) throw new PatternError('אחרי \\ צריך לבוא תו')
      const d = q[i + 1]
      if (/[1-9]/.test(d)) {
        if (+d > groups) throw new PatternError(`אין קבוצה \\${d}`)
        add(`(?:\\${d})`)
      } else add(escapeRe(d))
      i += 2
      continue
    }
    const c = readCode(q, i)
    if (c) {
      const one = codeSet(c)
      if (one) add(`[${one}]`)
      else if (Object.hasOwn(ANY, c.key)) add(`(?:${ANY[c.key]})`)
      else throw new PatternError(`הקוד ^${c.key} לא מוכר`)
      i += c.len
      continue
    }
    if (ch === '[') {
      const s = readSet(q, i)
      add(s.src)
      i = s.next
      continue
    }
    if (ch === '{') {
      const m = /^\{(\d+)(?:([,;])(\d*))?\}/.exec(q.slice(i))
      if (!m || !canRepeat) throw new PatternError('אחרי תו כותבים {3}, {2,} או {2,5}')
      if (m[3] && +m[3] < +m[1]) throw new PatternError('המספר השני קטן מהראשון')
      src += m[2] ? `{${m[1]},${m[3]}}` : `{${m[1]}}`
      canRepeat = false
      i += m[0].length
      continue
    }
    i++
    if (ch === '@') {
      if (!canRepeat) throw new PatternError('לפני @ צריך לבוא תו או קבוצה')
      // ב־Word תו עם @ נעצר מוקדם ככל האפשר, וקבוצה עם @ נמשכת עד סופה
      src += afterGroup ? '+' : '+?'
      canRepeat = false
    } else if (ch === '?') add('[\\s\\S]')
    else if (ch === '*') {
      // כמה כוכביות רצופות הן כוכבית אחת; כפולות היו מכפילות את זמן החיפוש
      if (!src.endsWith(STAR)) src += STAR
      canRepeat = false
    } else if (ch === '<') {
      src += `(?<!${LETTER})(?=${LETTER})`
      canRepeat = false
    } else if (ch === '>') {
      src += `(?<=${LETTER})(?!${LETTER})`
      canRepeat = false
    } else if (ch === '(') {
      src += '('
      open++
      groups++
      canRepeat = false
    } else if (ch === ')') {
      if (!open) throw new PatternError('יש ) בלי ( לפניו')
      open--
      add(')', true)
    } else add(escapeRe(ch))
  }
  if (open) throw new PatternError('חסר ) בסוף')
  return src
}

/** הרצפים שחייבים להופיע בכל התאמה. כשאחד מהם לא נמצא בטקסט אין מה לחפש בו, גם כשהתבנית מתחילה בכוכבית
 * @param {string} q תבנית תקינה */
export function wildNeeds(q) {
  const out = []
  let run = ''
  const flush = () => {
    if (run) out.push(run)
    run = ''
  }
  for (let i = 0; i < q.length;) {
    const c = readCode(q, i)
    if (q[i] === '{') {
      if (/^\{0+[,;}]/.test(q.slice(i))) return []
      flush()
      i = q.indexOf('}', i) + 1
    } else if (q[i] === '[') {
      flush()
      i = readSet(q, i).next
    } else if (c || /[?*@<>()]/.test(q[i])) {
      flush()
      i += c ? c.len : 1
    } else if (q[i] === '\\') {
      if (/[1-9]/.test(q[i + 1])) flush()
      else run += q[i + 1]
      i += 2
    } else run += q[i++]
  }
  flush()
  return out
}

/** שדה ההחלפה לחלקים. wild – גם ‎\1‏ עד ‎\9‏
 * @param {string} rv @param {boolean} wild
 * @returns {({ text: string } | { group: number } | { code: string })[]} */
export function replacementParts(rv, wild) {
  /** @type {any[]} */
  const out = []
  const text = t => {
    const last = out.at(-1)
    if (last?.text != null) last.text += t
    else out.push({ text: t })
  }
  for (let i = 0; i < rv.length; i++) {
    if (wild && rv[i] === '\\' && i + 1 < rv.length) {
      const d = rv[++i]
      if (/[1-9]/.test(d)) out.push({ group: +d })
      else text(d)
      continue
    }
    const c = readCode(rv, i)
    const key = c && (c.num ? NUMBER_CODE[c.num] : c.key)
    if (key && Object.hasOwn(TEXT_CODES, key)) text(TEXT_CODES[key])
    else if (key === '&') out.push({ group: 0 })
    else if (key && 'plmnbc'.includes(key)) out.push({ code: key })
    else if (c?.char && (!c.num || c.num >= 32)) text(c.char)
    else {
      text(rv[i])
      continue
    }
    i += c.len - 1
  }
  return out
}

export const FULL_FIND_CODES = [
  [
    'סימני פסקה',
    [
      ['^p', 'מעבר פסקה'],
      ['^l', 'שבירת שורה'],
      ['^t', 'טאב'],
      ['^w', 'רווח (אחד או יותר)']
    ]
  ],
  [
    'מעברים',
    [
      ['^m', 'מעבר עמוד'],
      ['^n', 'מעבר טור'],
      ['^b', 'מעבר מקטע']
    ]
  ],
  [
    'ביאורים',
    [
      ['^f', 'סימן ביאור'],
      ['^a', 'הערת מגיה']
    ]
  ],
  [
    'תווים כלליים',
    [
      ['^?', 'תו כלשהו'],
      ['^#', 'ספרה כלשהי'],
      ['^$', 'אות כלשהי'],
      ['^^', 'התו ^']
    ]
  ],
  [
    'עצמים',
    [
      ['^g', 'תמונה'],
      ['^d', 'שדה (הפניה, מפתח, תוכן)']
    ]
  ],
  [
    'רווחים ומקפים',
    [
      ['^s', 'רווח קשיח'],
      ['^~', 'מקף קשיח'],
      ['^-', 'מקף אופציונלי'],
      ['^=', 'קו מפריד קצר'],
      ['^+', 'קו מפריד ארוך'],
      ['^x', 'מפריד ברוחב אפס'],
      ['^z', 'מחבר ברוחב אפס']
    ]
  ],
  [
    'תווים',
    [
      ['^%', 'סימן סעיף §'],
      ['^v', 'סימן פסקה ¶'],
      ['^u1488', 'תו לפי מספר יוניקוד'],
      ['^0224', 'תו לפי מספר ANSI']
    ]
  ]
]
export const WILD_CODES = [
  [
    'תבנית',
    [
      ['?', 'תו אחד כלשהו'],
      ['*', 'רצף תווים כלשהו'],
      ['[אבג]', 'אחד מהתווים'],
      ['[א-ת]', 'תו בטווח'],
      ['[!א-ת]', 'תו שאינו בטווח'],
      ['@', 'פעם אחת או יותר'],
      ['{2,}', 'פעמיים או יותר'],
      ['{1,3}', 'בין פעם לשלוש'],
      ['<', 'תחילת מילה'],
      ['>', 'סוף מילה'],
      ['()', 'קבוצה (\\1 בהחלפה)'],
      ['\\', 'התו הבא כפשוטו']
    ]
  ]
]
export const FULL_REPLACE_CODES = [
  [
    'סימני פסקה',
    [
      ['^p', 'מעבר פסקה'],
      ['^l', 'שבירת שורה'],
      ['^t', 'טאב']
    ]
  ],
  [
    'אחר',
    [
      ['^&', 'הטקסט שנמצא'],
      ['\\1', 'קבוצה ראשונה (בתווים כלליים)'],
      ['^c', 'תוכן הלוח'],
      ['^^', 'התו ^']
    ]
  ],
  FULL_FIND_CODES[1],
  FULL_FIND_CODES[5],
  [
    'תווים',
    [
      ['^%', 'סימן סעיף §'],
      ['^v', 'סימן פסקה ¶'],
      ['^u1488', 'תו לפי מספר יוניקוד'],
      ['^0224', 'תו לפי מספר ANSI']
    ]
  ]
]
