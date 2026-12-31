// @ts-check
// צורה של Word (wps:wsp) → אובייקט של רושם: צורה, תיבת טקסט או כתב מעוצב. הכתיבה – write.js.
import { SHAPES } from '../../objects/geometry.js'
import { EMU_PER_MM, EMU_PER_PT } from '../ooxml.js'
import { hasArtLook, readArt, warpOf } from './art.js'
import { PRESETS, typeOfPreset } from './presets.js'
import { boxText } from './text.js'
import { SHADE } from './write.js'

const kid = (node, name) => node && [...node.children].find(n => n.localName === name)
const num = (node, name, or = 0) => (node?.hasAttribute(name) ? Number(node.getAttribute(name)) || 0 : or)
const yes = (node, name) => /^(1|true)$/.test(node?.getAttribute(name) || '')
const tidy = v => Math.round(v * 100) / 100
const LINE_H = 4 // הגובה של קו ברושם, במ״מ

const pointsOf = geometry =>
  Object.fromEntries(
    [...(kid(geometry, 'avLst')?.children || [])].map(g => [
      g.getAttribute('name') || '',
      Number(/val\s+(-?\d+)/.exec(g.getAttribute('fmla') || '')?.[1] ?? 0)
    ])
  )

/** צבע המילוי: '' – בלי מילוי, null – מילוי שאין ברושם (תמונה או דוגמה) */
function fillOf(spPr, style, colorOf) {
  const own = ['noFill', 'solidFill', 'gradFill', 'pattFill', 'blipFill', 'grpFill']
    .map(n => kid(spPr, n))
    .find(Boolean)
  if (!own) {
    const ref = kid(style, 'fillRef')
    return num(ref, 'idx') ? colorOf(ref) : ''
  }
  if (own.localName === 'noFill') return ''
  return /^(solid|grad)Fill$/.test(own.localName) ? colorOf(own, kid(style, 'fillRef')) || '#ffffff' : null
}

function strokeOf(spPr, style, colorOf, k) {
  const ln = kid(spPr, 'ln'),
    ref = kid(style, 'lnRef'),
    own = kid(ln, 'solidFill') || kid(ln, 'gradFill'),
    dash = kid(ln, 'prstDash')?.getAttribute('val') || 'solid'
  const usual = num(ref, 'idx') ? colorOf(ref) : '',
    stroke = kid(ln, 'noFill') ? '' : own ? colorOf(own, ref) || '#000000' : usual
  const head = name => !/^(none)?$/.test(kid(ln, name)?.getAttribute('type') || '')
  return {
    stroke,
    // בלי עובי: לפי הסגנון (חצי נקודה, נקודה, נקודה וחצי), ובלי סגנון – 0.75
    sw: tidy(num(ln, 'w', (num(ref, 'idx', 1.5) * EMU_PER_PT) / 2) / EMU_PER_PT / k),
    dash: dash === 'solid' ? 'solid' : /dot$/i.test(dash) && !/dash/i.test(dash) ? 'dot' : 'dash',
    start: head('headEnd'),
    end: head('tailEnd')
  }
}

// קו: האורך והזווית מהמלבן שלו, וראשי החצים. ברושם החץ היחיד הוא בקצה השמאלי
function readLine(at, line) {
  const [dx, dy] = [at.flipH ? -at.w : at.w, at.flipV ? -at.h : at.h],
    both = line.start && line.end,
    back = line.end && !line.start,
    rot = (Math.atan2(dy, dx) * 180) / Math.PI + at.rot + (back ? 180 : 0)
  return {
    shape: { type: both ? 'arrow2' : line.start || back ? 'arrow' : 'line', w: Math.hypot(at.w, at.h), h: LINE_H },
    turn: { rot: tidy(((rot % 360) + 360) % 360), flipH: false, flipV: false }
  }
}

/**
 * @param {Element} wsp @param {import('./text.js').ShapeContext} ctx
 * @param {{ k?: number, own?: boolean }} [how] k – היחס בין הגודל בקובץ לגודל שבהגדרה; own – הצורה נכתבה ברושם
 * @returns {{ shape: Record<string, any>, turn: { rot: number, flipH: boolean, flipV: boolean } } | null}
 */
export function readShape(wsp, ctx, { k = 1, own = false } = {}) {
  const { colorOf } = ctx,
    spPr = kid(wsp, 'spPr'),
    style = kid(wsp, 'style'),
    body = kid(wsp, 'bodyPr'),
    xfrm = kid(spPr, 'xfrm'),
    geometry = kid(spPr, 'prstGeom')
  const at = {
    w: num(kid(xfrm, 'ext'), 'cx') / EMU_PER_MM / k,
    h: num(kid(xfrm, 'ext'), 'cy') / EMU_PER_MM / k,
    rot: num(xfrm, 'rot') / 60000,
    flipH: yes(xfrm, 'flipH'),
    flipV: yes(xfrm, 'flipV')
  }
  const type = geometry ? typeOfPreset(geometry.getAttribute('prst') || '', pointsOf(geometry)) : '',
    fill = fillOf(spPr, style, colorOf),
    line = strokeOf(spPr, style, colorOf, k)
  if (!type && !own) return null
  const turn = { rot: tidy(at.rot), flipH: at.flipH, flipV: at.flipV }
  if (SHAPES[type]?.ends != null) {
    if (!at.w && !at.h) return null
    const made = readLine(at, line)
    return { ...made, shape: { kind: 'shape', ...made.shape, stroke: line.stroke, sw: line.sw, dash: line.dash } }
  }
  if (!(at.w > 0 && at.h > 0)) return null

  const words = boxText(wsp.getElementsByTagNameNS('*', 'txbxContent')[0], ctx, own)
  if (!words || (fill === null && !own)) return null
  // טקסט מאונך: אין כזה ברושם
  if (!own && words.text && !/^(horz)?$/.test(body?.getAttribute('vert') || '')) return null
  const { rPr, ...text } = words
  text.color ??= colorOf(kid(style, 'fontRef')) || '#000000'
  if (text.size) text.size = tidy(text.size / k)
  const warp = warpOf(body)
  if (!fill && !line.stroke && text.text && (warp !== 'none' || hasArtLook(rPr))) {
    const { color, align, ...letters } = text
    return { shape: { kind: 'art', ...letters, warp, ...readArt(rPr, color, colorOf, k) }, turn }
  }
  const flipped = geometry?.getAttribute('prst') === 'leftBrace'
  if (flipped) turn.flipH = !turn.flipH
  if (!own && (turn.flipH || turn.flipV) && text.text) return null
  const shadow = !!kid(kid(spPr, 'effectLst'), 'outerShdw'),
    // הקו והצל בתוך המידות של רושם
    out = (line.stroke ? (line.sw * EMU_PER_PT) / EMU_PER_MM : 0) + (shadow ? SHADE / EMU_PER_MM : 0)
  return {
    shape: {
      kind: yes(kid(wsp, 'cNvSpPr'), 'txBox') && type === 'rect' ? 'text' : 'shape',
      ...(type ? { type } : {}),
      w: at.w + out,
      h: at.h / (PRESETS[type]?.tall || 1) + out,
      ...(fill === null ? {} : { fill }),
      stroke: line.stroke,
      sw: line.sw,
      dash: line.dash,
      shadow,
      valign: { ctr: 'middle', b: 'bottom' }[body?.getAttribute('anchor') || ''] || 'top',
      pad: tidy(num(body, 'lIns', 91440) / EMU_PER_MM / k),
      grow: !!kid(body, 'spAutoFit'),
      ...text
    },
    turn
  }
}
