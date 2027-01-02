// @ts-check
// המספרים של הפסקאות הממוספרות במסמך Word, לפי הסדר במסמך, גם בתוך טבלאות
import { labelText } from '../doc/listformat.js'
import { wordCounter } from '../doc/wordcount.js'

/** הרמות של מופע: של ההגדרה, ובמקומן אלה שהמופע מגדיר בעצמו @param {any} wnum meta.wnum @param {string} numId @returns {any} */
export function numLevels(wnum, numId) {
  const num = wnum?.nums[numId],
    common = num && wnum.abs[num.abs]
  return common && num.own ? { ...common, ...num.own } : common
}

/** see – מקבל את המספרים של כל פסקה ממוספרת @param {any} doc @param {any} meta
 * @param {(pos: number, counts: (number | undefined)[]) => void} [see]
 * @returns {[number, any, string | null][]} הפסקאות שהתווית שלהן השתנתה */
export function computeLabels(doc, meta, see) {
  const wn = meta.wnum
  /** @type {[number, any, string | null][]} */
  const out = []
  if (!wn) return out
  const count = wordCounter()
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    const eff = node.attrs.wnum || wn.styleNum?.[node.attrs.style || meta.settings.defaultStyle] || null
    let wl = null
    if (eff && eff !== '0' && (node.content.size || !wn.ends?.includes(node.attrs.id))) {
      const [numId, l] = eff.split(':'),
        ilvl = +l || 0,
        num = wn.nums[numId],
        lv = numLevels(wn, numId),
        lvl = lv?.[ilvl]
      if (lvl) {
        const counts = count(numId, ilvl, {
          list: num.abs,
          level: k => wn.abs[num.abs][k],
          own: k => num.own?.[k],
          start: k => num.starts?.[k]
        })
        see?.(pos, counts)
        const label = labelText(lv, ilvl, counts)
        wl = numId + ':' + ilvl + '|' + label.replace(/\|/g, '/') + '|' + (label ? lvl.suff || 'tab' : 'nothing')
      }
    }
    if (node.attrs.wl !== wl) out.push([pos, node, wl])
    return false
  })
  return out
}
