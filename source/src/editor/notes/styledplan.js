// @ts-check
// פירוש שכתוב בתוך החיבור בסגנון משלו, כפסקאות או כמילים בתוך השורה: איזו הערה יוצאת מכל אחד, ואיפה היא תעמוד.
// בלי העורך: מקבל פסקאות (typed.js) ומחזיר מקומות. ההתאמה לפי הסימן ולפי הדיבור המתחיל היא של המנועים הקיימים
import { align, wordsIn } from '../../io/codes/match.js'
import { headOf, marksIn, pairsOf } from '../../shared/typednotes.js'

const LETTER = /[\p{L}\p{N}]/u
const CLEAR = 1.5 // ציון נמוך מזה הוא מילה דומה בלבד (io/codes/place.js)
const SAME = 2.5, // וכאן כל המילים זהות, או כמעט
  FIRST = 3,
  LONG = 12 // דיבור ארוך מזה הוא כבר לא ציטוט
const OPEN = { '(': ')', '[': ']', '{': '}' }

/** @typedef {import('./typed.js').Block & { key: string, can: boolean, full: boolean }} StyledBlock
 *   key – סגנון הפסקה, 'p:…' או 'h:…'; can – הפסקה יכולה לצאת מהטקסט; full – יש בה הערה, ולכן היא נשארת
 * @typedef {{ index: number, key: string, head: any, from: number, how: string, at: { index: number, off: number } | null,
 *   mark: any, paras: number[], unsure?: boolean }} Item
 *   index – הפסקה; from – איפה מתחיל התוכן; at – המקום של הציון, סוף המילה שלפניו; mark – הסימן שיורד מהטקסט;
 *   how – sign, words או end; unsure – יש בטקסט עוד סימן כזה */

/** הסגנונות שהפסקה כולה כתובה בהם: סגנון הפסקה, וסגנון טקסט שחל על כל המילים @param {StyledBlock} b */
export function keysOf(b) {
  if (!b.can || !LETTER.test(b.text)) return []
  const [one] = b.spans,
    whole = one && !LETTER.test(b.text.slice(0, one[0]) + b.text.slice(one[1]))
  return [...(whole ? ['c:' + one[2]] : []), ...(b.key[0] === 'p' ? [b.key] : [])]
}

/** מילים בסגנון טקסט, בלי הסוגריים שסביבן @param {StyledBlock} b @param {number} index @param {Set<string>} chosen */
function inlineOf(b, index, chosen) {
  return b.spans.flatMap(([from, to, id]) => {
    const text = b.text.slice(from, to)
    if (!chosen.has('c:' + id) || !LETTER.test(text)) return []
    let a = from + text.length - text.trimStart().length,
      z = from + text.trimEnd().length
    const cut = [a, z],
      pair = (x, y) => !!OPEN[b.text[x]] && OPEN[b.text[x]] === b.text[y]
    if (pair(a, z - 1)) {
      a++
      z--
    } else if (pair(a - 1, z)) {
      cut[0]--
      cut[1]++
    }
    return [{ index, key: 'c:' + id, a, z, cut, bad: text.includes('\ufffc') || !LETTER.test(b.text.slice(a, z)) }]
  })
}

/** חלקים של החיבור: טקסט, ואחריו הפסקאות שיוצאות ממנו. כותרת בין שתי הערות לא פותחת חלק חדש
 * @param {StyledBlock[]} blocks @param {Set<string>} chosen */
function partsOf(blocks, chosen) {
  const parts = [],
    left = []
  /** @type {{ scope: number[], items: Item[] } | null} */
  let now = null
  let heads = []
  blocks.forEach((b, index) => {
    if (!LETTER.test(b.text)) return
    const key = keysOf(b).find(k => chosen.has(k))
    if (!key) {
      if (b.key[0] === 'h') return void heads.push(index)
      if (!now || now.items.length) parts.push((now = { scope: [], items: [] }))
      now.scope.push(...heads, index)
      heads = []
    } else if (!now || b.full) left.push(index)
    else {
      now.items.push({ index, key, head: headOf(b), from: 0, how: '', at: null, mark: null, paras: [index] })
    }
  })
  return { parts: parts.filter(p => p.items.length), left }
}

/** לפי הסימן: הצורה שהכי הרבה מהסימנים שלה נמצאו בטקסט, לכל סגנון לבדו
 * @param {Item[][]} lists ההערות של סגנון אחד, לפי החלקים @param {(kind: string) => any[][]} marksOf */
function bySigns(lists, marksOf) {
  const count = lists.flat().filter(x => x.head).length
  let best = []
  for (const kind of ['א', '1'])
    for (const marks of marksOf(kind)) {
      const pairs = lists.flatMap(list => {
        const signed = list.filter(x => x.head?.shape.includes(kind)).map(x => ({ ...x.head, index: x.index, x }))
        if (!signed.length) return []
        const { first, last } = /** @type {any} */ (list)
        return pairsOf(
          signed,
          marks.filter(m => m.index >= first && m.index <= last)
        )
      })
      if (pairs.length > best.length) best = pairs
    }
  // סימן אחד מתוך רבים הוא מקרה
  if (best.length > 1 || count === 1)
    for (const { item, mark, unsure } of best) {
      Object.assign(item.x, { how: 'sign', mark, unsure, from: item.from, at: { index: mark.index, off: mark.from } })
    }
}

/** הדיבור המתחיל: מה שמובדל בעיצוב בראש הפסקה, ואם אין – עד סימן הפיסוק הראשון. בלי שניהם נבדקות המילים הראשונות,
 * והן צריכות להיות בדיוק מה שכתוב בטקסט
 * @param {string} text @param {number} bold אורך המובדל @returns {{ lemma: string, least: number }} */
function lemmaOf(text, bold) {
  const clean = (bold ? text.slice(0, bold) : text).replace(/^\s*(?:ב?ד["״]ה\s+)/, ''),
    end = clean.search(/[.:–]|\s-\s/),
    lemma = bold || end < 0 ? clean : clean.slice(0, end),
    words = lemma.trim().split(/\s+/)
  if ((bold || end > 0) && words.length <= LONG) return { lemma, least: CLEAR }
  return { lemma: words.length < FIRST ? '' : words.slice(0, FIRST).join(' '), least: SAME }
}

/** איפה מתחיל הטקסט: אחרי המספר. מילה כמו "תנא." נראית כמספר, והיא מספר רק כשהיא ממשיכה את ההערה שלפניה
 * @param {Item} x @param {Item | undefined} before */
const skipOf = ({ head }, before) =>
  head && (!/^[א-ת]{2,}\.$/.test(head.sign) || head.value === (before?.head?.value || 0) + 1) ? head.from : 0

/**
 * @param {StyledBlock[]} blocks @param {Set<string>} chosen הסגנונות שהופכים להערות
 * @param {{ join?: string, lead?: (b: StyledBlock, from: number) => number }} [opts]
 *   join – each: כל פסקה הערה; own: פסקה בלי סימן ובלי דיבור ממשיכה את הקודמת; run: כל הרצף הערה אחת;
 *   lead – כמה תווים מובדלים בעיצוב בראש הפסקה
 * @returns {{ notes: Item[], inline: any[], left: number[] }} left – פסקאות שנשארות: אין טקסט לפניהן, או שיש בהן הערה
 */
export function planStyled(blocks, chosen, { join = 'each', lead = () => 0 } = {}) {
  const { parts, left } = partsOf(blocks, chosen),
    own = new Set([...left, ...parts.flatMap(p => p.items.map(x => x.index))]),
    inline = blocks.flatMap((b, i) => (own.has(i) ? [] : inlineOf(b, i, chosen))),
    /** @type {Map<string, any[][]>} */
    known = new Map(),
    /** @type {Map<number, [number, number][]>} מה שיורד מהטקסט אינו מילים שלו */
    gone = new Map(),
    hide = (index, from, to) => gone.set(index, [...(gone.get(index) || []), [from, to]])
  const marksOf = kind => {
    const got = known.get(kind) || marksIn(blocks, kind, own)
    known.set(kind, got)
    return got
  }
  for (const x of inline) if (!x.bad) hide(x.index, x.cut[0], x.cut[1])
  for (const key of chosen)
    bySigns(
      parts.map(p =>
        Object.assign(
          p.items.filter(x => x.key === key),
          { first: p.scope[0], last: p.scope.at(-1) }
        )
      ),
      marksOf
    )
  for (const { items } of parts) for (const x of items) if (x.mark) hide(x.mark.index, x.mark.from, x.mark.to)

  /** @type {Item[]} */
  const notes = []
  for (const { scope, items } of parts) {
    const words = scope.flatMap(index => {
        const out = gone.get(index) || []
        return wordsIn(blocks[index].text)
          .filter(w => !out.some(([from, to]) => w.at < to && w.end > from))
          .map(w => ({ ...w, index }))
      }),
      texts = scope.filter(i => !blocks[i].level && blocks[i].key[0] !== 'h'),
      end = index => ({ index, off: blocks[index].text.trimEnd().length })
    for (const key of chosen) {
      const mine = items.filter(x => x.key === key),
        open = mine.filter(x => !x.at),
        lemmas = open.map(x => {
          const b = blocks[x.index],
            skip = skipOf(x, mine[mine.indexOf(x) - 1])
          return lemmaOf(b.text.slice(skip), lead(b, skip))
        }),
        got = align(
          words.map(w => w.text),
          lemmas.map(x => x.lemma)
        )
      open.forEach((x, k) => {
        const { at, score } = got[k]
        if (at != null && score >= lemmas[k].least)
          Object.assign(x, { how: 'words', at: { index: words[at].index, off: words[at].end } })
      })
      // מה שלא נמצא: בסוף הפסקה של ההערה שלפניו, ולא אחרי ההערה הבאה
      let before = null
      mine.forEach((x, k) => {
        if (x.at) return void (before = x.at)
        const next = mine.slice(k + 1).find(y => y.at && y.how !== 'end')?.at
        let at = end(before ? before.index : (texts.at(-1) ?? scope[scope.length - 1]))
        if (next && (next.index < at.index || (next.index === at.index && next.off < at.off))) at = next
        Object.assign(x, { how: 'end', at })
      })
    }
    /** @type {Item | null} */
    let last = null
    for (const x of items) {
      const goes =
        last?.key === x.key && x.how !== 'sign' && (join === 'run' || (join === 'own' && x.how === 'end' && !x.head))
      if (goes) last?.paras.push(x.index)
      else notes.push((last = x))
    }
  }
  return { notes, inline, left }
}
