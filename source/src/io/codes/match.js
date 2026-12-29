// @ts-check
// מציאת המקום של כל ביאור בטקסט לפי הדיבור המתחיל שלו (codes/place.js). הביאורים כתובים לפי סדר הטקסט, ולכן מחפשים את
// הסדר שבו ההתאמה של כולם יחד היא הטובה ביותר, ולא את המקום הטוב ביותר לכל אחד לבדו
const FINAL = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' }
const FILLER = new Set(['וכו', 'כו', 'וכולי', 'וגו'])
const LEAST = 1 // ציון נמוך מזה אינו התאמה
const HEAD = 6 // כמה מילים מהדיבור נבדקות
const CELLS = 4e6 // מילים × ביאורים שמחושבים יחד; יותר מזה מחולק

/** האותיות בלבד, בלי ניקוד ובלי אותיות סופיות @param {string} word */
export const bare = word => word.replace(/[^א-ת]/g, '').replace(/[ךםןףץ]/g, c => FINAL[c])

/** @param {string} text @returns {{ at: number, end: number, text: string, raw: string }[]} המילים שיש בהן אותיות עבריות, ומקומן */
export function wordsIn(text) {
  const out = []
  for (const m of text.matchAll(/[^\s\ufffc־]+/g)) {
    const letters = m[0].match(/^.*[א-ת][\u0591-\u05c7]*['׳]?/s)
    if (letters) out.push({ at: m.index, end: m.index + letters[0].length, text: bare(m[0]), raw: m[0] })
  }
  return out
}

// האורך של הרצף המשותף הארוך ביותר, ביחס לאורך שתי המילים. השורה נשמרת בין קריאות: הפונקציה נקראת מיליוני פעמים
const row = new Uint8Array(64)
function likeness(a, b) {
  const n = Math.min(b.length, row.length - 1)
  row.fill(0, 0, n + 1)
  for (let i = 0; i < a.length; i++) {
    let corner = 0
    const c = a.charCodeAt(i)
    for (let j = 1; j <= n; j++) {
      const up = row[j]
      row[j] = c === b.charCodeAt(j - 1) ? corner + 1 : Math.max(up, row[j - 1])
      corner = up
    }
  }
  return (2 * row[n]) / (a.length + b.length)
}
// האותיות שבמילה כסיביות: שתי מילים שכמעט אין להן אותיות משותפות לא נבדקות
const lettersOf = w => {
  let bits = 0
  for (const c of w) bits |= 1 << (c.charCodeAt(0) - 0x5d0)
  return bits
}
const ones = n => {
  let k = 0
  for (; n; n &= n - 1) k++
  return k
}
function alike(x, w, xs, ws) {
  if (w === x) return 3
  // אות שימוש שיש רק באחד מהם, או מילה מקוצרת
  if (x.length > 1 && w.length > 1 && (w.slice(1) === x || x.slice(1) === w)) return 2
  if (x.length > 2 && w.length > 2 && (w.startsWith(x) || x.startsWith(w))) return 2
  if (x.length > 3 && w.length > 2 && Math.abs(x.length - w.length) < 3 && ones(xs & ~ws) < 3 && likeness(x, w) >= 0.75)
    return 1.5
  return -1
}

// ראשי תיבות בדיבור מול המילים המלאות שבטקסט: א"י – "אשר יצר", וע"כ – "ועל כן". מוחזר מספר המילים, או 0
function spelled(letters, words, i) {
  const rest = (s, k) => {
    if (!s) return k
    const w = words[i + k]
    for (let n = Math.min(s.length, w?.length || 0); n > 0; n--)
      if (w.startsWith(s.slice(0, n))) {
        const end = rest(s.slice(n), k + 1)
        if (end) return end
      }
    return 0
  }
  const n = rest(letters, 0)
  return n > 1 ? n : 0
}

/** המילים של הטקסט, כשכל מילה שונה נבדקת פעם אחת בלבד מול כל מילה של הדיבורים @param {string[]} words */
function vocabulary(words) {
  /** @type {Map<string, number>} */
  const ids = new Map()
  const at = Int32Array.from(words, w => {
      if (!ids.has(w)) ids.set(w, ids.size)
      return /** @type {number} */ (ids.get(w))
    }),
    list = [...ids.keys()],
    letters = list.map(lettersOf)
  /** @type {Map<string, Float32Array>} */
  const known = new Map()
  const scores = x => {
    let row = known.get(x)
    if (!row) {
      const own = lettersOf(x)
      known.set(x, (row = Float32Array.from(list, (w, i) => alike(x, w, own, letters[i]))))
    }
    return row
  }
  return { words, at, scores }
}

/** הציון של כל מקום שהדיבור יכול להתחיל בו @param {ReturnType<typeof vocabulary>} text @param {string} lemma @param {number} from
 * @returns {Map<number, number>} */
function places({ words, at, scores }, lemma, from) {
  const all = (lemma.match(/[^\s\ufffc־]+/g) || [])
      .map(t => ({ text: bare(t), short: /[א-ת]["״][א-ת]/.test(t) }))
      .filter(x => x.text && !FILLER.has(x.text)),
    head = all.slice(0, HEAD),
    out = new Map()
  if (!head.length) return out
  const initials = all.map(x => x.text[0]).join(''),
    rows = head.map(x => scores(x.text))
  for (let i = from; i < words.length; i++) {
    let s = 0
    for (let j = 0, to = i; j < head.length && to < words.length; j++) {
      const whole = rows[j][at[to]],
        n = whole < 2 && head[j].short ? spelled(head[j].text, words, to) : 0
      s += n ? 2 : whole
      to += n || 1
    }
    s /= head.length
    if (all.length > 1 && words[i] === initials) s = Math.max(s, 2) // ולהפך: בטקסט עכ"פ, ובדיבור "על כל פנים"
    if (s >= LEAST) out.set(i - from, s)
  }
  return out
}

/** לכל דיבור – המילה שהוא מתחיל בה, או null; הסדר נשמר
 * @param {string[]} words @param {string[]} lemmas @returns {{ at: number | null, score: number }[]} */
export function align(words, lemmas) {
  const text = vocabulary(words),
    out = [],
    batch = Math.max(20, Math.floor(CELLS / (words.length + 1)))
  let from = 0
  for (let k = 0; k < lemmas.length; k += batch) {
    const got = alignBatch(text, lemmas.slice(k, k + batch), from)
    let last = 0
    for (const g of got) {
      if (g.at != null) last = g.at
      out.push(g.at == null ? g : { at: g.at + from, score: g.score })
    }
    from += last
  }
  return out
}

function alignBatch(text, lemmas, start) {
  const n = text.words.length - start,
    options = lemmas.map(l => places(text, l, start)),
    /** @type {Int32Array[]} מאיפה הגיעו: מינוס 1 – הדיבור לא נמצא */
    back = []
  // best[j] – הציון הטוב ביותר כשהביאור האחרון שנמצא עומד במילה j-1
  let best = new Float64Array(n + 1).fill(-Infinity)
  best[0] = 0
  const spots = new Float64Array(n + 1)
  for (const option of options) {
    const next = best.slice(),
      from = new Int32Array(n + 1).fill(-1)
    for (const [i, s] of option) spots[i + 1] = s
    let run = 0
    for (let j = 0; j <= n; j++) {
      if (best[j] > best[run]) run = j
      const s = spots[j]
      if (s && best[run] + s > next[j]) {
        next[j] = best[run] + s
        from[j] = run
      }
    }
    for (const i of option.keys()) spots[i + 1] = 0
    back.push(from)
    best = next
  }
  let j = 0
  for (let i = 1; i <= n; i++) if (best[i] > best[j]) j = i
  /** @type {{ at: number | null, score: number }[]} */
  const out = new Array(lemmas.length)
  for (let k = lemmas.length - 1; k >= 0; k--) {
    const from = back[k][j]
    out[k] = from < 0 ? { at: null, score: 0 } : { at: j - 1, score: options[k].get(j - 1) || 0 }
    if (from >= 0) j = from
  }
  return out
}
