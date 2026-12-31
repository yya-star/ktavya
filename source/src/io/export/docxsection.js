// @ts-check
// מאפייני המקטע ב־Word (w:sectPr): הדף והשוליים, גבולות ומספרי שורות, מספור העמודים, הטורים והיישור לגובה
import { hfEdges } from '../../doc/hfedges.js'
import { PAGE_FORMATS } from '../../doc/pagenumbers.js'
import { decorOf } from '../../doc/pagedecor.js'
import { ornateBorder } from './docxborderart.js'
import { bordersXml, lineNumbersXml } from './docxdecor.js'
import { twips } from '../ooxml.js'

/** @type {Record<string, string>} */
const START = { odd: 'oddPage', even: 'evenPage', continuous: 'continuous' }
/** @type {Record<string, string>} */
const VALIGN = { center: 'center', bottom: 'bottom', justify: 'both' }
/** @type {Record<string, string>} */
const CHAPTER_SEP = { '.': 'period', ':': 'colon', '–': 'enDash' }

/** מה שהמקטע נותן לכל הרצפים שבתוכו @param {any} a מאפייני מעבר המקטע @param {any} P layout.page */
export const sectionPart = (a, P) => {
  const opens = a.start !== 'continuous'
  return {
    m: { top: a.top, bottom: a.bottom, inner: a.inner, outer: a.outer },
    size: opens && a.w && a.h ? { w: a.w, h: a.h } : null,
    fmt: (opens && a.pnFmt) || P.pageNumFmt
  }
}

/** כותב את המקטעים לפי הסדר. ההפניות לכותרות ידועות רק בסוף, ובינתיים יש במקומן סימנים (docx.js) @param {any} meta */
export function sectionWriter(meta) {
  const P = meta.layout.page,
    decor = decorOf(meta),
    border = ornateBorder(meta) ? null : decor.border, // מסגרת מעוטרת מצוירת בכותרת העליונה
    vAlign = VALIGN[meta.layout.body.vAlign],
    // בפריסת הדפסה, או כשנקבעו בחלון – המרחקים עצמם; בעימוד תורני – לפי הרווח מהטקסט
    edges = (meta.settings?.printLayout === true && !meta.word && !meta.leaflet) || P.edgesOwn ? hfEdges(P) : null
  let first = true
  const numbers = r => {
    const fmt = (PAGE_FORMATS[r.fmt] || PAGE_FORMATS.heb).word,
      start = r.pnStart ?? (first ? P.firstPage || 1 : null),
      chapter = P.pageNumChap
        ? ` w:chapStyle="${P.pageNumChap}" w:chapSep="${CHAPTER_SEP[P.pageNumSep] || 'hyphen'}"`
        : ''
    return `<w:pgNumType w:fmt="${fmt}"${start == null ? '' : ` w:start="${Math.max(0, Math.round(+start) || 0)}"`}${chapter}/>`
  }
  const margins = r => {
    const m = { ...P, ...Object.fromEntries(Object.entries(r.m).filter(([, v]) => v != null)) },
      head = edges ? edges.head : Math.max(4, m.top - (P.headerGap ?? m.top / 2)),
      foot = edges ? edges.foot : Math.max(4, P.footerGap ?? m.bottom / 2)
    return `<w:pgMar w:top="${twips(m.top)}" w:right="${twips(P.mirror ? m.outer : m.inner)}" w:bottom="${twips(m.bottom)}" w:left="${twips(P.mirror ? m.inner : m.outer)}" w:header="${twips(head)}" w:footer="${twips(foot)}" w:gutter="${twips(P.gutter || 0)}"/>`
  }
  /** @param {any} r הרצף: start, cols, gap, rule, set, src ומה שנתן המקטע; title – דף שער, עם vAlign משלו; follows – המשך
   * המקטע אחרי שער שבתוכו @param {{ notes?: string }} [more] */
  return (r, { notes = '' } = {}) => {
    const { w, h } = r.size || P,
      align = r.title ? r.vAlign : vAlign,
      columns =
        r.cols > 1 ? `<w:cols w:num="${r.cols}" w:space="${twips(r.gap || 4)}"${r.rule ? ' w:sep="1"' : ''}/>` : '',
      xml =
        `<w:sectPr><!--KTHF${r.set}-->${notes}${START[r.start] ? `<w:type w:val="${START[r.start]}"/>` : ''}` +
        `<w:pgSz w:w="${twips(w)}" w:h="${twips(h)}"${w > h ? ' w:orient="landscape"' : ''}/>${margins(r)}` +
        // run.src – מקטע שנוצר רק בשביל טורים של סגנון או פסקה, ומספור השורות ממשיך בו
        bordersXml(border, first) +
        (r.title ? '' : lineNumbersXml(decor.lines, first, !!r.src || !!r.follows)) +
        numbers(r) +
        columns +
        (align ? `<w:vAlign w:val="${align}"/>` : '') +
        // במקטע רציף "עמוד ראשון שונה" היה מעלים כותרת באמצע עמוד
        (r.start === 'continuous' || r.follows ? '' : `<!--KTTP${r.set}-->`) +
        '<w:bidi/></w:sectPr>'
    first = false
    return xml
  }
}
/** ממלא את הסימנים, אחרי שהכותרות נכתבו @param {string} xml @param {{ refs: string, first: boolean }[]} sets */
export const fillSections = (xml, sets) =>
  xml
    .replace(/<!--KTHF(\d+)-->/g, (_, n) => sets[n].refs)
    .replace(/<!--KTTP(\d+)-->/g, (_, n) => (sets[n].first ? '<w:titlePg/>' : ''))

/** רוחב הטור שהבלוק עומד בו, במ״מ @param {any} run הרצף שנכתב (docx.js) @param {any} P layout.page */
export function columnRoom(run, P) {
  const m = { ...P, ...Object.fromEntries(Object.entries(run.m || {}).filter(([, v]) => v != null)) },
    cols = Math.max(1, run.cols || 1)
  return Math.max(10, ((run.size || P).w - m.inner - m.outer - (P.gutter || 0) - (run.gap || 4) * (cols - 1)) / cols)
}
