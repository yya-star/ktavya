// @ts-check
// קודים שהוקלדו בתוך הטקסט לפני עימוד (למשל 48…22, ‎@01, ‎!2, ‎S3, <b>…</b>): מציאה בקובץ, וניחוש מה כל אחד מסמן.
// אין תקן אחד לקודים – בכל ספר נקבעה להם משמעות אחרת, ולכן כאן רק הצעה, והמשתמש קובע
import { textStyleOf } from '../../doc/textstyles.js'

/** הקוד של חילופי נוסח: ‎~נוסח~{חילוף} */
export const VARIANT = '~…~{…}'
/** סימן של הערת שוליים שנשאר מהמרת הקובץ: ‎[^1] */
export const FOOTMARK = '[^…]'
export const VARIANT_RE = /~([^~{}]*)~\s*\{([^{}]*)\}/g
const FOOTMARK_RE = /\[\^\d{1,3}\]/g
const MARKED =
  /<\/?[^<>\s]{1,12}>|[@!#$%^&*\\|]{1,2}[A-Za-z]?\d{1,3}(?!\d)|[@\\][A-Za-z]{1,10}|(?<![A-Za-z\d])[A-Z]\d{1,2}(?!\d)/g
const NUMBER = /(?<!\d)\d+(?!\d)/g
const SHORT = 14 // אורך של "סעיף קכ״ח" – פסקה שיש בה רק מספר
const LEAST_BARE = 3 // קוד שהוא מספר בלבד: פחות מזה הוא כנראה מספר רגיל

/** הטקסט של פסקה, כשהמקום בו הוא המקום בתוכן של הפסקה: ביאור או תמונה תופסים את הגודל שלהם
 * @param {any} node */
export function flatText(node) {
  let out = ''
  node.forEach(n => (out += n.isText ? n.text : (n.type.name === 'hard_break' ? '\n' : '\ufffc').repeat(n.nodeSize)))
  return out
}

/** הפסקאות של המסמך, גם בתוך טבלה או רשימה @param {any} doc @returns {any[]} */
export function textblocks(doc) {
  const out = []
  doc.descendants(n => {
    if (!n.isTextblock) return true
    out.push(n)
    return false
  })
  return out
}

const glued = (text, a, z) => /[^\s\d\ufffc]/.test(text[a - 1] || '') || /[^\s\d\ufffc]/.test(text[z] || '')
const edge = (text, a, z) => !text.slice(0, a).trim() || !text.slice(z).trim()

/** הקודים שבפסקה לפי הסדר. known – רק אלה; בלי known – כל מה שנראה כמו קוד. split – קודים שיכולים לבוא צמודים
 * @param {string} text @param {{ has(code: string): boolean } | null} [known] @param {{ has(code: string): boolean } | null} [split]
 * @returns {{ code: string, a: number, z: number, lemma?: [number, number], other?: [number, number] }[]} */
export function codesIn(text, known = null, split = known) {
  /** @type {any[]} */
  const out = []
  const add = (code, a, z, more = {}) => {
    if ((!known || known.has(code)) && !out.some(t => a < t.z && t.a < z)) out.push({ code, a, z, ...more })
  }
  for (const m of text.matchAll(VARIANT_RE)) {
    const from = m.index + 1,
      brace = m.index + m[0].indexOf('{', m[1].length + 2) + 1
    add(VARIANT, m.index, m.index + m[0].length, {
      lemma: [from, from + m[1].length],
      other: [brace, brace + m[2].length]
    })
  }
  const inside = out.slice()
  const free = (a, z) => !inside.some(t => a < t.z && t.a < z)
  for (const m of text.matchAll(FOOTMARK_RE))
    if (free(m.index, m.index + 1)) add(FOOTMARK, m.index, m.index + m[0].length)
  for (const m of text.matchAll(MARKED)) if (free(m.index, m.index + 1)) add(m[0], m.index, m.index + m[0].length)
  for (const m of text.matchAll(NUMBER)) {
    const a = m.index,
      n = m[0]
    if (!free(a, a + 1)) continue
    const whole = known ? known.has(n) : n.length === 2
    if (whole) {
      if (glued(text, a, a + n.length) || edge(text, a, a + n.length)) add(n, a, a + n.length)
    } else if (n.length % 2 === 0 && n.length > 2) {
      // שני קודים צמודים: ‎2203
      const pairs = /** @type {string[]} */ (n.match(/../g))
      if (split && pairs.every(p => split.has(p))) pairs.forEach((p, i) => add(p, a + i * 2, a + i * 2 + 2))
    }
  }
  return out.sort((x, y) => x.a - y.a)
}

/** @typedef {{ code: string, count: number, start: number, short: number, bare: number, whole: number, level: number, sample: string, pair: string | null,
 *   closes: string | null, word: string | null }} CodeInfo
 * start – כמה פעמים בראש פסקה; short – ואחריו רק מספר ("סימן ב"); bare – רק האות;
 * whole – הקוד בתחילת הפסקה ובסופה; pair – הקוד שסוגר אותו; closes – הקוד שהוא סוגר; word – סגנון הטקסט של Word שהקטע הזה כתוב בו */

const family = code => code.replace(/\d+/, '#')

/** כל הקודים שבמסמכים, הנפוצים קודם. known – קודים שמוכרים מהתאמה שמורה, גם אם הם מופיעים מעט
 * @param {{ doc: any, textStyles?: Record<string, any> }[]} parts @param {Set<string>} [known]
 * @returns {CodeInfo[]} */
export function scanCodes(parts, known = new Set()) {
  /** @type {Map<string, any>} */
  const all = new Map(),
    /** @type {Map<string, number>} */
    styled = new Map()
  const pages = parts.map(({ doc, textStyles }) => ({
      textStyles,
      blocks: textblocks(doc).map(block => ({ block, text: flatText(block) }))
    })),
    numbers = new Set(pages.flatMap(p => p.blocks.flatMap(b => codesIn(b.text).map(t => t.code))))
  for (const { blocks, textStyles } of pages)
    for (const { block, text } of blocks) {
      const list = codesIn(text, null, numbers)
      if (textStyles)
        block.forEach(n => {
          const name = n.isText && textStyles[textStyleOf(n.marks)]?.name
          if (name) styled.set(name, (styled.get(name) || 0) + n.text.length)
        })
      list.forEach((t, i) => {
        let c = all.get(t.code)
        if (!c)
          all.set(
            t.code,
            (c = {
              code: t.code,
              count: 0,
              start: 0,
              short: 0,
              bare: 0,
              whole: 0,
              level: 0,
              sample: '',
              next: {},
              words: {},
              letters: 0
            })
          )
        const next = list[i + 1],
          after = list.slice(i + 1).find(x => !/^[~[<]/.test(x.code)), // הקוד הבא מאותו מין, מעבר לתגיות ולחילופי נוסח
          before = text.slice(0, t.a).trim()
        c.count++
        if (!before) {
          c.start++
          const rest = text.slice(t.z).trim()
          if (!next && rest && rest.length <= SHORT) c.short++
          if (next?.code === t.code && !text.slice(next.z).trim()) c.whole++
          if (!next && /^[א-ת]{1,4}["'׳״]?[א-ת]?$/.test(rest)) c.bare++
          if (block.type.name === 'heading') c.level = Math.max(c.level, block.attrs.level)
        }
        if (/[א-ת]/.test((text[t.a - 1] || '') + (text[t.z] || '')) || !before || !text.slice(t.z).trim()) c.letters++
        if (after) c.next[after.code] = (c.next[after.code] || 0) + 1
        if (textStyles) {
          const end = next ? next.a : text.length
          block.nodesBetween(t.z, end, (n, pos) => {
            const name = n.isText && textStyles[textStyleOf(n.marks)]?.name
            if (name) c.words[name] = (c.words[name] || 0) + Math.min(end, pos + n.nodeSize) - Math.max(t.z, pos)
          })
        }
        if (c.sample.length < 24) {
          const cut = text.slice(t.a, t.a + 60).replace(/[\s\ufffc]+/g, ' ')
          if (cut.length > c.sample.length) c.sample = cut
        }
      })
    }
  // קוד שמופיע פעם אחת (סימן יחיד בקובץ) – רק לצד קודים אחרים מאותו סוג: ‎!2 ליד ‎!3
  const often = new Set([...all.values()].filter(c => c.count > 1).map(c => family(c.code)))
  const list = [...all.values()].filter(c => {
    if (known.has(c.code) || c.code === VARIANT || /^</.test(c.code)) return true
    return /^\d+$/.test(c.code) ? c.count >= LEAST_BARE && c.letters >= c.count * 0.6 : often.has(family(c.code))
  })
  const has = new Set(list.map(c => c.code)),
    paired = new Set()
  for (const c of list) {
    c.pair = c.closes = null
    if (/^<[^/]/.test(c.code)) {
      const end = '</' + c.code.slice(1)
      if (has.has(end)) c.pair = end
    }
  }
  // אחרי קוד פותח בא כמעט תמיד הקוד הסוגר שלו
  for (const c of list) {
    if (c.pair || /[<~[]/.test(c.code[0])) continue
    const [code, n] = Object.entries(c.next).sort((a, b) => b[1] - a[1])[0] || []
    const other = list.find(x => x.code === code)
    if (!other || /[<~[]/.test(code[0]) || paired.has(c.code) || n < c.count * (code === c.code ? 0.45 : 0.7)) continue
    if (
      code !== c.code &&
      (other.count > c.count * 1.25 || other.count < c.count * 0.8 || /^[@!#$%^&*\\|A-Z]/.test(code))
    )
      continue
    c.pair = code
    paired.add(code)
  }
  for (const c of list) if (c.pair && c.pair !== c.code) all.get(c.pair).closes = c.code
  for (const c of list) {
    const [name, n] = Object.entries(c.words).sort((a, b) => b[1] - a[1])[0] || []
    // סגנון של Word שרוב הטקסט שלו נמצא בתוך הקוד הזה
    c.word = name && n > (styled.get(name) || 0) * 0.6 ? name : null
  }
  return list
    .map(({ code, count, start, short, bare, whole, level, sample, pair, closes, word }) => ({
      code,
      count,
      start,
      short,
      bare,
      whole,
      level,
      sample,
      pair,
      closes,
      word
    }))
    .sort((a, b) => b.count - a.count || (a.code < b.code ? -1 : 1))
}

const order = code => +(code.match(/\d+/)?.[0] ?? 0)

/** הצעה לכל קוד: מה לעשות בו @param {CodeInfo[]} list @returns {Record<string, string>} */
export function suggestActions(list) {
  /** @type {Record<string, string>} */
  const out = {}
  // קודים שפותחים פסקה ובה רק מספר: סימן, סעיף, ס״ק. הפנימי שבהם הוא אות בראש הפסקה הבאה, והאחרים כותרות
  const numbers = list
    .filter(c => !c.pair && !c.closes && c.start >= c.count * 0.9 && c.short >= c.count * 0.7)
    .sort((a, b) => (a.level || order(a.code)) - (b.level || order(b.code)))
  numbers.forEach((c, i) => {
    out[c.code] =
      numbers.length > 1 && i === numbers.length - 1
        ? 'label'
        : !i && c.bare >= c.count * 0.7
          ? 'siman'
          : 'h' + Math.min(4, i + 2)
  })
  for (const c of list) {
    if (out[c.code]) continue
    if (c.code === VARIANT) out[c.code] = 'variant'
    else if (c.code === FOOTMARK) out[c.code] = 'del'
    else if (c.closes) out[c.code] = 'end'
    else if (/^<(b|strong)>$/i.test(c.code)) out[c.code] = c.word ? 'style:' + c.word : 'bold'
    else if (/^<\/?(br|p)\/?>$/i.test(c.code)) out[c.code] = 'del'
    else if (c.whole >= c.count * 0.4) out[c.code] = 'h' + (c.level || 1)
    else if (c.start >= c.count * (c.pair === c.code ? 0.45 : 0.9) && c.level) out[c.code] = 'h' + Math.min(4, c.level)
    else if (c.pair || /^@/.test(c.code)) out[c.code] = 'style:' + (c.word || 'קוד ' + c.code)
    else out[c.code] = 'keep'
  }
  return out
}
