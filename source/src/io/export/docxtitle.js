// @ts-check
// דפי שער ב־Word. כל שער הוא מקטע לעצמו: בלי כותרות ומספר עמוד, עם שוליים שמשאירים את הטקסט בתוך המסגרת, יישור לגובה
// (w:vAlign), והעיטור כציור מאחורי הטקסט. סימניות נסתרות אומרות לקריאה חזרה (io/docx/titles.js) איזה מקטע הוא שער ומה
// בו לא של הכותב, והצורה והעיטור עצמם נשמרים בהגדרות של רושם (ktMeta.titles)
import { formatEdges, parseEdges } from '../../doc/paraborders.js'
import { titlePlan } from '../../ornaments/titleart.js'
import { twips } from '../ooxml.js'
import { artBehind } from './docxshapes.js'

export const TITLE_MARK = '_kttp' // ואחריו מספר השער: בפסקה שבה העוגן של הציור
export const SPACER_MARK = '_ktspc' // שורה ריקה שנוספה בייצוא
/** גבול בין שער לטקסט שלפניו או אחריו, שאינו מעבר מקטע של הכותב */
export const TITLE_EDGE = '_ktedge'

const VALIGN = { center: 'center', spread: 'both', top: '' }
/** החלק מהמקום הפנוי שנכתב כרווח ממש. Word ממרכז לפי w:vAlign, והרווחים השווים לא מזיזים את הטקסט; תוכנות שמתעלמות
 * ממנו (LibreOffice) מציגות את הטקסט קרוב לאמצע. מה שנשאר – מקום להוסיף ב־Word עוד שורות בלי לגלוש מהעמוד */
const KEPT = 0.7
const PT_PER_MM = 72 / 25.4
/** הקווים של "שער פנימי": מעל השורה הראשונה ומתחת לאחרונה, כמו ב־CSS */
const RULE = { style: 'single', width: 0.75, color: '#6b4a22', space: 14 }

/** @param {{ meta: any, para: (n: any) => string, bookmarkId: () => number, measure: (text: string, font: string, size: number) => number }} tools */
export function titleWriter({ meta, para, bookmarkId, measure }) {
  const P = meta.layout.page,
    /** @type {any[]} */
    titles = []
  const styleOf = n => meta.styles.para[n.attrs.style || meta.settings.defaultStyle] || meta.styles.para.body
  const before = n => n.attrs.spaceBefore ?? styleOf(n)?.spaceBefore ?? 0

  /** הגובה של פסקה בנקודות, בהערכה @param {any} n @param {number} wide רוחב השורה בנקודות */
  function heightOf(n, wide) {
    const st = styleOf(n) || {},
      font = n.attrs.font || st.font
    let size = n.attrs.size || st.size || 12,
      run = 0
    n.forEach(c => {
      const own = c.marks.find(m => m.type.name === 'size')?.attrs.pt || n.attrs.size || st.size || 12
      size = Math.max(size, c.isText ? own : 0)
      if (c.isText) run += measure(c.text, font, own)
      else if (c.type.name === 'hard_break') run = Math.ceil(run / wide + 0.001) * wide
    })
    const line =
      n.attrs.lineExact ||
      (n.attrs.lineMin && Math.max(n.attrs.lineMin, size * 1.2)) ||
      size * (n.attrs.lineHeight || st.lh || 1.3)
    return Math.max(1, Math.ceil(run / wide)) * line + before(n) + (n.attrs.spaceAfter ?? st.spaceAfter ?? 6)
  }
  const mark = (name, inside = '') => {
    const id = bookmarkId()
    return `<w:bookmarkStart w:id="${id}" w:name="${name}"/>${inside}<w:bookmarkEnd w:id="${id}"/>`
  }
  const spacer = (points, inside) =>
    `<w:p><w:pPr><w:bidi/><w:spacing w:before="0" w:after="0" w:line="${Math.max(20, Math.round(points * 20))}" w:lineRule="exact"/></w:pPr>${inside}${mark(SPACER_MARK + bookmarkId())}</w:p>`

  /** @param {import('prosemirror-model').Node} n @param {any} sect המקטע שהשער עומד בו (docx.js: sect0) */
  function title(n, sect) {
    const own = Object.fromEntries(Object.entries(sect.m).filter(([, v]) => v != null)),
      m = { top: P.top, bottom: P.bottom, inner: P.inner, outer: P.outer, ...own },
      page = sect.size || P,
      room = { w: page.w - m.inner - m.outer - (P.gutter || 0), h: page.h - m.top - m.bottom },
      { shapes, inset, place, color, light } = titlePlan(n.attrs, room, 1),
      index = titles.length + 1,
      ruled = n.attrs.look === 'section' && !n.attrs.art
    let lines = n.children
    if (ruled)
      lines = lines.map((p, i) => {
        const edges = parseEdges(p.attrs.edges)
        if (!i) edges.top ||= RULE
        if (i === lines.length - 1) edges.bottom ||= RULE
        return p.type.create({ ...p.attrs, edges: formatEdges(edges) }, p.content, p.marks)
      })
    const wide = (room.w - 2 * inset.side) * PT_PER_MM,
      free = Math.max(
        0,
        (room.h - inset.top - inset.bottom) * PT_PER_MM - lines.reduce((sum, p) => sum + heightOf(p, wide), 0)
      ),
      // טקסט פרוש לגובה: הרווח מתחלק בין הקבוצות (שורה ש"נשארת עם הבאה" היא בקבוצה שלה)
      opens = lines.map((_, i) => i > 0 && !lines[i - 1].attrs.keepNext),
      count = opens.filter(Boolean).length,
      grouped = count < lines.length - 1,
      // נשאר מקום לשורה נוספת בגובה של הגדולה: במחשב שאין בו הגופן השם עלול לרדת לשתי שורות
      spare = grouped ? Math.max(free * 0.12, ...lines.map(p => (p.attrs.size || 0) * 1.25)) : free * (1 - KEPT),
      gap = place === 'spread' && count ? Math.round(Math.max(0, free - spare) / count) : 0
    if (gap)
      lines = lines.map((p, i) =>
        opens[i] ? p.type.create({ ...p.attrs, spaceBefore: before(p) + gap }, p.content, p.marks) : p
      )
    titles.push({
      look: n.attrs.look,
      ...(n.attrs.art ? { art: n.attrs.art } : {}),
      ...(gap ? { gap } : {}),
      ...(ruled ? { ruled } : {}),
      sect: { cols: sect.cols, gap: sect.gap, rule: sect.rule, m: own }
    })
    const art = artBehind(
        { shapes, ...room, id: 20000 + index * 40, name: String(index), color, light },
        { x: -inset.side, y: -inset.top, fromH: 'margin', fromV: 'margin' }
      ),
      anchor = mark(TITLE_MARK + index, art),
      half = place === 'center' ? (free * KEPT) / 2 : 0,
      text = lines.map(p => para(p)).join('')
    return {
      xml:
        place === 'spread'
          ? text.replace('</w:pPr>', '</w:pPr>' + anchor)
          : spacer(half, anchor) + text + (half ? spacer(half, '') : ''),
      run: {
        ...{ title: true, vAlign: VALIGN[place], cols: 1, gap: null, rule: false },
        m: {
          top: m.top + inset.top,
          bottom: m.bottom + inset.bottom,
          inner: m.inner + inset.side,
          outer: m.outer + inset.side
        }
      }
    }
  }
  return { title, titles }
}
