// © רושם
// @ts-check
// התאמת תבנית של תווים כלליים בזמן חסום. ביטוי רגולרי של הדפדפן מנסה שוב ושוב את אותם מקומות, ותבנית עם שתי כוכביות
// או חזרה בתוך חזרה עוצרת את החלון. כאן כל מצב נבדק פעם אחת: מי שהגיע אליו שוב כבר נכשל בו.
import { PatternError } from './findcodes.js'

const MAX_STEPS = 2e7
const MAX_PROGRAM = 20000
const LETTER = /[\p{L}\p{M}\p{N}]/u

/** @typedef {{ op: 'char', test: (cp: number) => boolean } | { op: 'split', a: number, b: number } | { op: 'jump', to: number }
 *  | { op: 'save', n: number } | { op: 'edge', start: boolean } | { op: 'ref', n: number } | { op: 'end' }} Step */

// בדיקת תו לפי מחלקה, עם זיכרון: אותם תווים חוזרים לאורך כל החיבור
function charTest(cls) {
  const re = new RegExp(`^${cls}$`, 'u'),
    known = new Map()
  return cp => {
    let ok = known.get(cp)
    if (ok === undefined) known.set(cp, (ok = re.test(String.fromCodePoint(cp))))
    return ok
  }
}

const tooWide = () => new PatternError('התבנית רחבה מדי לחיבור הזה. כדאי להוסיף לה תווים מדויקים')

/** @param {any[]} items @returns {{ steps: Step[], refs: boolean }} */
function program(items) {
  /** @type {any[]} */
  const steps = []
  let refs = false
  const put = s => {
    if (steps.length >= MAX_PROGRAM) throw tooWide()
    return steps.push(s) - 1
  }
  const one = it => {
    if (it.group) {
      put({ op: 'save', n: it.group * 2 })
      all(it.items)
      put({ op: 'save', n: it.group * 2 + 1 })
    } else if (it.cls) put({ op: 'char', test: it.test })
    else if (it.ref) {
      refs = true
      put({ op: 'ref', n: it.ref })
    } else if (it.items) all(it.items)
    else put({ op: 'edge', start: it.edge === '<' })
  }
  // הענף a נבדק ראשון: בחזרה ארוכה – עוד פעם, ובחזרה קצרה – המשך
  const branch = (at, more, rest, lazy) => Object.assign(steps[at], lazy ? { a: rest, b: more } : { a: more, b: rest })
  const all = list => {
    for (const it of list) {
      const { min = 1, max = 1, lazy = false } = it
      for (let i = 0; i < min; i++) one(it)
      if (max === Infinity) {
        const at = put({ op: 'split' })
        one(it)
        put({ op: 'jump', to: at })
        branch(at, at + 1, steps.length, lazy)
      } else {
        const opened = []
        for (let i = min; i < max; i++) {
          opened.push(put({ op: 'split' }))
          one(it)
        }
        for (const at of opened) branch(at, at + 1, steps.length, lazy)
      }
    }
  }
  all(items)
  put({ op: 'end' })
  return { steps, refs }
}

/** @param {any[]} items הפריטים של wildItems (findcodes.js)
 * @returns {(text: string, from: number) => ([number, number] | null)[] | null} ההתאמה הראשונה מ־from והלאה: הטווח כולו, ואחריו הקבוצות */
export function wildMatcher(items) {
  const prepare = list => {
    for (const it of list) {
      if (it.cls) it.test = charTest(it.cls)
      if (it.items) prepare(it.items)
    }
  }
  prepare(items)
  const { steps, refs } = program(items)
  let left = MAX_STEPS
  let seenText = null
  const seen = new Set()
  return (text, from) => {
    if (text !== seenText) {
      seen.clear()
      seenText = text
    }
    const letterAt = i => i < text.length && LETTER.test(String.fromCodePoint(text.codePointAt(i) || 0))
    const letterBefore = i => {
      if (!i) return false
      const low = text.charCodeAt(i - 1)
      return LETTER.test(i > 1 && low >= 0xdc00 && low <= 0xdfff ? text.slice(i - 2, i) : text[i - 1])
    }
    for (let start = from; start <= text.length; start += (text.codePointAt(start) || 0) > 0xffff ? 2 : 1) {
      /** @type {number[]} */
      const saved = []
      /** @type {number[][]} */
      const back = [[0, start]]
      while (back.length) {
        const top = /** @type {number[]} */ (back.pop())
        // רשומה עם שלושה מספרים מחזירה גבול של קבוצה לערך הקודם
        if (top.length === 3) {
          saved[top[0]] = top[1]
          continue
        }
        let [pc, pos] = top
        for (;;) {
          if (--left < 0) throw tooWide()
          const s = steps[pc]
          if (s.op === 'end') {
            // המצבים שבדרך להתאמה לא נכשלו, ולכן הזיכרון מתחיל מחדש
            seen.clear()
            const out = /** @type {([number, number] | null)[]} */ ([[start, pos]])
            for (let g = 2; g < saved.length; g += 2) out[g / 2] = saved[g + 1] >= 0 ? [saved[g], saved[g + 1]] : null
            return out
          }
          if (s.op === 'char') {
            const cp = text.codePointAt(pos)
            if (cp === undefined || !s.test(cp)) break
            pos += cp > 0xffff ? 2 : 1
            pc++
          } else if (s.op === 'split') {
            // בתבנית שחוזרת על קבוצה (\1) ההמשך תלוי גם בתוכן הקבוצות
            const key = refs ? `${pc},${pos},${saved}` : pc * (text.length + 1) + pos
            if (seen.has(key)) break
            seen.add(key)
            back.push([s.b, pos])
            pc = s.a
          } else if (s.op === 'jump') pc = s.to
          else if (s.op === 'save') {
            back.push([s.n, saved[s.n] ?? -1, 0])
            saved[s.n] = pos
            pc++
          } else if (s.op === 'edge') {
            const before = letterBefore(pos),
              after = letterAt(pos)
            if (s.start ? before || !after : !before || after) break
            pc++
          } else {
            const a = saved[s.n * 2] ?? -1,
              b = saved[s.n * 2 + 1] ?? -1
            const part = a >= 0 && b >= a ? text.slice(a, b) : ''
            if (!text.startsWith(part, pos)) break
            pos += part.length
            pc++
          }
        }
      }
    }
    return null
  }
}
