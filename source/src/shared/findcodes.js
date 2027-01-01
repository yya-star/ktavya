// © רושם
// @ts-check
// הקודים שמתחילים ב־^ והתווים הכלליים של Word: קריאת הקוד, והפיכת תבנית לביטוי רגולרי על טקסט רציף (findtext.js).

/** התווים שבהם התוכנה מסמנת בטקסט הרציף מה שאינו טקסט. הם שונים מתוכנה לתוכנה, ולכן כל פונקציה שקוראת קודים מקבלת אותם.
 * קוד של תו שאינו בטבלה (שדה, בתוכנה שאין בה סימן לשדה) אינו קוד
 * @typedef {{ note: string, graphic: string, field?: string }} Chars */
const unicode = c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')
/** @type {Record<string, keyof Chars>} */
const MARK = { f: 'note', e: 'note', d: 'field', g: 'graphic' }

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
  '#': '\\d',
  $: '\\p{L}',
  '^': '\\^'
}
/** @param {Chars} chars */
const anyChar = chars =>
  `[^\\r\\n\\f\\u000b\\u001d${[chars.field, chars.graphic].map(c => (c ? unicode(c) : '')).join('')}]`
const SPACES = '[ \\t\\u00a0]+'
const isAny = c => c.key === '?' || c.key === 'w'
// מספרים שב־Word מציינים סימן ולא תו
const NUMBER_SET = {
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

/** הקוד כמחלקת תווים, או null כשהוא לא תו יחיד @param {any} c @param {Chars} chars */
function codeSet(c, chars) {
  const mark = chars[c.num === 2 ? 'note' : MARK[c.key]]
  if (mark) return unicode(mark)
  if (c.num && NUMBER_SET[c.num]) return NUMBER_SET[c.num]
  if (c.char) return escapeSet(c.char)
  return Object.hasOwn(SET, c.key) ? SET[c.key] : null
}

/** @param {string} q @param {Chars} chars */
export function hasCode(q, chars) {
  for (let i = 0; i < q.length; i++) {
    const c = readCode(q, i)
    if (c && (codeSet(c, chars) || isAny(c))) return true
  }
  return false
}

/** האם יש בשאילתה קוד של תו מסוים (‎^u1464‏), לפי ביטוי שבודק את התו @param {string} q @param {RegExp} re */
export function codeMatches(q, re) {
  for (let i = 0; i < q.length; i++) {
    const c = readCode(q, i)
    if (!c) continue
    if (c.char && re.test(c.char)) return true
    i += c.len - 1
  }
  return false
}

/** שאילתה רגילה עם קודים. literal – הנרמול של הטקסט הרגיל (ניקוד, פיסוק, סופיות)
 * @param {string} q @param {(s: string) => string} literal @param {Chars} chars */
export function plainPattern(q, literal, chars) {
  let src = '',
    lit = ''
  const flush = () => {
    src += escapeRe(literal(lit))
    lit = ''
  }
  for (let i = 0; i < q.length; i++) {
    const c = readCode(q, i)
    const one = c && codeSet(c, chars)
    const any = c && !one && isAny(c) ? (c.key === 'w' ? SPACES : anyChar(chars)) : null
    if (one || any) {
      flush()
      src += any || `[${one}]`
      i += c.len - 1
    } else lit += q[i]
  }
  flush()
  return src
}

export class PatternError extends Error {}

function readSet(q, start, chars) {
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
      set = c && codeSet(c, chars)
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

const cls = set => ({ cls: `[${set}]` })
const STAR = '[\\s\\S]'

/** תבנית של תווים כלליים ← עץ של פריטים, שאותו מתאים findwild.js: מחלקת תווים, קבוצה, חזרה על קבוצה (\1) או גבול מילה, ולכל אחד
 * כמה פעמים הוא חוזר (min, max) ואם הוא נעצר מוקדם ככל האפשר (lazy). זורק PatternError עם הסבר למשתמש. @param {string} q @param {Chars} chars */
export function wildItems(q, chars) {
  /** @type {any[]} */
  const top = []
  const stack = [top]
  let canRepeat = false,
    groups = 0
  const add = (item, repeat = true) => {
    stack[stack.length - 1].push(item)
    canRepeat = repeat
  }
  const repeat = o => {
    Object.assign(stack[stack.length - 1].at(-1), o)
    canRepeat = false
  }
  for (let i = 0; i < q.length;) {
    const ch = String.fromCodePoint(q.codePointAt(i))
    if (ch === '\\') {
      if (i + 1 >= q.length) throw new PatternError('אחרי \\ צריך לבוא תו')
      const d = String.fromCodePoint(q.codePointAt(i + 1))
      if (/[1-9]/.test(d)) {
        if (+d > groups) throw new PatternError(`אין קבוצה \\${d}`)
        add({ ref: +d })
      } else add(cls(escapeSet(d)))
      i += 1 + d.length
      continue
    }
    const c = readCode(q, i)
    if (c) {
      const one = codeSet(c, chars)
      if (one) add(cls(one))
      else if (c.key === '?') add({ cls: anyChar(chars) })
      else if (c.key === 'w') add({ items: [{ ...cls(' \\t\\u00a0'), max: Infinity }] })
      else throw new PatternError(`הקוד ^${c.key} לא מוכר`)
      i += c.len
      continue
    }
    if (ch === '[') {
      const s = readSet(q, i, chars)
      add({ cls: s.src })
      i = s.next
      continue
    }
    if (ch === '{') {
      const m = /^\{(\d+)(?:([,;])(\d*))?\}/.exec(q.slice(i))
      if (!m || !canRepeat) throw new PatternError('אחרי תו כותבים {3}, {2,} או {2,5}')
      if (m[3] && +m[3] < +m[1]) throw new PatternError('המספר השני קטן מהראשון')
      repeat({ min: +m[1], max: !m[2] ? +m[1] : m[3] ? +m[3] : Infinity })
      i += m[0].length
      continue
    }
    i += ch.length
    if (ch === '@') {
      if (!canRepeat) throw new PatternError('לפני @ צריך לבוא תו או קבוצה')
      // ב־Word תו עם @ נעצר מוקדם ככל האפשר, וקבוצה עם @ נמשכת עד סופה
      repeat({ max: Infinity, lazy: !stack[stack.length - 1].at(-1).group })
    } else if (ch === '?') add({ cls: STAR })
    else if (ch === '*') add({ cls: STAR, min: 0, max: Infinity, lazy: true }, false)
    else if (ch === '<' || ch === '>') add({ edge: ch }, false)
    else if (ch === '(') {
      const group = { group: ++groups, items: [] }
      add(group, false)
      stack.push(group.items)
    } else if (ch === ')') {
      if (stack.length === 1) throw new PatternError('יש ) בלי ( לפניו')
      stack.pop()
      canRepeat = true
    } else add(cls(escapeSet(ch)))
  }
  if (stack.length > 1) throw new PatternError('חסר ) בסוף')
  return top
}

/** הרצפים שחייבים להופיע בכל התאמה. כשאחד מהם לא נמצא בטקסט אין מה לחפש בו, גם כשהתבנית מתחילה בכוכבית
 * @param {string} q תבנית תקינה @param {Chars} chars */
export function wildNeeds(q, chars) {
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
      i = readSet(q, i, chars).next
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
