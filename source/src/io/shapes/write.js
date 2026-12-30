// @ts-check
// צורה, תיבת טקסט וכתב מעוצב כאובייקט של Word (wps:wsp): צורה מוכנה, מילוי, קו, צל, סיבוב, והטקסט שבפנים.
// ברושם הקו והצל הם בתוך המידות של הציור, וב־Word הם מחוץ למלבן של הצורה; ההפרש נכתב כ־wp:effectExtent.
// הקריאה חזרה – read.js.
import { SHAPES } from '../../objects/geometry.js'
import { FONT, isRtl, round, ruler, PT } from '../../objects/typeset.js'
import { hasLook } from '../../editor/picturefx.js'
import { EMU_PER_MM, EMU_PER_PT } from '../ooxml.js'
import { toWordColor } from '../../doc/colors.js'
import { runsOf } from '../export/runtext.js'
import { X } from '../export/xmlesc.js'
import { artBody, artLook } from './art.js'
import { PRESETS } from './presets.js'

export const WPS_NS = 'http://schemas.microsoft.com/office/word/2010/wordprocessingShape'
export const A_NS = 'http://schemas.openxmlformats.org/drawingml/2006/main'
const EMU_PER_PX = 9525
/** המרחק של הצל לכל כיוון (objects/drawshape.js) */
export const SHADE = 4 * EMU_PER_PX

const isLine = s => SHAPES[s.type]?.ends != null
const written = s => s.kind !== 'chart' && !SHAPES[s.type]?.open && !!String(s.text || '').trim()

/** האם האובייקט נכתב כאובייקט של Word. תיקוני תמונה, חיתוך ומסגרת אינם קיימים בצורה, ולכן ציור כזה נשאר תמונה
 * @param {any} a מאפייני צומת התמונה */
export function isNative(a) {
  if (!a.shape || !a.natW || !a.natH) return false
  if (['cropT', 'cropR', 'cropB', 'cropL'].some(k => +a[k])) return false
  if (hasLook({ ...a, rot: 0, flipH: false, flipV: false })) return false
  if (a.shape.kind === 'chart') return !a.rot && !a.flipH && !a.flipV
  // ב־Word הטקסט לא מתהפך עם הצורה
  return !((a.flipH || a.flipV) && written(a.shape))
}

export const solid = hex => `<a:solidFill><a:srgbClr val="${toWordColor(hex) || '000000'}"/></a:solidFill>`
const paint = hex => (hex ? solid(hex) : '<a:noFill/>')

/** @param {any} s @param {number} k @param {string} ends באיזה צד יש ראש חץ */
function lineXml(s, k, ends) {
  if (!s.stroke) return '<a:ln><a:noFill/></a:ln>'
  const dash = { dash: '<a:prstDash val="dash"/>', dot: '<a:prstDash val="sysDot"/>' }[s.dash] || '',
    join = s.type === 'rect' ? '<a:miter lim="800000"/>' : '<a:round/>',
    big = s.sw <= 1.5 ? ' w="lg" len="lg"' : ' w="med" len="med"',
    head = (tag, side) => (ends.includes(side) ? `<a:${tag} type="triangle"${big}/>` : '')
  return `<a:ln w="${Math.round(s.sw * k * EMU_PER_PT)}">${solid(s.stroke)}${dash}${join}${head('headEnd', 'l')}${head('tailEnd', 'r')}</a:ln>`
}

const shadowXml = (s, k) =>
  s.shadow && !isLine(s)
    ? `<a:effectLst><a:outerShdw blurRad="0" dist="${Math.round(SHADE * k * Math.SQRT2)}" dir="2700000" algn="tl" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="28000"/></a:srgbClr></a:outerShdw></a:effectLst>`
    : ''

/** @param {{ font: string, size: number, bold: boolean, italic: boolean, color: string }} look @param {string} more */
const runProps = (look, more) =>
  `<w:rPr><w:rFonts w:ascii="${X(look.font)}" w:hAnsi="${X(look.font)}" w:cs="${X(look.font)}"/>${look.bold ? '<w:b/><w:bCs/>' : ''}${look.italic ? '<w:i/><w:iCs/>' : ''}<w:color w:val="${look.color}"/><w:sz w:val="${look.size * 2}"/><w:szCs w:val="${look.size * 2}"/><w:rtl/>${more}</w:rPr>`

/** הפסקאות שבתוך הצורה: כיוון לפי האות הראשונה, וגובה שורה כמו בציור
 * @param {any} s @param {number} k @param {string} text @param {(font: string) => string} fontOf @param {string} [more] תוספת למאפייני הריצה */
function paragraphs(s, k, text, fontOf, more = '') {
  const look = {
    font: fontOf(s.font || FONT),
    size: Math.round(s.size * k * 2) / 2,
    bold: s.bold,
    italic: s.italic,
    color: toWordColor(s.kind === 'art' ? s.fill || s.stroke : s.color) || '000000'
  }
  const side = s.align || 'center',
    line = s.kind === 'art' ? '' : ` w:line="${Math.round(look.size * 26)}" w:lineRule="atLeast"`
  return text
    .split('\n')
    .map(row => {
      const rtl = isRtl(row),
        jc = side === 'center' ? 'center' : (side === 'right') === rtl ? 'start' : 'end',
        runs = runsOf(row, () => runProps(look, more)),
        mark = `<w:rPr><w:sz w:val="${look.size * 2}"/><w:szCs w:val="${look.size * 2}"/></w:rPr>`
      return `<w:p><w:pPr><w:bidi${rtl ? '' : ' w:val="0"'}/><w:spacing w:before="0" w:after="0"${line}/><w:jc w:val="${jc}"/>${mark}</w:pPr>${runs}</w:p>`
    })
    .join('')
}

/** המלבן של הצורה ב־Word בתוך הציור של רושם: [שמאל, למעלה, רוחב, גובה]
 * @param {any} s @param {number} cx @param {number} cy @param {number} k */
function innerBox(s, cx, cy, k) {
  if (s.kind === 'art') return [0, 0, cx, cy]
  if (isLine(s)) return [0, cy / 2, cx, 0]
  const edge = s.stroke ? s.sw * k * EMU_PER_PT : 0,
    out = (s.shadow ? SHADE * k : 0) + edge,
    tall = PRESETS[s.type].tall || 1
  return [edge / 2, edge / 2, Math.max(1, cx - out), Math.max(1, (cy - out) * tall)]
}

/** המקום שהציור תופס מסביב למלבן, גם אחרי סיבוב
 * @param {number[]} box @param {number} cx @param {number} cy @param {number} rot */
function margins([x = 0, y = 0, w = 0, h = 0], cx, cy, rot) {
  const r = (rot * Math.PI) / 180,
    [c, n] = [Math.cos(r), Math.sin(r)],
    [wide, tall] = [Math.abs(cx * c) + Math.abs(cy * n), Math.abs(cx * n) + Math.abs(cy * c)],
    [dx, dy] = [x + w / 2 - cx / 2, y + h / 2 - cy / 2],
    [mx, my] = [dx * c - dy * n, dx * n + dy * c],
    side = v => Math.max(0, Math.round(v))
  return {
    l: side(wide / 2 + mx - w / 2),
    t: side(tall / 2 + my - h / 2),
    r: side(wide / 2 - mx - w / 2),
    b: side(tall / 2 - my - h / 2)
  }
}

function geometryXml(s, w, h) {
  if (s.kind === 'art') return '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>'
  const { prst, adj } = PRESETS[s.type],
    points = Object.entries(adj?.(w, h) || {}).map(([name, v]) => `<a:gd name="${name}" fmla="val ${v}"/>`)
  return `<a:prstGeom prst="${prst}">${points.length ? `<a:avLst>${points.join('')}</a:avLst>` : '<a:avLst/>'}</a:prstGeom>`
}

function bodyXml(s, k) {
  if (s.kind === 'art') return artBody(s)
  const pad = Math.round(s.pad * k * EMU_PER_MM),
    fit = s.grow ? '<a:spAutoFit/>' : '<a:noAutofit/>'
  return `<wps:bodyPr rot="0" vertOverflow="overflow" horzOverflow="overflow" vert="horz" wrap="square" lIns="${pad}" tIns="${pad}" rIns="${pad}" bIns="${pad}" anchor="${{ top: 't', middle: 'ctr', bottom: 'b' }[s.valign]}" anchorCtr="0">${fit}</wps:bodyPr>`
}

/** הגודל של הצורה בקובץ ביחס להגדרה שלה (ציור שהוקטן עם הטור מוקטן גם ב־Word) @param {number} cx @param {any} s */
export function scaleOf(cx, s) {
  const k = cx / (s.w * EMU_PER_MM)
  return Math.abs(k - 1) < 0.006 ? 1 : round(k * 100) / 100
}

/** ציון האות העליון והתחתון של כתב בקשת יוצאים מהמלבן שלו */
function artMargins(s, k) {
  if (s.warp !== 'up' && s.warp !== 'down') return {}
  const rule = ruler(s, s.size * PT)
  return s.warp === 'up' ? { t: rule.ascent * EMU_PER_PX * k } : { b: rule.descent * EMU_PER_PX * k }
}

/**
 * @param {any} s אובייקט תקין (cleanObject)
 * @param {{ cx: number, cy: number, k: number, rot?: number, flipH?: boolean, flipV?: boolean }} at המידות של הציור כולו
 * @param {(font: string) => string} [fontOf] הגופן כפי שהוא נכתב לקובץ (בייצוא אפשר להחליף לגופני Word)
 * @returns {{ xml: string, cx: number, cy: number, l: number, t: number, r: number, b: number }}
 */
export function shapeXml(s, { cx, cy, k, rot = 0, flipH = false, flipV = false }, fontOf = f => f) {
  const box = innerBox(s, cx, cy, k),
    [w, h] = [Math.round(box[2]), Math.round(box[3])],
    room = margins(box, cx, cy, rot)
  let ends = SHAPES[s.type]?.ends || ''
  if (isLine(s)) {
    // קו הפוך הוא אותו קו, עם ראש החץ בצד השני
    if (flipH && ends === 'l') ends = 'r'
    flipH = flipV = false
  }
  for (const [side, v] of Object.entries(artMargins(s, k))) room[side] = Math.max(room[side], Math.round(v))
  const turned = [rot && `rot="${Math.round(rot * 60000)}"`, flipH && 'flipH="1"', flipV && 'flipV="1"']
      .filter(Boolean)
      .map(x => ' ' + x)
      .join(''),
    art = s.kind === 'art',
    text =
      art && s.warp !== 'none'
        ? s.text
            .split('\n')
            .filter(x => x.trim())
            .join(' ')
        : s.text,
    content = written(s)
      ? `<wps:txbx><w:txbxContent>${paragraphs(s, k, text, fontOf, art ? artLook(s, k) : '')}</w:txbxContent></wps:txbx>`
      : ''
  const look = art
    ? '<a:noFill/><a:ln><a:noFill/></a:ln>'
    : paint(SHAPES[s.type].open ? '' : s.fill) + lineXml(s, k, ends) + shadowXml(s, k)
  return {
    xml:
      `<wps:wsp xmlns:wps="${WPS_NS}"><wps:cNvSpPr${s.kind === 'shape' ? '' : ' txBox="1"'}/>` +
      `<wps:spPr><a:xfrm${turned}><a:off x="0" y="0"/><a:ext cx="${w}" cy="${h}"/></a:xfrm>${geometryXml(s, w, h)}${look}</wps:spPr>` +
      `${content}${bodyXml(s, k)}</wps:wsp>`,
    cx: w,
    cy: h,
    ...room
  }
}
