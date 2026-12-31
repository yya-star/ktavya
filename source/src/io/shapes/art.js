// @ts-check
// כתב מעוצב ב־Word: תיבת טקסט בלי מסגרת, אפקטים על האותיות (w14) ועיוות השורה (a:prstTxWarp), לכתיבה ולקריאה.
// כמה מהסגנונות של רושם מקורבים: עומק נכתב כצל חד בצבע כהה, וקו כפול – כקו מתאר.
import { EMU_PER_PT } from '../ooxml.js'
import { fromWordColor, toWordColor } from '../../doc/colors.js'
import { darker } from '../../objects/drawart.js'

export const W14_NS = 'http://schemas.microsoft.com/office/word/2010/wordml'

const WARPS = { up: 'textArchUp', down: 'textArchDown', wave: 'textWave1' }
const SOFT = 'B3B3B3' // הצל האפור (objects/drawart.js)

/** @param {any} s */
export function artBody(s) {
  const warp = WARPS[s.warp]
  return (
    `<wps:bodyPr rot="0" vert="horz" wrap="${warp ? 'square' : 'none'}" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr" anchorCtr="0">` +
    `${warp ? `<a:prstTxWarp prst="${warp}"><a:avLst/></a:prstTxWarp><a:noAutofit/>` : '<a:spAutoFit/>'}</wps:bodyPr>`
  )
}

const color = hex => `<w14:srgbClr w14:val="${toWordColor(hex) || '000000'}"/>`
const solid = hex => (hex ? `<w14:solidFill>${color(hex)}</w14:solidFill>` : '<w14:noFill/>')

/** המאפיינים שבסוף w:rPr, לפי סדר הסכמה: צל, קו מתאר, מילוי @param {any} s @param {number} k */
export function artLook(s, k) {
  const depth = s.art === 'block' ? darker(s.fill || '#7f7f7f') : s.art === 'shadow' ? '#' + SOFT : '',
    far = Math.max(1, s.size * k * 0.06),
    shadow = depth
      ? `<w14:shadow w14:blurRad="0" w14:dist="${Math.round(far * Math.SQRT2 * EMU_PER_PT)}" w14:dir="2700000" w14:sx="100000" w14:sy="100000" w14:kx="0" w14:ky="0" w14:algn="tl">${color(depth)}</w14:shadow>`
      : '',
    edge = ['outline', 'hollow', 'double'].includes(s.art)
      ? s.stroke || (s.art === 'hollow' && (s.fill || '#000000'))
      : '',
    outline = edge
      ? `<w14:textOutline w14:w="${Math.round(s.sw * k * EMU_PER_PT)}" w14:cap="flat" w14:cmpd="sng" w14:algn="ctr">${solid(edge)}<w14:prstDash w14:val="solid"/><w14:round/></w14:textOutline>`
      : ''
  return shadow + outline + `<w14:textFill>${solid(s.art === 'hollow' ? '' : s.fill)}</w14:textFill>`
}

const kid = (node, name) => node && [...node.children].find(n => n.localName === name)
// ב־w:rPr יש גם w:shadow, ולכן כאן קובע מרחב השמות
const effect = (rPr, name) => rPr && [...rPr.children].find(n => n.localName === name && n.namespaceURI === W14_NS)
const value = (node, name = 'val') => node?.getAttributeNS(node.namespaceURI, name) || node?.getAttribute(name) || ''

/** האם האותיות עצמן מעוצבות @param {Element | undefined} rPr */
export function hasArtLook(rPr) {
  const line = effect(rPr, 'textOutline')
  return !!effect(rPr, 'textFill') || (!!line && !kid(line, 'noFill'))
}

/** @param {Element | undefined} bodyPr */
export function warpOf(bodyPr) {
  const prst = kid(bodyPr, 'prstTxWarp')?.getAttribute('prst') || ''
  if (/^textArchUp/.test(prst)) return 'up'
  if (/^textArchDown/.test(prst)) return 'down'
  return /Wave/.test(prst) ? 'wave' : 'none'
}

/** @param {Element | undefined} rPr @param {string} plain צבע הטקסט הרגיל @param {(fill: Element | undefined) => string} colorOf @param {number} k */
export function readArt(rPr, plain, colorOf, k) {
  const paint = effect(rPr, 'textFill'),
    line = effect(rPr, 'textOutline'),
    shadow = effect(rPr, 'shadow'),
    depth = shadow ? fromWordColor(value(kid(shadow, 'srgbClr')), '#000000') : '',
    stroke = colorOf(kid(line, 'solidFill')),
    // מילוי מדורג: הצבע הראשון שלו
    fill = kid(paint, 'noFill') ? '' : colorOf(kid(paint, 'solidFill') || kid(paint, 'gradFill')) || plain,
    deep = depth && !+value(shadow, 'blurRad') && depth !== '#' + SOFT.toLowerCase()
  return {
    art: !fill ? 'hollow' : stroke ? 'outline' : depth ? (deep ? 'block' : 'shadow') : 'plain',
    fill,
    stroke,
    ...(stroke ? { sw: Math.round((+value(line, 'w') / EMU_PER_PT / k) * 100) / 100 || 1 } : {})
  }
}
