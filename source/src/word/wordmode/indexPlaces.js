// @ts-check
// המקום של כל סימון בעמודים: הפסקה במנוע שמתאימה לפסקה בקובץ, והאות שלפני הסימון.

/** @typedef {{ path: number[], text: string, at: number[] }} EnginePara at – המקום במנוע של כל תו שנראה */

const THING = '\ufffc',
  LOOK_AHEAD = 60

/** @param {[number[], string, string[]][]} list @returns {EnginePara[]} */
export const engineParas = list =>
  list.map(([path, all, objects]) => {
    let text = '',
      k = 0
    /** @type {number[]} */
    const at = []
    for (let i = 0; i < all.length; i++) {
      const seen = all[i] === THING ? (objects[k++] || '').replaceAll(THING, '') : all[i]
      for (let n = 0; n < seen.length; n++) at.push(i)
      text += seen
    }
    at.push(all.length)
    return { path, text, at }
  })

const sign = (/** @type {string} */ text) => text.replace(/\s+/g, '')

/** @param {{ marks: import('./indexEntries.js').Mark[], paras: string[] }} file @param {EnginePara[]} list
 * @returns {{ path: number[], off: number }[]} */
export function spotsOfMarks({ marks, paras }, list) {
  // הפסקאות באותו סדר. כשיש אחת רק בצד אחד, ממשיכים מהבאה שהטקסט שלה זהה
  const signs = list.map(p => sign(p.text)),
    /** @type {number[]} */
    to = []
  let j = 0
  for (const text of paras) {
    const own = sign(text)
    let at = signs[j] === own ? j : -1
    if (at < 0 && own) {
      const found = signs.indexOf(own, j)
      if (found >= 0 && found - j <= LOOK_AHEAD) at = found
    }
    to.push(at < 0 ? Math.min(j, list.length - 1) : at)
    j = Math.min(list.length - 1, (at < 0 ? j : at) + 1)
  }
  return marks.map(({ para, before }) => {
    if (para < 0) {
      const last = list[list.length - 1]
      return { path: last.path, off: last.at[last.at.length - 1] }
    }
    const own = list[to[para]],
      seen = Math.min(before.length, own.at.length - 1)
    return { path: own.path, off: seen ? own.at[seen - 1] + 1 : own.at[0] }
  })
}
