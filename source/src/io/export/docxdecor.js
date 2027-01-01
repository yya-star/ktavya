// @ts-check
// רקע העמוד ב־Word: גבולות ומספרי שורות במאפייני המקטע, צבע העמוד, וסימן מים בתוך הכותרות העליונות.
// משותף לייצוא הרגיל ולשמירה של מסמך Word (word/wordmode/decorPatch.js)
import { decorOf, isOrnament, markWidth, picMarkSize, textMarkSize } from '../../doc/pagedecor.js'
import { X } from './xmlesc.js'
import { twips } from '../ooxml.js'
import { elementAt } from '../docx/xmltext.js'
import { toWordColor } from '../../doc/colors.js'

// ---------- גבולות ומספרי שורות (w:sectPr) ----------
// "דק־עבה" ב־Word הוא דק מבפנים ועבה מבחוץ בצד העליון ובשמאלי, ולהפך בתחתון ובימני. לכן לכל סגנון שני שמות
const LINE = {
  single: ['single', 'single'],
  double: ['double', 'double'],
  thickthin: ['thinThickSmallGap', 'thickThinSmallGap'],
  thinthick: ['thickThinSmallGap', 'thinThickSmallGap'],
  dotted: ['dotted', 'dotted'],
  dashed: ['dashed', 'dashed'],
  wave: ['wave', 'wave']
}
/** @type {[string, 't' | 'l' | 'b' | 'r', number][]} */
const SIDES = [
  ['top', 't', 0],
  ['left', 'l', 0],
  ['bottom', 'b', 1],
  ['right', 'r', 1]
]
/** @param {import('../../doc/pagedecor.js').Border | null} b @param {boolean} first המקטע הראשון במסמך: "עמוד ראשון" ב־Word
 * הוא הראשון של כל מקטע */
export function bordersXml(b, first = true) {
  if (!b || (b.on === 'first' && !first)) return ''
  const ornate = isOrnament(b.style),
    // מסגרת מעוטרת במסמך Word שנשמר במקומו (word/wordmode): קו כפול. בייצוא היא ציור (docxborderart.js)
    names = LINE[ornate ? 'double' : b.style],
    size = ornate ? 6 : Math.max(2, Math.round(b.width * 8)),
    display = b.on === 'first' ? 'firstPage' : b.on === 'notFirst' && first ? 'notFirstPage' : 'allPages'
  const sides = SIDES.filter(([, s]) => b.sides.includes(s))
    .map(
      ([tag, s, end]) =>
        `<w:${tag} w:val="${names[end]}" w:sz="${size}" w:space="${Math.round(b.dist[s])}" w:color="${toWordColor(b.color)}"` +
        `${b.shadow ? ' w:shadow="1"' : ''}/>`
    )
    .join('')
  return `<w:pgBorders${b.from === 'page' ? ' w:offsetFrom="page"' : ''} w:display="${display}">${sides}</w:pgBorders>`
}
/** @param {import('../../doc/pagedecor.js').Lines | null} l @param {boolean} first המקטע הראשון במסמך
 * @param {boolean} joins מקטע שממשיך את קודמו (טורים של סגנון), ולכן לא מתחיל מספור */
export function lineNumbersXml(l, first = true, joins = false) {
  if (!l) return ''
  const restart =
      l.mode === 'page' ? 'newPage' : l.mode === 'section' && !(joins && !first) ? 'newSection' : 'continuous',
    // ב־Word נשמר המספר שלפני הראשון
    start = l.start > 1 && (first || restart !== 'continuous') ? ` w:start="${l.start - 1}"` : ''
  return `<w:lnNumType w:countBy="${l.by}"${start}${l.dist ? ` w:distance="${twips(l.dist)}"` : ''} w:restart="${restart}"/>`
}

/** רקע המסמך, לפני w:body @param {any} meta */
export function backgroundXml(meta) {
  const { color: page } = decorOf(meta)
  return page ? `<w:background w:color="${toWordColor(page.c)}"/>` : ''
}
/** ב־settings.xml. display – לפני mirrorMargins; around – אחריו */
export function decorSettings(meta) {
  const { color: page, border } = decorOf(meta),
    apart = border?.from === 'text' && !border.hf
  return {
    display: page ? '<w:displayBackgroundShape/>' : '',
    around: apart ? '<w:bordersDoNotSurroundHeader/><w:bordersDoNotSurroundFooter/>' : ''
  }
}

// ---------- סימן מים ----------
const VML_NS =
  'xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w10="urn:schemas-microsoft-com:office:word"'
// הצורות הקבועות של Word: WordArt (136) ותמונה (75)
const TEXT_TYPE =
  '<v:shapetype id="_x0000_t136" coordsize="21600,21600" o:spt="136" adj="10800" path="m@7,l@8,m@5,21600l@6,21600e"><v:formulas><v:f eqn="sum #0 0 10800"/><v:f eqn="prod #0 2 1"/><v:f eqn="sum 21600 0 @1"/><v:f eqn="sum 0 0 @2"/><v:f eqn="sum 21600 0 @3"/><v:f eqn="if @0 @3 0"/><v:f eqn="if @0 21600 @1"/><v:f eqn="if @0 0 @2"/><v:f eqn="if @0 @4 21600"/><v:f eqn="mid @5 @6"/><v:f eqn="mid @8 @5"/><v:f eqn="mid @7 @8"/><v:f eqn="mid @6 @7"/><v:f eqn="sum @6 0 @5"/></v:formulas><v:path textpathok="t" o:connecttype="custom" o:connectlocs="@9,0;@10,10800;@11,21600;@12,10800" o:connectangles="270,180,90,0"/><v:textpath on="t" fitshape="t"/><v:handles><v:h position="#0,bottomRight" xrange="6629,14971"/></v:handles><o:lock v:ext="edit" text="t" shapetype="t"/></v:shapetype>'
const PIC_TYPE =
  '<v:shapetype id="_x0000_t75" coordsize="21600,21600" o:spt="75" o:preferrelative="t" path="m@4@5l@4@11@9@11@9@5xe" filled="f" stroked="f"><v:stroke joinstyle="miter"/><v:formulas><v:f eqn="if lineDrawn pixelLineWidth 0"/><v:f eqn="sum @0 1 0"/><v:f eqn="sum 0 0 @1"/><v:f eqn="prod @2 1 2"/><v:f eqn="prod @3 21600 pixelWidth"/><v:f eqn="prod @3 21600 pixelHeight"/><v:f eqn="sum @0 0 1"/><v:f eqn="prod @6 1 2"/><v:f eqn="prod @7 21600 pixelWidth"/><v:f eqn="sum @8 21600 0"/><v:f eqn="prod @7 21600 pixelHeight"/><v:f eqn="sum @10 21600 0"/></v:formulas><v:path o:extrusionok="f" gradientshapeok="t" o:connecttype="rect"/><o:lock v:ext="edit" aspectratio="t"/></v:shapetype>'
const pt = v => Math.round(v * 100) / 100 + 'pt'

/** ריצה עם סימן המים, לתוך פסקה בכותרת העליונה. index – מספר שונה בכל כותרת; rid – הקשר של התמונה
 * @param {any} meta @param {number} index @param {string} rid */
export function watermarkRun(meta, index, rid) {
  const { mark } = decorOf(meta),
    P = meta.layout.page,
    points = mm => (mm * 72) / 25.4,
    cw = points(P.w - P.inner - P.outer - (P.gutter || 0)),
    ch = points(P.h - P.top - P.bottom),
    id = 357476640 + index
  if (!mark) return ''
  const place = (w, h, more = '') =>
    `position:absolute;margin-left:0;margin-top:0;width:${pt(w)};height:${pt(h)};${more}z-index:-${251658240 - index * 1024};` +
    'mso-position-horizontal:center;mso-position-horizontal-relative:margin;mso-position-vertical:center;mso-position-vertical-relative:margin'
  let shape
  if (mark.kind === 'pic') {
    const { w, h } = picMarkSize(mark, cw, ch, 0.75)
    shape =
      `${PIC_TYPE}<v:shape id="WordPictureWatermark${id}" o:spid="_x0000_s${2049 + index}" type="#_x0000_t75" style="${place(w, h)}" o:allowincell="f">` +
      `<v:imagedata r:id="${rid}" o:title=""${mark.wash ? ' gain="19661f" blacklevel="22938f"' : ''}/><w10:wrap anchorx="margin" anchory="margin"/></v:shape>`
  } else {
    const { w, h } = textMarkSize(mark, markWidth, cw, ch, 1)
    shape =
      `${TEXT_TYPE}<v:shape id="PowerPlusWaterMarkObject${id}" o:spid="_x0000_s${2049 + index}" type="#_x0000_t136" style="${place(w, h, mark.slant ? 'rotation:315;' : '')}" o:allowincell="f" fillcolor="${mark.color}" stroked="f">` +
      `${mark.soft ? '<v:fill opacity=".5"/>' : ''}<v:textpath style="font-family:&quot;${X(mark.font)}&quot;;font-size:${mark.size || 1}pt" string="${X(mark.text)}"/><w10:wrap anchorx="margin" anchory="margin"/></v:shape>`
  }
  return `<w:r><w:rPr><w:noProof/></w:rPr><w:pict>${shape}</w:pict></w:r>`
}

/** מכניס ריצה לפסקה הראשונה של כותרת @param {string} xml חלק header שלם @param {string} run */
export function intoHeader(xml, run) {
  const root = /<w:hdr\b[^>]*>/.exec(xml)
  if (!root) return xml
  const missing = VML_NS.split(' ')
    .filter(ns => !root[0].includes(ns.split('=')[0] + '='))
    .join(' ')
  const open = missing ? root[0].replace(/\/?>$/, end => ' ' + missing + end) : root[0],
    rest = xml.slice(root.index + root[0].length),
    p = /<w:p(?=[\s/>])[^>]*>/.exec(rest)
  if (!p) return xml.slice(0, root.index) + open + '<w:p>' + run + '</w:p>' + rest
  const start = p.index + p[0].length,
    tag = p[0].endsWith('/>') ? p[0].slice(0, -2) + '>' : p[0]
  let after = rest.slice(start)
  if (p[0].endsWith('/>')) after = run + '</w:p>' + after
  else {
    const at = /^\s*<w:pPr[\s/>]/.test(after) ? elementAt(after, 'w:pPr') : null,
      props = after.slice(0, at?.end || 0)
    after = props + run + after.slice(props.length)
  }
  return xml.slice(0, root.index) + open + rest.slice(0, p.index) + tag + after
}

/** תמונת סימן המים כחלק של הקובץ, או null @param {any} meta */
export function watermarkPicture(meta) {
  const { mark } = decorOf(meta)
  if (mark?.kind !== 'pic') return null
  const [, type, data] = /^data:image\/(\w+);base64,(.*)$/.exec(mark.src) || [],
    ext = /jpe?g/.test(type) ? 'jpg' : type,
    bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0))
  return { name: 'watermark.' + ext, ext, bytes }
}
export const relsXml = inner =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${inner}</Relationships>`
export const imageRel = (rid, name) =>
  `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${name}"/>`

/** מוסיף ריצה לכל כותרת עליונה של סדרה, ויוצר כותרת ריקה לכל סוג עמוד שאין לו
 * @param {any} headFoot מ־docxhf.js @param {(type: string, index: number) => string} run */
export function intoHeaders(headFoot, run) {
  const parts = headFoot.headParts.slice(),
    types = ['default', ...(headFoot.even ? ['even'] : []), ...(headFoot.firstDiff ? ['first'] : [])]
  for (const [i, type] of ['default', 'even', 'first'].entries())
    if (types.includes(type) && !parts.some(p => p[1] === 'header' && p[3] === type))
      parts.push([`header${i + 1}.xml`, 'header', emptyHeader(), type])
  let index = 0
  const headParts = parts.map(([file, kind, xml, type]) => {
    const add = kind === 'header' ? run(type, index++) : ''
    return [file, kind, add ? intoHeader(xml, add) : xml, type]
  })
  return { ...headFoot, headParts }
}

/** סימן המים בכל הכותרות @param {any} headFoot @param {any} meta @param {number} [before] כמה כותרות עם סימן מים כבר נכתבו */
export function withWatermark(headFoot, meta, before = 0) {
  if (!decorOf(meta).mark) return headFoot
  const picture = watermarkPicture(meta),
    rid = 'rIdMark',
    out = intoHeaders(headFoot, (_, i) => watermarkRun(meta, before + i + 1, rid)),
    files = out.headParts.filter(p => p[1] === 'header').map(([file]) => file)
  return { ...out, rels: picture ? Object.fromEntries(files.map(f => [f, imageRel(rid, picture.name)])) : {}, picture }
}
export const emptyHeader = () =>
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:p/></w:hdr>'
