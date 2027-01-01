// @ts-check
// דפי שער ב־Word. כל שער הוא מקטע לעצמו: בלי כותרות ומספר עמוד, עם שוליים שמשאירים את הטקסט בתוך המסגרת, רווחים שמעמידים
// אותו בגובה שלו, והעיטור כציור מאחורי הטקסט. סימניות נסתרות אומרות לקריאה חזרה (io/docx/titles.js) איזה מקטע הוא שער ומה
// בו לא של הכותב, והצורה והעיטור עצמם נשמרים בהגדרות של רושם (ktMeta.titles)
import { formatEdges, parseEdges } from '../../doc/paraborders.js'
import { titlePlan } from '../../shared/ornaments/titleart.js'
import { twips } from '../ooxml.js'
import { artBehind } from './docxart.js'
import { wrapLines } from './wraplines.js'

export const TITLE_MARK = '_kttp' // ואחריו מספר השער: בפסקה שבה העוגן של הציור
export const SPACER_MARK = '_ktspc' // שורה ריקה שנוספה בייצוא
/** גבול בין שער לטקסט שלפניו או אחריו, שאינו מעבר מקטע של הכותב */
export const TITLE_EDGE = '_ktedge'

/** מקום בתחתית שלא מתחלק לרווחים, בנקודות (5 מ״מ): גובה השורה בכל תוכנה שונה מעט */
const SPARE = 14
/** גופן חלופי יכול להיות רחב יותר: שורה שכמעט מלאה עלולה לרדת אז לשתי שורות, והמקום שלה נשמר */
const WIDER = 1.08
/** גובה השורה הטבעי של הגופנים, לעומת הגודל: השורה לא נמוכה ממנו גם כש־lineMin קטן יותר */
const NATURAL = 1.3
const PT_PER_MM = 72 / 25.4
/** הקווים של "שער פנימי": מעל השורה הראשונה ומתחת לאחרונה, כמו ב־CSS */
const RULE = { style: 'single', width: 0.75, color: '#6b4a22', space: 14 }

/** @param {{ meta: any, para: (n: any) => string, bookmarkId: () => number, measure: (text: string, font: string, size: number, bold?: boolean) => number }} tools */
export function titleWriter({ meta, para, bookmarkId, measure }) {
  const P = meta.layout.page,
    /** @type {any[]} */
    titles = []
  const styleOf = n => meta.styles.para[n.attrs.style || meta.settings.defaultStyle] || meta.styles.para.body
  const before = n => n.attrs.spaceBefore ?? styleOf(n)?.spaceBefore ?? 0,
    after = n => n.attrs.spaceAfter ?? styleOf(n)?.spaceAfter ?? 6

  /** הגובה של פסקה בנקודות, בהערכה @param {any} n @param {number} wide רוחב השורה בנקודות @param {number} [wider] */
  function heightOf(n, wide, wider = 1) {
    const st = styleOf(n) || {},
      usual = n.attrs.size || st.size || 12,
      parts = n.children.map(c => {
        const mark = name => c.marks.find(m => m.type.name === name)?.attrs
        return c.isText
          ? {
              ...{ text: c.text, size: mark('size')?.pt || usual, bold: !!mark('bold') },
              font: mark('font')?.family || n.attrs.font || st.font
            }
          : null
      }),
      size = Math.max(usual, ...parts.map(p => p?.size || 0)),
      line =
        n.attrs.lineExact ||
        (n.attrs.lineMin && Math.max(n.attrs.lineMin, size * NATURAL)) ||
        size * (n.attrs.lineHeight || st.lh || NATURAL),
      { top, bottom } = parseEdges(n.attrs.edges)
    return [
      ...[wrapLines(parts, wide / wider, measure).lines * line, before(n), after(n)],
      ...[top, bottom].map(e => (e ? (e.space || 0) + (e.width || 0) : 0))
    ].reduce((a, b) => a + b)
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
      high = (room.h - inset.top - inset.bottom) * PT_PER_MM,
      total = wider => lines.reduce((sum, p) => sum + heightOf(p, wide, wider), 0),
      free = high - total(1),
      risk = total(WIDER) - total(1),
      middle = place === 'center' && free > risk + SPARE,
      // כשהטקסט לא ממורכז לגובה, המקטע נמשך עד תחתית העמוד: שורה שלא חזינו נכנסת לשטח של המסגרת, ולא לעמוד חדש
      over = middle ? 0 : inset.bottom,
      kept = Math.max(0, free - Math.max(SPARE, risk - over * PT_PER_MM)),
      // טקסט פרוש לגובה: הרווח מתחלק בין הקבוצות (שורה ש"נשארת עם הבאה" היא בקבוצה שלה)
      ends = lines.map((p, i) => i < lines.length - 1 && !p.attrs.keepNext),
      count = ends.filter(Boolean).length,
      gap = place === 'spread' && count ? Math.floor(kept / count) : 0
    // הרווח נוסף אחרי הקבוצה: כשיש רווח גם אחרי שורה וגם לפני הבאה אחריה, Word מראה רק את הגדול מביניהם
    if (gap)
      lines = lines.map((p, i) =>
        ends[i] ? p.type.create({ ...p.attrs, spaceAfter: after(p) + gap }, p.content, p.marks) : p
      )
    titles.push({
      look: n.attrs.look,
      ...(n.attrs.art ? { art: n.attrs.art } : {}),
      ...(gap ? { gap } : {}),
      ...(ruled ? { ruled } : {}),
      sect: { cols: sect.cols, gap: sect.gap, rule: sect.rule, m: own }
    })
    const art = artBehind(
        { shapes, ...room, name: String(index), color, light },
        { x: -inset.side, y: -inset.top, fromH: 'margin', fromV: 'margin' }
      ),
      anchor = mark(TITLE_MARK + index, art),
      half = place === 'center' ? kept / 2 : 0,
      text = lines.map(p => para(p)).join('')
    return {
      xml:
        place === 'spread'
          ? text.replace('</w:pPr>', '</w:pPr>' + anchor)
          : spacer(half, anchor) + text + (half ? spacer(half, '') : ''),
      run: {
        // טקסט שבאמצע הגובה נשאר באמצע גם אחרי עריכה ב־Word. בשאר כל הרווחים כתובים, וכל תוכנה מציגה אותם באותו מקום
        ...{ title: true, vAlign: middle ? 'center' : '', cols: 1, gap: null, rule: false },
        m: {
          top: m.top + inset.top,
          bottom: m.bottom + inset.bottom - over,
          inner: m.inner + inset.side,
          outer: m.outer + inset.side
        }
      }
    }
  }
  return { title, titles }
}
