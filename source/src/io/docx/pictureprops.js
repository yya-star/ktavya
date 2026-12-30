// @ts-check
// מראה התמונה מקובץ Word: סיבוב והיפוך, מסגרת, צל, תיקוני צבע, שקיפות, מתיחה וטקסט חלופי (הכתיבה – io/export/docxpicture.js).
import { PT_MM } from '../../doc/picturesize.js'
import { DIST, SEPIA } from '../export/docxpicture.js'
import { ImageFigure } from '../../editor/figure.js'
import { turn } from '../../editor/picturefx.js'
import { EMU_PER_MM, EMU_PER_PT } from '../ooxml.js'
import { fromWordColor } from '../../doc/colors.js'

const first = (node, name) => node?.getElementsByTagNameNS('*', name)[0]
const child = (node, name) => node && [...node.children].find(n => n.localName === name)
const num = (node, name) => Number(node?.getAttribute(name) || 0)

// צבעים עם שם שמופיעים בסגנונות התמונה של Word; ערכת נושא – שחור לטקסט, לבן לרקע
const NAMED = { black: '000000', white: 'ffffff', tx1: '000000', bg1: 'ffffff', dk1: '000000', lt1: 'ffffff' }
function colorOf(fill) {
  const rgb = first(fill, 'srgbClr')?.getAttribute('val')
  if (fromWordColor(rgb)) return fromWordColor(rgb)
  const name = (first(fill, 'prstClr') || first(fill, 'schemeClr'))?.getAttribute('val')
  return NAMED[name] ? '#' + NAMED[name] : null
}

function lineLook(ln) {
  const fill = child(ln, 'solidFill')
  if (!fill) return null
  const dash = child(ln, 'prstDash')?.getAttribute('val') || 'solid'
  const kind = /^(dbl|thickThin|thinThick|tri)$/.test(ln.getAttribute('cmpd') || '')
    ? 'double'
    : /dot$/i.test(dash) && !/dash/i.test(dash)
      ? 'dotted'
      : dash === 'solid'
        ? 'solid'
        : 'dashed'
  return {
    line: kind,
    lineW: Math.max(0.25, Math.min(30, Math.round((num(ln, 'w') || 9525) / (EMU_PER_PT / 100)) / 100)),
    lineC: colorOf(fill) || '#000000'
  }
}

/** מה שנחתך מכל צד, באחוזים @param {Element} drawing @returns {Record<string, number>} */
export function readCrop(drawing) {
  const rect = first(drawing, 'srcRect'),
    sides = { cropL: 'l', cropT: 't', cropR: 'r', cropB: 'b' }
  return Object.fromEntries(
    Object.entries(sides)
      .map(([key, name]) => /** @type {[string, number]} */ ([key, Math.round(num(rect, name) / 10) / 100]))
      .filter(([, v]) => v > 0 && v < 90)
  )
}

function shadowLook(sh) {
  if (!sh) return ''
  if (!num(sh, 'dist')) return 'all'
  const dir = num(sh, 'dir') / 60000
  return dir > 90 && dir < 270 ? 'bl' : 'br'
}

function colorLook(blip) {
  const out = {}
  for (const effect of blip.children) {
    const name = effect.localName
    if (name === 'grayscl') out.tone = 'gray'
    else if (name === 'biLevel') out.tone = 'bw'
    else if (name === 'duotone' && [...effect.children].some(c => c.getAttribute('val')?.toUpperCase() === SEPIA))
      out.tone = 'sepia'
    else if (name === 'lum') {
      out.bright = num(effect, 'bright') / 1000
      out.contrast = num(effect, 'contrast') / 1000
    } else if (name === 'alphaModFix') out.fade = 100 - num(effect, 'amt') / 1000
  }
  return out
}

/**
 * המאפיינים החדשים של תמונה שנקראת מ־w:drawing; התמונה עצמה (src, חיתוך ומידות טבעיות) כבר ב־a.
 * @param {Element} drawing @param {any} a @param {number} room רוחב הטקסט ב־EMU
 * @returns {Record<string, any>} כולל width מדויק, אחרי הוספת הקו
 */
export function pictureLook(drawing, a, room) {
  const blip = first(drawing, 'blip'),
    spPr = first(drawing, 'spPr'),
    xfrm = child(spPr, 'xfrm'),
    ext = child(xfrm, 'ext')
  /** @type {Record<string, any>} */
  const out = {}
  const alt = first(drawing, 'docPr')?.getAttribute('descr')
  if (alt) out.alt = alt
  if (!blip || !spPr) return out
  Object.assign(out, colorLook(blip))
  if (xfrm) {
    const rot = turn(num(xfrm, 'rot') / 60000)
    if (rot) out.rot = rot
    for (const k of ['flipH', 'flipV']) if (/^(1|true)$/.test(xfrm.getAttribute(k) || '')) out[k] = true
  }
  const ln = child(spPr, 'ln')
  if (ln) Object.assign(out, lineLook(ln))
  const geometry = child(spPr, 'prstGeom')
  if (geometry?.getAttribute('prst') === 'ellipse') out.cut = 'ellipse'
  if (/^round/.test(geometry?.getAttribute('prst') || '')) {
    const adj = /val (\d+)/.exec(first(geometry, 'gd')?.getAttribute('fmla') || '')
    out.round = Math.min(50, (adj ? Number(adj[1]) : 16667) / 1000)
  }
  const shadow = shadowLook(first(child(spPr, 'effectLst'), 'outerShdw'))
  if (shadow) out.shadow = shadow
  const cx = num(ext, 'cx'),
    cy = num(ext, 'cy')
  if (cx > 0 && cy > 0) {
    const line = out.line ? out.lineW * PT_MM * EMU_PER_MM : 0
    out.width = Math.max(5, Math.min(100, Math.round(((cx + line) / room) * 1000) / 10))
    const ratio = ImageFigure.ratio(a),
      stretch = ratio && ratio / (cx / cy)
    if (stretch && Math.abs(stretch - 1) > 0.02) out.stretch = Math.round(stretch * 10000) / 10000
  }
  return Object.assign(out, gapOf(drawing))
}

/** המרחק מהטקסט שמסביב, כשהוא לא המרחק הרגיל @param {Element} drawing @returns {{ gap?: number }} */
export function gapOf(drawing) {
  const anchor = first(drawing, 'anchor')
  if (!anchor || anchor.getElementsByTagNameNS('*', 'wrapTopAndBottom')[0]) return {}
  const side = first(first(anchor, 'positionH'), 'align')?.textContent === 'left' ? 'distR' : 'distL',
    dist = num(anchor, side)
  return anchor.hasAttribute(side) && dist !== DIST ? { gap: Math.round((dist / EMU_PER_MM) * 10) / 10 } : {}
}
