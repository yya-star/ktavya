// @ts-check
// מפריד מצויר כמבנה DOM: SVG לכל פרוסה (dividerart.js), וה־CSS מותח את הגמישות. הכול כתוב על האלמנטים עצמם, ולכן
// המפריד נראה אותו דבר בעורך, בעמודים, בהדפסה, בהעתקה ובקובץ HTML
import {
  CAPTION_LINE,
  DIVIDER_INK,
  captionPlace,
  emptyMedallion,
  fixedWidth,
  fullWidth,
  isShare,
  medallionRoom,
  mirrored,
  openMiddle,
  shareOf,
  sideStrip,
  unitOf,
  wholeStrip
} from '../shared/ornaments/dividerart.js'
import { num, pathBounds } from '../shared/ornaments/path.js'
import { shapeAttrs } from '../shared/ornaments/svg.js'

/** @typedef {import('../shared/ornaments/dividerart.js').Strip} Strip */
const SVG = 'http://www.w3.org/2000/svg '
const OVERLAP = 0.05 // מ״מ: חלק שנמתח נכנס מעט אל שכניו, כדי שלא ייראה תפר
const mm = v => num(v) + 'mm'

/** @param {Strip} strip @param {number} unit @param {{ color: string }} ink @returns {any[]} */
function sliceDOM({ shapes, slices, h }, unit, ink) {
  const alone = slices.length === 1
  return slices.map(({ from, to, flex }) => {
    const seen = shapes.filter(s => {
        const [x0, , x1] = pathBounds(s.path)
        return x1 + s.w / 2 > from && x0 - s.w / 2 < to
      }),
      wide = mm((to - from) * unit),
      size = flex
        ? `flex:1 1 0;width:0;height:${mm(h * unit)};margin:0 -${OVERLAP}mm`
        : `flex:0 1 ${wide};width:${wide};height:${alone ? 'auto' : mm(h * unit)}`
    return [
      SVG + 'svg',
      {
        viewBox: [from, 0, to - from, h].map(num).join(' '),
        ...(flex ? { preserveAspectRatio: 'none' } : {}),
        'aria-hidden': 'true',
        style: `display:block;min-width:0;max-width:100%;overflow:hidden;${size}`
      },
      ...shapeAttrs(seen, ink).map(attrs => [SVG + 'path', attrs])
    ]
  })
}
const CAPTION = `direction:rtl;text-align:center;font-weight:bold;line-height:${CAPTION_LINE};white-space:pre-wrap;overflow-wrap:anywhere;min-width:0`

/** @param {import('../shared/ornaments/format.js').Piece} rec @param {import('../shared/ornaments/dividerart.js').DividerLook} look
 * @returns {{ style: string, parts: any[] }} הסגנון של האלמנט החיצוני ומה שבתוכו */
export function dividerParts(rec, look) {
  const ink = { color: look.color || DIVIDER_INK },
    { caption } = look,
    place = captionPlace(rec, look),
    unit = unitOf(rec, look.scale),
    strip = place === 'in' && !caption ? emptyMedallion(rec) : wholeStrip(rec),
    loose = !!rec.stretch?.x,
    base = `color:${ink.color};direction:ltr;gap:0;align-items:center;justify-content:center;max-width:100%;`,
    text = more => ['span', { class: 'dvo-cap', style: CAPTION + ';' + more }, caption]

  if (place === 'in') {
    const need = caption ? medallionRoom(rec, caption) : null,
      own = mm(fullWidth(strip) * unit),
      width = need ? `max(${own},${num(need.ems)}em)` : own,
      // מדליון שנמתח שומר על הגובה: מידה אחת לשניהם, במ״מ או לפי האות
      tall = CAPTION_LINE / (rec.open?.[3] || rec.box[1]),
      parts = sliceDOM(strip, unit, ink)
    const k = v => (need ? `max(${mm(v * unit)},${num(v * tall)}em)` : mm(v * unit)),
      open = rec.open?.[2] || rec.box[0]
    if (loose)
      parts.forEach((part, i) => {
        const { from, to, flex } = strip.slices[i]
        part[1].style +=
          `;height:${k(strip.h)}` + (flex ? '' : `;flex-basis:${k(to - from)};width:${k(to - from)};flex-shrink:0`)
      })
    else parts.forEach(part => (part[1].style += ';flex:1 1 100%;width:100%'))
    return {
      style: base + `position:relative;width:${width}`,
      parts: [
        ...parts,
        ...(caption
          ? [
              text(
                `position:absolute;top:${num(openMiddle(rec) * 100)}%;left:50%;transform:translate(-50%,-50%);` +
                  (loose ? `width:calc(100% - ${k(rec.box[0] - open)})` : `width:${num((open / rec.box[0]) * 100)}%`)
              )
            ]
          : [])
      ]
    }
  }

  // הרוחב של הציור: חלק מהשורה, אבל לא פחות ממה שהחלקים הקבועים צריכים
  const least = strip2 => mm((look.width ? fixedWidth(strip2) * 1.04 : fullWidth(strip2)) * unit),
    share = num(shareOf(rec, look) * 100) + '%',
    side = caption && place === 'mid' ? sideStrip(rec) : null
  if (side) {
    // הציור משני צדי הכיתוב, והקווים שלו מתקצרים כשהכיתוב מתארך
    return {
      style: base + (loose ? `width:fit-content;min-width:${share}` : 'width:fit-content'),
      parts: [
        ...sliceDOM(side, unit, ink),
        text('flex:0 4 auto;padding:0 .6em'),
        ...sliceDOM(mirrored(side), unit, ink)
      ]
    }
  }
  const width = loose
      ? `width:${share};min-width:min(100%,${least(strip)})`
      : `width:${isShare(rec) ? share : mm(fullWidth(strip) * unit)}`,
    art = sliceDOM(strip, unit, ink)
  if (isShare(rec)) art[0][1].style += ';flex:1 1 100%;width:100%'
  if (!caption) return { style: base + width, parts: art }
  return {
    style: base + 'flex-direction:column;width:100%',
    parts: [
      ['span', { class: 'dvo-art', style: `display:flex;max-width:100%;${width}` }, ...art],
      text('margin-top:.35em')
    ]
  }
}
