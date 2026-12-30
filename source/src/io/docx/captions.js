// @ts-check
// קריאת כיתובים ממוספרים מ־Word: שדה SEQ → צומת seq, וכיתוב שצמוד לתמונה מצטרף אליה (הכתיבה – io/export/docxfields.js).
import { Fragment } from 'prosemirror-model'
import { schema } from '../../doc/schema.js'
import { CAPTION_FORMATS, CHAPTER_MARK, isCaptionPara } from '../../doc/captions.js'
import { plainText } from '../../doc/plaintext.js'
import { newId } from '../../util.js'

/** @param {string} instr @param {string} result */
export function readSeq(instr, result) {
  const label = (instr.trim().split(/\s+/)[1] || '').replace(/"/g, '').replace(/_/g, ' '),
    format = /\\\*\s*(?!MERGEFORMAT)(\w+)/i.exec(instr)?.[1] || 'ARABIC',
    known =
      CAPTION_FORMATS.find(f => f[1] === format) ||
      CAPTION_FORMATS.find(f => f[1].toLowerCase() === format.toLowerCase())
  if (!label || /\\h(\s|$)/.test(instr)) return null
  return schema.nodes.seq.create({
    label,
    fmt: known?.[0] || 'num',
    chap: /\\s\s*\d/.test(instr),
    n: result.trim()
  })
}

/** מספר הפרק כתוב כטקסט לפני השדה, ושייך למספר של הכיתוב @param {any[]} content */
export function joinChapter(content) {
  if (!content.some(n => n.type.name === 'seq' && n.attrs.chap)) return content
  // ב־Word מספר הפרק והמקף שאחריו הם ריצות נפרדות
  content = [...Fragment.fromArray(content).content]
  return content.flatMap((n, i) => {
    const next = content[i + 1]
    if (n.type.name === 'seq' && n.attrs.chap) {
      const m = chapterBefore(content[i - 1])
      return [m ? n.type.create({ ...n.attrs, n: m + n.attrs.n }, null, n.marks) : n]
    }
    const m = next?.type.name === 'seq' && next.attrs.chap && chapterBefore(n)
    if (!m) return [n]
    const rest = n.text.slice(0, n.text.length - m.length)
    return rest ? [schema.text(rest, n.marks)] : []
  })
}
const chapterBefore = n => (n?.isText && new RegExp(`[^\\s]+${CHAPTER_MARK}$`).exec(n.text)?.[0]) || ''

/** @param {any} p פסקת כיתוב @param {boolean} above */
function asImageCaption(p, above) {
  if (!isCaptionPara(p)) return { caption: p.textContent.trim() }
  let at = 0
  /** @type {any} */
  let seq = null
  p.forEach((c, off) => {
    if (!seq && c.type.name === 'seq') [seq, at] = [c, off]
  })
  const caption = plainText(p),
    { label, fmt, chap, n } = seq.attrs
  // תווית שונה משם הסדרה: הטקסט נשאר כמו שהוא, בלי מספור
  return plainText(p, at) === label && caption.startsWith(label + ' ' + n)
    ? { caption, cap: { label, fmt, chap, n, above } }
    : { caption }
}

/** הכיתוב של תמונה שנמחקה במעקב נמחק איתה, ובתמונה עצמה הוא נשאר שלם @param {any} p */
const unerased = p => p.copy(Fragment.from(p.children.map(c => c.mark(c.marks.filter(m => m.type.name !== 'del')))))

/** פסקת כיתוב שאחרי תמונה (או לפניה, כשהיא צמודה לפסקה הבאה) היא הכיתוב שלה
 * @param {any[]} nodes @param {Set<any>} captions הפסקאות שבסגנון כיתוב
 * @param {(from: string, to: string) => void} moved ההפניות לפסקה עוברות לתמונה */
export function mergeCaptions(nodes, captions, moved) {
  /** @type {any[]} */
  const out = []
  const join = (image, p, above) => {
    const found = asImageCaption(image.attrs.tc?.del ? unerased(p) : p, above)
    // בייצוא מרושם הכיתוב הוא גם הטקסט החלופי, אלא אם נכתב אחד אחר
    const alt = image.attrs.alt === found.caption ? '' : image.attrs.alt,
      id = image.attrs.id || newId()
    out[out.length - 1] = image.type.create({ ...image.attrs, ...found, alt, id })
    moved(p.attrs.id, id)
  }
  nodes.forEach((n, i) => {
    const prev = out.at(-1),
      onward = isAbove(n) && nodes[i + 1] && nodes[i + 1].type.name !== 'paragraph'
    if (n.type.name === 'image' && captions.has(prev) && isAbove(prev)) join(n, prev, true)
    else if (
      captions.has(n) &&
      !onward &&
      prev?.type.name === 'image' &&
      !prev.attrs.caption &&
      plainText(n).length < 300
    )
      join(prev, n, false)
    else out.push(n)
  })
  return out
}
const isAbove = n => isCaptionPara(n) && !!n.attrs.keepNext
