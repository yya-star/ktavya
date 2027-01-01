// @ts-check
// צורות של עיטור (ornaments/compose.js) כציור של Word: DrawingML וקטורי, שאפשר לשנות בו צבע וגודל גם ב־Word.
// כל המידות במ״מ. לכל צבע ועובי קו – צורה אחת (custGeom) בגודל הציור כולו, וכולן בקבוצה אחת. id – מזהה רק במסמך Word
// פתוח (word/wordmode/ids.js); בקובץ חדש numberDrawings נותן מספר לכל ציור
import { inks } from '../../shared/ornaments/svg.js'
import { EMU_PER_MM } from '../ooxml.js'
import { X } from './xmlesc.js'

/** @typedef {{ shapes: import('../../shared/ornaments/compose.js').Shape[], w: number, h: number, id?: number, name: string,
 *   color?: string | null, light?: string | null }} Art */
/** מיקום ביחס לקצה הדף, לשוליים של הטקסט, או לטור ולפסקה שבהם העוגן
 * @typedef {{ x: number, y: number, fromH?: 'page' | 'margin' | 'column', fromV?: 'page' | 'margin' | 'paragraph' }} At */

/** תחילת השם של כל ציור שרושם מצייר בעצמו: בקריאה חזרה הוא לא נכנס לטקסט (io/docx/titles.js) */
export const ART_NAME = 'עיטור רושם'

const NS =
  'xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:wpg="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup" ' +
  'xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" ' +
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"'
// עיטור: קוראי מסך מדלגים עליו
const DECORATIVE =
  '<a:extLst><a:ext uri="{C183D7F6-B498-43B3-948B-1728B52AA6E4}"><adec:decorative xmlns:adec="http://schemas.microsoft.com/office/drawing/2017/decorative" val="1"/></a:ext></a:extLst>'
const emu = mm => Math.round(mm * EMU_PER_MM)
const UNIT = 100 // נקודות הנתיב: מאיות מ״מ
const THIN = 0.09 // קו דק יותר נעלם בהדפסה

const pt = (x, y) => `<a:pt x="${Math.round(x * UNIT)}" y="${Math.round(y * UNIT)}"/>`
/** @param {import('../../shared/ornaments/path.js').Seg[]} segs */
const pathXml = segs =>
  segs
    .map(([cmd, a, b, c, d, e, f]) =>
      cmd === 'M'
        ? `<a:moveTo>${pt(a, b)}</a:moveTo>`
        : cmd === 'L'
          ? `<a:lnTo>${pt(a, b)}</a:lnTo>`
          : cmd === 'C'
            ? `<a:cubicBezTo>${pt(a, b)}${pt(c, d)}${pt(e, f)}</a:cubicBezTo>`
            : '<a:close/>'
    )
    .join('')

/** @param {Art} art */
function groupXml({ shapes, w, h, id = 0, color, light }) {
  const ink = inks({ color, light }),
    /** @type {Map<string, import('../../shared/ornaments/compose.js').Shape & { paths: import('../../shared/ornaments/path.js').Seg[][] }>} */
    layers = new Map()
  for (const s of shapes) {
    const key = [s.fill, s.fill || Math.max(THIN, s.w).toFixed(3), s.tone, s.round, s.own].join('|'),
      got = layers.get(key)
    // כל צורה היא נתיב לעצמו: בנתיב אחד, מקום ששתי צורות חופפות בו היה נהפך לחור
    if (got) got.paths.push(s.path)
    else layers.set(key, { ...s, paths: [s.path] })
  }
  const size = `<a:off x="0" y="0"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/>`,
    solid = tone => `<a:solidFill><a:srgbClr val="${ink[tone].slice(1).toUpperCase()}"/></a:solidFill>`
  const one = (s, i) =>
    `<wps:wsp><wps:cNvPr id="${id + i + 1}" name="${ART_NAME} ${id + i + 1}"/><wps:cNvSpPr/><wps:spPr><a:xfrm>${size}</a:xfrm>` +
    `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst>` +
    s.paths
      .map(
        path =>
          `<a:path w="${Math.round(w * UNIT)}" h="${Math.round(h * UNIT)}"${s.fill ? '' : ' fill="none"'}>${pathXml(path)}</a:path>`
      )
      .join('') +
    '</a:pathLst></a:custGeom>' +
    (s.fill
      ? solid(s.tone) + '<a:ln><a:noFill/></a:ln>'
      : `<a:noFill/><a:ln w="${emu(Math.max(THIN, s.w))}" cap="${s.round ? 'rnd' : 'flat'}">${solid(s.tone)}${s.round ? '<a:round/>' : '<a:miter lim="800000"/>'}</a:ln>`) +
    '</wps:spPr><wps:bodyPr/></wps:wsp>'
  return (
    '<a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup"><wpg:wgp><wpg:cNvGrpSpPr/>' +
    `<wpg:grpSpPr><a:xfrm>${size}<a:chOff x="0" y="0"/><a:chExt cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm></wpg:grpSpPr>` +
    `${[...layers.values()].map(one).join('')}</wpg:wgp></a:graphicData></a:graphic>`
  )
}
const run = drawing =>
  `<w:r><w:rPr><w:noProof/></w:rPr><mc:AlternateContent ${NS}><mc:Choice Requires="wpg"><w:drawing>${drawing}</w:drawing></mc:Choice><mc:Fallback/></mc:AlternateContent></w:r>`
const about = ({ id = 0, name }) => `<wp:docPr id="${id}" name="${X(`${ART_NAME} ${name}`)}">${DECORATIVE}</wp:docPr>`

/** ציור מאחורי הטקסט, במקום קבוע בעמוד: ריצה לתוך פסקה בגוף או בכותרת
 * @param {Art} art @param {At} at */
export function artBehind(art, { x, y, fromH = 'page', fromV = 'page' }) {
  if (!art.shapes.length) return ''
  return run(
    `<wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${art.id || 1}" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1">` +
      `<wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="${fromH}"><wp:posOffset>${emu(x)}</wp:posOffset></wp:positionH>` +
      `<wp:positionV relativeFrom="${fromV}"><wp:posOffset>${emu(y)}</wp:posOffset></wp:positionV>` +
      `<wp:extent cx="${emu(art.w)}" cy="${emu(art.h)}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/>${about(art)}<wp:cNvGraphicFramePr/>${groupXml(art)}</wp:anchor>`
  )
}
/** מקום ריק לרוחב הטור, שהטקסט עומד מתחתיו. רווח שלפני פסקה נעלם כשהיא עולה לראש עמוד, והמקום הזה נשאר
 * @param {{ w: number, h: number, name: string }} box @param {number} y מראש הפסקה */
export const artSpace = ({ w, h, name }, y) =>
  run(
    `<wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="1" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1">` +
      `<wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="column"><wp:posOffset>0</wp:posOffset></wp:positionH>` +
      `<wp:positionV relativeFrom="paragraph"><wp:posOffset>${emu(y)}</wp:posOffset></wp:positionV>` +
      `<wp:extent cx="${emu(w)}" cy="${emu(h)}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapTopAndBottom/>${about({ name })}<wp:cNvGraphicFramePr/>` +
      groupXml({
        ...{ name, w, h },
        shapes: [
          {
            path: [
              ['M', 0, 0],
              ['L', w, h]
            ],
            fill: true,
            w: 0,
            tone: 'main',
            round: false
          }
        ]
      }) +
      '</wp:anchor>'
  )
/** ציור בתוך השורה (מפריד, אות פתיחה) @param {Art} art */
export const artInline = art =>
  art.shapes.length
    ? run(
        `<wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${emu(art.w)}" cy="${emu(art.h)}"/><wp:effectExtent l="0" t="0" r="0" b="0"/>${about(art)}<wp:cNvGraphicFramePr/>${groupXml(art)}</wp:inline>`
      )
    : ''

/** מספר משלו לכל ציור ולכל צורה בכל חלקי הקובץ: מספר כפול מבלבל את Word. מספר שכבר יחיד נשאר, והקשרים הם לפי השם
 * @param {Record<string, string>} files */
export function numberDrawings(files) {
  const used = new Set(['0'])
  let last = 0
  /** @param {string} id */
  const own = id => {
    while (used.has(id)) id = String(++last)
    used.add(id)
    return id
  }
  for (const [name, xml] of Object.entries(files))
    if (name.startsWith('word/') && name.endsWith('.xml'))
      files[name] = xml.replace(/(<(?:wp:docPr|wps:cNvPr) id=")(\d+)"/g, (_, before, id) => before + own(id) + '"')
}
