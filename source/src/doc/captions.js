// @ts-check
// כיתובים ממוספרים, כמו "הוספת כיתוב" ב־Word: תווית (איור, טבלה או מה שהמשתמש כתב) ומספר שמתעדכן לבד.
// לתמונה, צורה ותרשים – הכיתוב הוא חלק מהתמונה: הטקסט המלא ב־caption, והמאפיין cap אומר איזה חלק ממנו הוא מספר.
// לטבלה – פסקה רגילה, והמספר שבה הוא צומת seq. שני הסוגים נספרים יחד, לפי התווית ולפי הסדר בחיבור.
// כיתוב בלי cap או seq הוא טקסט חופשי, ולא נוגעים בו.
import { MARK_FORMATS } from '../util.js'
import { plainText } from './plaintext.js'

/** @typedef {{ label: string, fmt: string, chap: boolean, n: string }} Numbered תווית, צורת המספר, עם מספר הפרק, המספר שמוצג */
/** @typedef {Numbered & { above: boolean }} ImageCap */

export const LABELS = ['איור', 'טבלה']
/** צורות המספר לפי הסדר בחלון, והמתג המקביל בשדה SEQ של Word
 * @type {Array<[string, string]>} */
export const CAPTION_FORMATS = [
  ['num', 'ARABIC'],
  ['heb', 'HEBREW1'],
  ['alpha', 'alphabetic'],
  ['alpha-up', 'ALPHABETIC'],
  ['roman', 'roman'],
  ['roman-up', 'ROMAN']
]
const KNOWN = new Set(CAPTION_FORMATS.map(f => f[0]))
export const CHAPTER_MARK = '-'

const text = v => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 40) : '')
/** @param {any} a @returns {Numbered} */
export const cleanNumbered = a => ({
  label: text(a?.label),
  fmt: KNOWN.has(a?.fmt) ? a.fmt : 'num',
  chap: a?.chap === true,
  n: text(a?.n)
})
/** @param {any} a @returns {ImageCap | null} */
export const cleanCap = a =>
  a && typeof a === 'object' && text(a.label) ? { ...cleanNumbered(a), above: a.above === true } : null

/** התווית והמספר, כמו שהם כתובים @param {Numbered} c */
export const capHead = c => c.label + ' ' + c.n
/** תמונה שהמספר שלה עוד כתוב בתחילת הכיתוב (מי שמחק אותו הפך את הכיתוב לטקסט חופשי) @param {any} a */
export const isNumbered = a => !!a.cap && String(a.caption || '').startsWith(capHead(a.cap))
/** מה שכתוב אחרי המספר, בלי סימן ההפרדה @param {string} s */
export const capBody = s => s.replace(/^[\s:.–—-]+/, '')
/** @param {Numbered} c @param {string} body */
export const fullCaption = (c, body) => capHead(c) + (body ? ': ' + body : '')

/** האם זו פסקת כיתוב @param {any} node */
export const isCaptionPara = node =>
  node.type.name === 'paragraph' && node.children.some(/** @param {any} c */ c => c.type.name === 'seq')

// ---------- הספירה ----------
const LATIN = /^(num|hier)$/
/** מספר הפרק: הכותרות הראשיות, באותה צורה (אותיות או ספרות) שבה הן ממוספרות
 * @param {any} meta @param {number} n @param {string} fmt */
function chapterText(meta, n, fmt) {
  const style = meta.styles?.heading?.[1] || {},
    kind = meta.styles?.headingNumbering?.hier ? 'hier' : style.num || 'none',
    form = kind === 'custom' ? style.numForm || 'heb-g' : kind
  return MARK_FORMATS[form === 'none' ? fmt : LATIN.test(form) ? 'num' : 'heb'].f(n)
}

/** @typedef {{ pos: number, node: any, host: any, id: string, cap: Numbered, n: string }} Counted
 * host – הפסקה או התמונה; n – המספר הנכון לפי המקום */
/** כל הכיתובים הממוספרים לפי הסדר @param {import('prosemirror-model').Node} doc @param {any} meta @returns {Counted[]} */
export function countCaptions(doc, meta) {
  /** @type {Counted[]} */
  const out = []
  /** @type {Map<string, number>} */
  const counts = new Map(),
    /** @type {Map<string, number>} */
    lastChapter = new Map() // תווית → הפרק שבו נספרה לאחרונה
  // כותרת בלי מספר לא פותחת פרק, אלא אם הכותרות הראשיות אינן ממוספרות בכלל
  const plain = (meta.styles?.heading?.[1]?.num || 'none') === 'none' && !meta.styles?.headingNumbering?.hier
  let chapter = 0
  const next = ({ label, chap }) => {
    const n = chap && lastChapter.get(label) !== chapter ? 1 : (counts.get(label) || 0) + 1
    lastChapter.set(label, chapter)
    counts.set(label, n)
    return n
  }
  doc.descendants((node, pos, parent) => {
    const type = node.type.name
    if (type === 'heading' && node.attrs.level === 1 && (plain || node.attrs.numbered !== false)) chapter++
    if (meta.word && node.isTextblock) countWordText(node, meta, counts)
    const cap = type === 'seq' ? node.attrs : type === 'image' && isNumbered(node.attrs) ? node.attrs.cap : null
    if (!cap) return true
    const n = MARK_FORMATS[KNOWN.has(cap.fmt) ? cap.fmt : 'num'].f(next(cap)),
      host = type === 'seq' ? parent : node
    out.push({
      pos,
      node,
      host,
      id: host.attrs.id,
      cap,
      n: cap.chap && chapter ? chapterText(meta, chapter, cap.fmt) + CHAPTER_MARK + n : n
    })
    return false
  })
  return out
}

// במסמך Word פתוח הכיתובים המקוריים הם טקסט, והחדשים ממשיכים את המספור שלהם
function countWordText(node, meta, counts) {
  const style = meta.styles?.para?.[node.attrs.style]
  if (!/caption|כיתוב/i.test([style?.word, style?.name].join(' '))) return
  const m = /^\s*(\S.*?)\s+(\d+)(?!\d)/.exec(node.textContent)
  if (m) counts.set(m[1], Math.max(counts.get(m[1]) || 0, +m[2]))
}

/** מה שצריך לעדכן אחרי הוספה, מחיקה או העברה @param {import('prosemirror-model').Node} doc @param {any} meta
 * @returns {{ pos: number, attrs: Record<string, any> }[]} */
export const captionUpdates = (doc, meta) =>
  countCaptions(doc, meta)
    .filter(c => c.n !== c.cap.n)
    .map(({ pos, node, cap, n }) => {
      if (node.type.name === 'seq') return { pos, attrs: { n } }
      const fresh = { ...cap, n }
      return { pos, attrs: { cap: fresh, caption: capHead(fresh) + node.attrs.caption.slice(capHead(cap).length) } }
    })

/** @typedef {{ id: string, pos: number, label: string, num: string, text: string, body: string }} Caption
 * num – "איור 3"; text – הכיתוב כולו; body – בלי התווית והמספר */
/** לרשימת איורים, להפניות ולייצוא @param {import('prosemirror-model').Node} doc @param {any} meta @returns {Caption[]} */
export const listCaptions = (doc, meta) =>
  countCaptions(doc, meta).map(({ pos, node, host, id, cap, n }) => {
    if (node.type.name === 'image') {
      const body = capBody(node.attrs.caption.slice(capHead(cap).length)),
        fresh = { ...cap, n }
      return { id, pos, label: cap.label, num: capHead(fresh), text: fullCaption(fresh, body), body }
    }
    let at = 0
    host.forEach((c, off) => {
      if (c === node) at = off
    })
    const whole = plainText(host),
      num = (plainText(host, at) + ' ' + n).trim(),
      before = plainText(host, at + 1)
    return {
      id,
      pos,
      label: cap.label,
      num,
      text: num + whole.slice(before.length),
      body: capBody(whole.slice(before.length))
    }
  })

/** התוויות שבחיבור, ואחריהן הקבועות @param {import('prosemirror-model').Node} doc @param {any} meta */
export const captionLabels = (doc, meta) => [
  ...new Set([
    ...LABELS,
    ...countCaptions(doc, meta)
      .map(c => c.cap.label)
      .filter(Boolean)
  ])
]
