// @ts-check
// כותרות בשלושה אזורים ב־Word (doc/headerzones.js): פסקה לכל שורה, עם טאב במרכז וטאב בקצה – ימין, מרכז, שמאל.
// בפסקה מימין לשמאל הטאב שבקצה נקרא "right" גם שם, והטקסט נצמד לקצה השמאלי. השדות הם שדות של Word, והתמונות –
// תמונות בתוך השורה. הקריאה חזרה – io/docx/headzones.js
import { documentFields } from '../../doc/headerfields.js'
import { threeOf, zoneKey, zoneLook, zoneParts, zonePic } from '../../doc/headers.js'
import { X } from './xmlesc.js'
import { EMU_PER_MM, twips } from '../ooxml.js'

/** @typedef {import('../../doc/headerzones.js').Part} Part @typedef {import('../../doc/headerzones.js').Kind} Kind */
/** ההוראה של כל שדה. ‎\h בתאריך – לוח השנה העברי. MERGEFORMAT מבדיל בין הכותרת הנוכחית לבין "כותרת 1"
 * @type {Record<string, string>} */
const FIELDS = {
  page: 'PAGE \\* MERGEFORMAT',
  pages: 'NUMPAGES \\* MERGEFORMAT',
  chapter: 'STYLEREF 1 \\* MERGEFORMAT',
  h1: 'STYLEREF 1',
  h2: 'STYLEREF 2',
  title: 'TITLE \\* MERGEFORMAT',
  author: 'AUTHOR \\* MERGEFORMAT',
  file: 'FILENAME \\* MERGEFORMAT',
  date: 'DATE \\@ "d בMMMM yyyy"',
  hdate: 'DATE \\@ "d בMMMM yyyy" \\h',
  time: 'TIME \\@ "HH:mm"'
}
const TAB = '<w:r><w:rPr><w:rtl/></w:rPr><w:tab/></w:r>'
export const RULE = '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="817965"/></w:pBdr>'

/** בלי כותרת 1 במסמך Word מציג במקום STYLEREF הודעת שגיאה, ולכן השדה הוא שם החיבור – כמו בעימוד
 * @param {string} kind @param {boolean} chapters יש במסמך כותרת 1 */
const fieldOf = (kind, chapters) => (kind === 'chapter' && !chapters ? 'title' : kind)

/** @param {import('../../doc/headerzones.js').ZonePic} pic @param {string} rid @param {number} id */
const drawing = (pic, rid, id) => {
  const size = `cx="${Math.round(pic.w * EMU_PER_MM)}" cy="${Math.round(pic.h * EMU_PER_MM)}"`
  return (
    '<w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0">' +
    `<wp:extent ${size}/><wp:docPr id="${id}" name="תמונה בכותרת ${id}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="header"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`
  )
}

/** הפסקאות של שורת אזורים אחת
 * @param {any} P הגדרות העמוד של החיבור או של המקטע @param {Part} part @param {Kind} kind
 * @param {{ meta: any, textRun: (text: string, marks: any[], extra: any) => string, picture: (src: string) => { rid: string, id: number } | null,
 *   rule: boolean, chapters: boolean }} ctx picture – שומר תמונה בקובץ; chapters – יש במסמך כותרת 1 */
export function zoneParagraphs(P, part, kind, { meta, textRun, picture, rule, chapters }) {
  const Z = P.hfZones,
    // בדיוק כמו בדף ובשוליים שנכתבים (docxsection.js): טאב שעובר את השוליים אפילו במעט שובר את השורה
    width = twips(P.w) - twips(P.inner) - twips(P.outer) - twips(P.gutter || 0),
    values = documentFields(meta)
  const cells = threeOf(Z, part, kind).map((text, i) => {
    const key = zoneKey(part, kind, i),
      look = zoneLook(Z, key) || {},
      pic = zonePic(Z, key),
      extra = { size: look.size || true, bold: !!look.b, italic: !!look.i, color: look.color?.slice(1) },
      run = t => (t ? textRun(t, [], extra) : '')
    const image = pic && picture(pic.src),
      lines = text.split('\n').map(line =>
        zoneParts(line)
          .map(x => ({ ...x, kind: fieldOf(x.kind, chapters) }))
          .map(x =>
            x.kind === 'text'
              ? run(x.text || '')
              : `<w:fldSimple w:instr=" ${X(FIELDS[x.kind])} ">${run(values[x.kind] || '1')}</w:fldSimple>`
          )
          .join('')
      )
    if (pic && image) lines[0] = drawing(pic, image.rid, image.id) + lines[0]
    return lines
  })
  const count = Math.max(...cells.map(lines => lines.length))
  return Array.from(
    { length: count },
    (_, n) =>
      '<w:p><w:pPr>' +
      (rule ? RULE : '') +
      `<w:tabs><w:tab w:val="center" w:pos="${Math.round(width / 2)}"/><w:tab w:val="right" w:pos="${width}"/></w:tabs><w:bidi/><w:jc w:val="left"/></w:pPr>` +
      cells.map(lines => lines[n] || '').join(TAB) +
      '</w:p>'
  ).join('')
}
