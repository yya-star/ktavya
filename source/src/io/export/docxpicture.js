// @ts-check
// מראה התמונה ב־Word (DrawingML): סיבוב והיפוך, מסגרת ופינות, צל, תיקוני צבע, שקיפות ומרחק מהטקסט.
// הקריאה חזרה – io/docx/pictureprops.js.
import { cleanPicture, turnedBox } from '../../editor/picturefx.js'
import { textWidth } from '../../doc/picturesize.js'
import { X } from './xmlesc.js'
import { EMU_PER_MM, EMU_PER_PT } from '../ooxml.js'

export const DIST = 114300 // המרחק הרגיל של Word בצדי תמונה (9 נקודות)
/** גוון חום ("Sepia") כמו שהוא נכתב מהרשימה "צבע" של Word */
export const SEPIA = 'D9C3A5'

const DASH = { dashed: 'dash', dotted: 'sysDot' }

// שינויי הצבע שבתוך a:blip. צבע קודם לבהירות, ושחור־לבן אחריה – כמו בסדר הפילטרים על המסך
function blipEffects(p) {
  const out = []
  if (p.tone === 'gray') out.push('<a:grayscl/>')
  if (p.tone === 'sepia')
    out.push(
      `<a:duotone><a:prstClr val="black"/><a:srgbClr val="${SEPIA}"><a:tint val="50000"/><a:satMod val="180000"/></a:srgbClr></a:duotone>`
    )
  if (p.bright || p.contrast)
    out.push(`<a:lum bright="${Math.round(p.bright * 1000)}" contrast="${Math.round(p.contrast * 1000)}"/>`)
  if (p.tone === 'bw') out.push('<a:biLevel thresh="50000"/>')
  if (p.fade) out.push(`<a:alphaModFix amt="${Math.round((100 - p.fade) * 1000)}"/>`)
  return out.join('')
}

function lineXml(p) {
  if (!p.line) return ''
  const dash = DASH[p.line] ? `<a:prstDash val="${DASH[p.line]}"/>` : ''
  return `<a:ln w="${Math.round(p.lineW * EMU_PER_PT)}"${p.line === 'double' ? ' cmpd="dbl"' : ''}><a:solidFill><a:srgbClr val="${p.lineC.slice(1).toUpperCase()}"/></a:solidFill>${dash}${p.round ? '<a:round/>' : '<a:miter lim="800000"/>'}</a:ln>`
}

function shadowXml(p) {
  if (!p.shadow) return ''
  const how = {
    br: 'blurRad="50800" dist="53882" dir="2700000" algn="tl"',
    bl: 'blurRad="50800" dist="53882" dir="8100000" algn="tr"',
    all: 'blurRad="76200" sx="101000" sy="101000" algn="ctr"'
  }[p.shadow]
  return `<a:effectLst><a:outerShdw ${how} rotWithShape="0"><a:prstClr val="black"><a:alpha val="40000"/></a:prstClr></a:outerShdw></a:effectLst>`
}

/**
 * חלקי ה־XML של תמונה אחת.
 * @param {any} a מאפייני הצומת
 * @param {number} ratio רוחב חלקי גובה של החלק שנשאר אחרי החיתוך, בפיקסלים של הקובץ
 * @param {any} page meta.layout.page
 * @param {{ cols?: number, gap?: number | null }} [run] הטורים במקום שבו התמונה עומדת
 */
export function pictureXml(a, ratio, page, run = {}) {
  const p = cleanPicture(a),
    line = p.line ? Math.round(p.lineW * EMU_PER_PT) : 0,
    wide = a.anchor === 'top' || a.anchor === 'bottom',
    // בתוך שורה הרוחב כתוב במ״מ ואינו תלוי בטור
    room = (a.w || textWidth(page, wide ? 1 : run.cols || 1, run.gap)) * EMU_PER_MM,
    share = a.w ? 1 : Math.min(100, Math.max(5, a.width || 60)) / 100
  let cx = Math.max(1, Math.round(room * share - line)),
    cy = (cx * p.stretch) / ratio
  const t = turnedBox(p.rot, cx / cy),
    over = a.w ? 1 : Math.max(1, (cx * t.wide + line) / room) // תמונה מסובבת שרחבה מהטקסט מוקטנת, כמו על המסך
  cx = Math.max(1, Math.round(cx / over))
  cy = Math.max(1, Math.round(cy / over))
  // המקום שמעבר למלבן התמונה: הקו (חצי ממנו בחוץ) והפינות של תמונה מסובבת
  const side = v => Math.max(0, Math.round(v))
  const x = side((cx * (t.wide - 1) + line * t.spread) / 2),
    y = side((cy * (t.tall - 1) + line * t.spread) / 2)
  const turn = [p.rot && `rot="${Math.round(p.rot * 60000)}"`, p.flipH && 'flipH="1"', p.flipV && 'flipV="1"']
    .filter(Boolean)
    .map(s => ' ' + s)
    .join('')
  const geometry = p.cut
    ? `<a:prstGeom prst="${p.cut}"><a:avLst/></a:prstGeom>`
    : p.round
      ? `<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${Math.round(p.round * 1000)}"/></a:avLst></a:prstGeom>`
      : '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>'
  const dist = p.gap == null ? null : Math.round(p.gap * EMU_PER_MM)
  return {
    cx,
    cy,
    blip: blipEffects(p),
    spPr: `<pic:spPr><a:xfrm${turn}><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>${geometry}${lineXml(p)}${shadowXml(p)}</pic:spPr>`,
    extent: `<wp:effectExtent l="${x}" t="${y}" r="${x}" b="${y}"/>`,
    spread: x > 0 || y > 0,
    dist: { side: dist ?? DIST, bottom: dist ?? 57150 }
  }
}

/** שם התמונה וטקסט חלופי. כיתוב שלא נכתב כפסקה נשמר בכותרת (title), כדי שיחזור ככיתוב
 * @param {number} id @param {string} name @param {{ alt?: string, title?: string }} text */
export const docPr = (id, name, { alt = '', title = '' } = {}) =>
  `<wp:docPr id="${id}" name="${X(name)}"${alt ? ` descr="${X(alt)}"` : ''}${title ? ` title="${X(title)}"` : ''}/>`
