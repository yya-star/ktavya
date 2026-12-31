// @ts-check
// מפרידים ב־Word. קו בלי כיתוב הוא גבול של פסקה; ציור ומפריד עם קווים בצדדים הם ציורים וקטוריים בתוך השורה; והכיתוב
// הוא טקסט רגיל שאפשר לערוך. כל מפריד הוא פסקה אחת עם סימנייה נסתרת, והסוג והאפשרויות שלו נשמרים בהגדרות של רושם
// (ktMeta.dividers) – לקריאה חזרה ב־io/docx/dividers.js
import { LINED, NEW_LOOKS, WRAP, lookOf } from '../../doc/dividers.js'
import {
  CAPTION_LINE,
  DIVIDER_INK,
  captionPlace,
  emptyMedallion,
  cleanDivider,
  dividerArt,
  fixedWidth,
  fullWidth,
  isShare,
  layStrip,
  medallionRoom,
  mirrored,
  openMiddle,
  shareOf,
  sideStrip,
  unitOf,
  wholeStrip
} from '../../ornaments/dividerart.js'
import { movePath } from '../../ornaments/path.js'
import { twips } from '../ooxml.js'
import { ART_NAME, artBehind, artInline } from './docxshapes.js'

export const DIVIDER_MARK = '_ktdv' // ואחריו מספר המפריד
/** השם של ציור של מפריד: גם פסקה שהועתקה ב־Word, בלי הסימנייה, חוזרת להיות מפריד */
export const DIVIDER_ART = ART_NAME + ' מפריד '

const MM_PER_PT = 25.4 / 72
const MM_PER_PX = 25.4 / 96
const AFTER = 6 // נקודות: הרווח שאחרי פסקה רגילה, שמתמזג במסך עם הרווח של המפריד
const BREAK = '<w:r><w:br/></w:r>'
const HR_INK = '#555555'
/** הצדדים של הצורות הוותיקות, כמו ב־CSS (styles/03-editor.css): עובי וסוג הקו בפיקסלים, השקיפות, והרוחב המרבי כחלק
 * מהמפריד @type {Record<string, { px?: number, kind?: 'double' | 'dots', opacity?: number, most?: number }>} */
const SIDES = {
  leaves: { px: 1.5, most: 0.22 },
  pearls: { px: 4, kind: 'dots', opacity: 0.6 },
  bars: { px: 3, kind: 'double' },
  ornament: { most: 0.18 },
  stars: { most: 0.18 }
}
/** גודל העיטור שבאמצע, כשאין כיתוב @type {Record<string, number>} */
const GLYPH = { diamond: 0.8, leaves: 1.15, pearls: 0.7, ornament: 1.3 }

/** הצבע כמו שהוא נראה על נייר לבן כשהוא שקוף */
const washed = (color, opacity) =>
  '#' +
  [1, 3, 5]
    .map(i => Math.round(255 - (255 - parseInt(color.slice(i, i + 2), 16)) * opacity))
    .map(v => v.toString(16).padStart(2, '0'))
    .join('')

/** קו בצד הכיתוב, במ״מ: מלבנים או נקודות @returns {import('../../ornaments/compose.js').Shape} */
function sideShape({ px = 1, kind = undefined }, wide) {
  const h = px * MM_PER_PX,
    /** @type {import('../../ornaments/path.js').Seg[]} */
    path = [],
    bar = (y, t) => path.push(['M', 0, y], ['L', wide, y], ['L', wide, y + t], ['L', 0, y + t], ['Z'])
  if (kind === 'double') [0, (h * 2) / 3].forEach(y => bar(y, h / 3))
  else if (kind === 'dots') {
    const r = h / 2,
      k = r * 0.5523,
      count = Math.max(1, Math.round((wide / h + 1) / 2)),
      step = count > 1 ? (wide - h) / (count - 1) : 0
    for (let i = 0; i < count; i++) {
      const x = i * step + r
      path.push(
        ['M', x - r, r],
        ['C', x - r, r - k, x - k, 0, x, 0],
        ['C', x + k, 0, x + r, r - k, x + r, r],
        ['C', x + r, r + k, x + k, h, x, h],
        ['C', x - k, h, x - r, r + k, x - r, r],
        ['Z']
      )
    }
  } else bar(0, h)
  return { path, fill: true, w: 0, tone: 'main', round: false }
}

/** @param {{ font: string, size: number, textRun: (text: string, marks: any[], look: any) => string,
 *   measure: (text: string, font: string, size: number) => number, bookmarkId?: () => number,
 *   drawingId?: () => number }} tools font, size – של הגוף; בלי bookmarkId המפריד לא מסומן לקריאה חזרה (מסמך Word) */
export function dividerWriter({ font, size, textRun, measure, bookmarkId, drawingId }) {
  /** @type {any[]} */
  const dividers = []
  const em = size * MM_PER_PT,
    widthOf = (text, scale = 1) => measure(text, font, size * scale) * MM_PER_PT * 1.05,
    write = (text, { scale = 1, bold = false, color }) =>
      textRun(text, [], { font, size: size * scale, bold, color: color.slice(1).toUpperCase() })
  /** margin – הרווח למעלה ולמטה, כחלק מגודל האות @param {{ margin?: number, before?: number, after?: number, indent?: number,
   * ends?: number, border?: string, line?: string }} look */
  const paragraph = (
    {
      margin = 0.9,
      before = Math.max(0, margin * size - AFTER) * MM_PER_PT,
      after = 0,
      indent = 0,
      ends = indent,
      border = '',
      line = 'w:line="240" w:lineRule="auto"'
    },
    runs
  ) =>
    `<w:p><w:pPr><w:keepLines/>${border}<w:bidi/><w:spacing w:before="${twips(before)}" w:after="${Math.round(margin * size * 20) + twips(after)}" ${line}/>` +
    (indent || ends ? `<w:ind w:start="${twips(indent)}" w:end="${twips(ends)}"/>` : '') +
    `<w:jc w:val="center"/><w:textAlignment w:val="center"/></w:pPr>${runs}</w:p>`

  /** כל מפריד מתחיל בציורים עם מספרים משלו */
  function artist(index, color, light = undefined) {
    let k = 0
    const about = () => ({
      id: drawingId ? drawingId() : 30000 + index * 40 + 20 * k++,
      name: DIVIDER_ART.slice(ART_NAME.length + 1) + index,
      color,
      light
    })
    return {
      inline: (shapes, w, h) => artInline({ shapes, w, h, ...about() }),
      behind: (shapes, w, h, at) => artBehind({ shapes, w, h, ...about() }, at)
    }
  }
  /** ציור עם רווח בצד הכיתוב: הרווח הוא חלק מהציור, ולכן לא נכנס לטקסט */
  const spaced = (shapes, gap) => shapes.map(s => ({ ...s, path: shifted(s.path, gap, 0) }))

  /** הכיתוב בשורות כתובות: כך ידוע כמה מקום הוא תופס, והטקסט שאחריו לא עולה על המדליון */
  const rowsOf = (caption, room) =>
    caption.split(/\s+/).reduce((rows, word) => {
      const longer = rows.length ? rows[rows.length - 1] + ' ' + word : word
      return rows.length && widthOf(longer) <= room ? [...rows.slice(0, -1), longer] : [...rows, word]
    }, /** @type {string[]} */ ([]))

  /** מפריד מהספרייה @param {any} rec @param {import('../../ornaments/dividerart.js').DividerLook} look */
  function drawn(rec, look, room, index) {
    const { caption } = look,
      color = look.color || DIVIDER_INK,
      art = artist(index, color),
      place = captionPlace(rec, look),
      strip = place === 'in' && !caption ? emptyMedallion(rec) : wholeStrip(rec),
      loose = !!rec.stretch?.x,
      natural = unitOf(rec, look.scale),
      text = write(caption, { bold: true, color })

    if (place === 'in') {
      const need = caption ? medallionRoom(rec, caption) : null,
        tall = (CAPTION_LINE * em) / (rec.open?.[3] || rec.box[1]),
        wide = Math.min(room, Math.max(fullWidth(strip) * natural, need ? need.ems * em : 0)),
        unit = loose ? Math.max(natural, need ? tall : 0) : wide / rec.box[0],
        h = strip.h * unit,
        shapes = layStrip(strip, wide, unit)
      if (!need) return paragraph({}, art.inline(shapes, wide, h))
      // הטקסט יורד אל אמצע המדליון בשורות ריקות שגובהן מדויק, ולא ברווח שלפני הפסקה: ממנו כל תוכנה מודדת אחרת
      const open = loose
          ? wide - (rec.box[0] - (rec.open?.[2] || rec.box[0])) * unit
          : (rec.open?.[2] || rec.box[0]) * unit,
        spare = rowsOf(caption, open * 0.85), // מרווח לגופן חלופי רחב יותר, אם יש לו מקום לגובה
        rows = spare.length <= need.lines ? spare : rowsOf(caption, open),
        lines = rows.length,
        middle = h * openMiddle(rec),
        usual = CAPTION_LINE * em,
        above = Math.max(0, Math.floor(middle / usual - lines / 2 + 0.05)),
        exact = middle / (above + lines / 2),
        fits = lines === 1 || exact < usual * 1.2,
        blank = fits ? above : above + 1,
        line = fits ? exact : usual,
        y = Math.max(0, (blank + lines / 2) * line - middle)
      return paragraph(
        {
          before: 0,
          after: Math.max(0, h + y - (blank + lines) * line),
          indent: Math.max(0, (room - open * 1.3) / 2), // השורות כבר נחתכו: גופן רחב לא יחתוך אותן שוב
          line: `w:line="${twips(line)}" w:lineRule="exact"`
        },
        art.behind(shapes, wide, h, { x: (room - wide) / 2, y, fromH: 'column', fromV: 'paragraph' }) +
          BREAK.repeat(blank) +
          rows.map(row => write(row, { bold: true, color })).join(BREAK)
      )
    }

    const share = shareOf(rec, look) * room,
      side = caption && place === 'mid' ? sideStrip(rec) : null
    if (side) {
      const gap = 0.6 * em,
        words = widthOf(caption),
        fixed = fixedWidth(side) * 2 * natural,
        left = room - words - 2 * gap
      // כיתוב שלא משאיר מקום לציור משני הצדדים עומד מתחתיו
      if (left > fixed * 0.5) {
        const unit = natural * Math.min(1, left / fixed),
          each = loose
            ? Math.max(fixedWidth(side) * unit, (Math.max(share, words + 2 * gap) - words - 2 * gap) / 2)
            : fullWidth(side) * unit,
          h = side.h * unit,
          one = layStrip(side, each, unit),
          other = layStrip(mirrored(side), each, unit)
        // הפסקה מימין לשמאל: הציור הראשון הוא הימני
        return paragraph({}, art.inline(spaced(other, gap), each + gap, h) + text + art.inline(one, each + gap, h))
      }
    }
    const least = (look.width ? fixedWidth(strip) * 1.04 : fullWidth(strip)) * natural,
      wide = Math.min(room, isShare(rec) ? share : loose ? Math.max(least, share) : fullWidth(strip) * natural),
      unit = isShare(rec) || !loose ? wide / rec.box[0] : natural * Math.min(1, wide / (fixedWidth(strip) * natural)),
      runs = art.inline(layStrip(strip, wide, unit), wide, strip.h * unit)
    return paragraph({}, caption ? runs + BREAK + text : runs)
  }

  /** הצורות הוותיקות @param {import('../../ornaments/dividerart.js').DividerLook} look */
  function classic(look, room, index) {
    const { kind, caption } = look,
      known = lookOf(kind)[0]
    if (!caption && (kind === 'line' || kind === 'double')) {
      const color = (look.color || HR_INK).slice(1).toUpperCase(),
        indent = (room * (1 - (look.width ? look.width / 100 : kind === 'line' ? 0.4 : 0.5))) / 2
      return paragraph(
        {
          margin: 1,
          indent,
          line: 'w:line="20" w:lineRule="exact"',
          border: `<w:pBdr><w:bottom w:val="${kind === 'line' ? 'single' : 'double'}" w:sz="${kind === 'line' ? 6 : 4}" w:space="0" w:color="${color}"/></w:pBdr>`
        },
        ''
      )
    }
    const hr = !caption && !NEW_LOOKS.has(known),
      color = look.color || (hr ? HR_INK : DIVIDER_INK),
      [a, b] = caption ? WRAP[known] || ['', ''] : ['', ''],
      words = caption ? a + caption + b : lookOf(kind)[2],
      scale = caption ? 0.95 : GLYPH[known] || 1,
      text = write(words, { scale, bold: !!caption, color })
    if (hr) return paragraph({}, text)
    if (known === 'label') return label(text, widthOf(words, scale), look, room, artist(index, color))
    const { opacity = 0.75, most = 1, ...rule } = SIDES[known] || {},
      gap = 0.6 * em,
      total = (look.width && LINED.has(kind) ? look.width / 100 : 0.78) * room,
      each = Math.min(total * most, (total - widthOf(words, scale)) / 2 - gap)
    if (each < em) return paragraph({}, text) // כיתוב שממלא את השורה: בלי קווים
    const art = artist(index, washed(color, opacity)),
      shape = sideShape(rule, each),
      h = Math.max(1, (rule.px || 1) * MM_PER_PX * 1.02), // ציור נמוך מאוד קשה לבחור ב־Word
      down = [{ ...shape, path: shifted(shape.path, 0, (h - (rule.px || 1) * MM_PER_PX) / 2) }]
    return paragraph({}, art.inline(spaced(down, gap), each + gap, h) + text + art.inline(down, each + gap, h))
  }

  /** תווית: הקווים והמסגרת הכפולה הם ציור אחד מאחורי הכיתוב, שורה בגובה המסגרת */
  function label(text, words, look, room, art) {
    const h = 1.95 * em,
      wide = (look.width ? look.width / 100 : 0.78) * room,
      box = Math.min(room, words + 2 * em),
      each = (Math.max(wide, box) - box) / 2 - 0.6 * em,
      from = (Math.max(wide, box) - box) / 2,
      pen = MM_PER_PX,
      frame = by => ({
        path: rectangle(from + by, by, box - 2 * by, h - 2 * by),
        ...{ fill: false, w: pen, tone: /** @type {const} */ ('main'), round: true }
      }),
      line = sideShape({}, each),
      across = x => ({ ...line, path: shifted(line.path, x, h / 2) })
    return paragraph(
      { before: 0, line: `w:line="${twips(h)}" w:lineRule="exact"` },
      art.behind(
        [frame(pen / 2), frame(pen / 2 + 3 * pen), ...(each > em ? [across(0), across(from + box + 0.6 * em)] : [])],
        ...[Math.max(wide, box), h],
        { x: (room - Math.max(wide, box)) / 2, y: 0, fromH: 'column', fromV: 'paragraph' }
      ) + text
    )
  }

  /** @param {{ attrs: Record<string, any> }} node @param {number} room רוחב הטור במ״מ */
  function divider(node, room) {
    const look = cleanDivider(node.attrs),
      { kind, caption, color, width, scale, under } = look,
      index = dividers.length + 1,
      rec = dividerArt(kind),
      xml = rec ? drawn(rec, look, room, index) : classic(look, room, index)
    if (!bookmarkId) return xml
    dividers.push({
      ...{ kind, caption },
      ...(color ? { color } : {}),
      ...(width ? { width } : {}),
      ...(scale !== 1 ? { scale } : {}),
      ...(under ? { under } : {})
    })
    const id = bookmarkId()
    return xml.replace(
      '</w:pPr>',
      `</w:pPr><w:bookmarkStart w:id="${id}" w:name="${DIVIDER_MARK}${index}"/><w:bookmarkEnd w:id="${id}"/>`
    )
  }
  return { divider, dividers }
}
/** @param {import('../../ornaments/path.js').Seg[]} path */
const shifted = (path, dx, dy) => movePath(path, [1, 0, 0, 1, dx, dy])
/** @returns {import('../../ornaments/path.js').Seg[]} */
const rectangle = (x, y, w, h) => [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']]

/** רוחב הטור שהבלוק עומד בו, במ״מ @param {any} run הרצף שנכתב (docx.js) @param {any} P layout.page */
export function columnRoom(run, P) {
  const m = { ...P, ...Object.fromEntries(Object.entries(run.m || {}).filter(([, v]) => v != null)) },
    cols = Math.max(1, run.cols || 1)
  return Math.max(10, ((run.size || P).w - m.inner - m.outer - (P.gutter || 0) - (run.gap || 4) * (cols - 1)) / cols)
}
