// @ts-check
// שדות של Word: הבנייה שלהם, וההוראות של כיתוב, ערך במפתח וציטוט. משותף לשני הכותבים (io/export/docx.js ו־
// word/wordmode/write.js). הקריאה חזרה – io/docx/refs.js.
import { CAPTION_FORMATS, capBody, capHead, CHAPTER_MARK } from '../../doc/captions.js'
import { X } from './xmlesc.js'

/** טקסט בתוך הוראה של שדה @param {any} s */
export const quoted = s => String(s).replace(/"/g, "'")
export const simpleField = (instr, runs, dirty = false) =>
  `<w:fldSimple w:instr="${X(instr)}"${dirty ? ' w:dirty="true"' : ''}>${runs}</w:fldSimple>`
export const fieldChar = type => `<w:r><w:fldChar w:fldCharType="${type}"/></w:r>`
export const instrRun = instr => `<w:r><w:instrText xml:space="preserve">${X(instr)}</w:instrText></w:r>`

/** שדה על פני כמה פסקאות: ההתחלה בראשונה והסוף באחרונה
 * @param {string} instr @param {string[]} paras תוכן הפסקאות @param {(i: number) => string} pPr */
export function blockField(instr, paras, pPr) {
  if (!paras.length) paras = ['']
  return paras
    .map(
      (inner, i) =>
        `<w:p>${pPr(i)}${i === 0 ? fieldChar('begin') + instrRun(instr) + fieldChar('separate') : ''}${inner}${i === paras.length - 1 ? fieldChar('end') : ''}</w:p>`
    )
    .join('')
}

/** השם של סדרת הכיתובים: בלי רווחים, כמו ש־Word כותב @param {string} label */
export const seqName = label => quoted(label).trim().replace(/\s+/g, '_') || 'Caption'

/** המספר של כיתוב. מספר הפרק הוא טקסט: מספרי הכותרות בקובץ הם טקסט, ואין שדה שיודע לקרוא אותם
 * @param {import('../../doc/captions.js').Numbered} cap @param {(text: string) => string} run */
export function seqField(cap, run) {
  const cut = cap.chap ? cap.n.lastIndexOf(CHAPTER_MARK) + 1 : 0,
    format = CAPTION_FORMATS.find(f => f[0] === cap.fmt)?.[1] || 'ARABIC'
  return (
    (cut ? run(cap.n.slice(0, cut)) : '') +
    simpleField(` SEQ ${seqName(cap.label)} \\* ${format} ${cap.chap ? '\\s 1 ' : ''}`, run(cap.n.slice(cut)))
  )
}

/** ערך במפתח @param {any} a */
export function xeField(a) {
  const entry = a.sub ? a.term + ':' + a.sub : a.term
  return (
    fieldChar('begin') +
    instrRun(
      ` XE "${quoted(entry)}"${a.see ? ` \\t "ראה ${quoted(a.see)}"` : ''}${a.bold ? ' \\b' : ''}${a.italic ? ' \\i' : ''} `
    ) +
    fieldChar('end')
  )
}

// ב־Word אין שדה לצורת הציטוט שלנו: שדה ADDIN מציג את הטקסט, ו־Word שומר אותו ולא מחשב אותו מחדש
export const OWN_FIELD = { cite: 'KTAVYA_CITE', bib: 'KTAVYA_BIB' }
/** @param {string} name @param {any} data */
export const ownInstr = (name, data) => ` ADDIN ${name} ${JSON.stringify(data)} `
/** @param {any} a מאפייני הציטוט @param {(text: string) => string} run */
export const citeField = (a, run) =>
  simpleField(ownInstr(OWN_FIELD.cite, { src: a.src, page: a.page }), run(a.cache || ''))

/** פסקת הכיתוב של תמונה @param {any} a מאפייני התמונה @param {(text: string) => string} run
 * @param {CaptionMarks} [marks] @returns {string} */
export function captionParagraph(a, run, marks = NO_MARKS) {
  const head = a.cap ? capHead(a.cap) : '',
    rest = a.caption.slice(head.length),
    body = capBody(rest),
    gap = rest.slice(0, rest.length - body.length)
  const text = head
    ? marks.head(run(a.cap.label + ' ') + seqField(a.cap, run)) +
      (rest ? (gap ? run(gap) : '') + marks.body(run(body)) : '')
    : run(a.caption)
  return `<w:p><w:pPr><w:pStyle w:val="Caption"/>${a.cap?.above ? '<w:keepNext/>' : ''}<w:bidi/><w:jc w:val="center"/></w:pPr>${marks.whole(text)}</w:p>`
}
/** @typedef {{ whole: (xml: string) => string, head: (xml: string) => string, body: (xml: string) => string }} CaptionMarks
 * סימניות סביב הכיתוב כולו, התווית עם המספר, והטקסט שאחריהם */
const same = /** @param {string} xml */ xml => xml
/** @type {CaptionMarks} */
const NO_MARKS = { whole: same, head: same, body: same }
