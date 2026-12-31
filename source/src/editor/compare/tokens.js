// @ts-check
// פסקה (או ביאור) כסדרה של מילים, רווחים, סימנים ואובייקטים, עם המקום של כל אחד במסמך. key – מה שמשווים: לפי האפשרויות,
// הבדל של רישיות, רווחים או ניקוד לא נחשב.

/** @typedef {{ letters?: boolean, ignoreCase?: boolean, ignoreSpace?: boolean, ignoreNikud?: boolean }} Options */
/** @typedef {{ key: string, from: number, to: number, light: boolean, space: boolean, end?: any, note?: any }} Token
 *   end – סוף פסקה (¶), עם הפסקה שהוא סוגר; note – ביאור */

const WORDS = /[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:["'׳״’][\p{L}\p{N}][\p{L}\p{N}\p{M}]*)*|\s+|./gsu
const LETTERS = /\s|.\p{M}*/gsu
const NIKUD = /[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7]/g // בלי מקף, פסק וסוף פסוק

/** @param {Options} options @returns {(text: string) => string} */
export function normalizer(options) {
  return text => {
    let key = text
    if (options.ignoreNikud) key = key.replace(NIKUD, '')
    if (options.ignoreCase) key = key.toLowerCase()
    if (options.ignoreSpace) key = key.replace(/\s+/g, ' ')
    return key
  }
}

/** @param {any} parent פסקה או ביאור @param {number} start המקום של תחילת התוכן @param {Options} options
 * @param {(node: any) => string} atomKey מזהה של אובייקט בשורה @returns {Token[]} */
export function tokensOf(parent, start, options, atomKey) {
  const normal = normalizer(options),
    pattern = options.letters ? LETTERS : WORDS
  /** @type {Token[]} */
  const out = []
  let text = '',
    from = start
  const flush = () => {
    for (const { 0: part, index } of text.matchAll(pattern)) {
      const at = from + index,
        space = /^\s/.test(part)
      out.push({
        key: normal(part),
        from: at,
        to: at + part.length,
        light: space || !/[\p{L}\p{N}]/u.test(part),
        space
      })
    }
    text = ''
  }
  parent.forEach((node, offset) => {
    if (node.isText) {
      if (!text) from = start + offset
      text += node.text
      return
    }
    flush()
    const at = start + offset
    out.push({
      key: '\u0001' + atomKey(node),
      from: at,
      to: at + node.nodeSize,
      light: false,
      space: false,
      ...(node.type.name === 'note' ? { note: node } : null)
    })
  })
  flush()
  return out
}
