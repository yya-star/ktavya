// @ts-check
// קריאת רקע העמוד ממסמך Word: גבולות, מספרי שורות, צבע עמוד וסימן מים (טקסט או תמונה) – לצורה של meta.settings.decor
import { BORDER, MARK_SIDE, cleanDecor } from '../../doc/pagedecor.js'
import { bordersXml, lineNumbersXml } from '../export/docxdecor.js'
import { ImageFigure } from '../../editor/figure.js'
import { attr, child, imageData, word } from './parts.js'

const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const O_NS = 'urn:schemas-microsoft-com:office:office'
const isOn = node => !!node && !['0', 'false', 'off'].includes(attr(node, 'val') || '')
const mm = twips => Math.round((+twips / 1440) * 25.4 * 10) / 10
const hexOf = (v, or) => (/^[0-9a-f]{6}$/i.test(v || '') ? '#' + v.toLowerCase() : or)

// ---------- גבולות ----------
/** @type {[RegExp, string][]} */
const STYLES = [
  [/^(single|thick)$/, 'single'],
  [/^(double|triple)$/, 'double'],
  [/^dotted$/, 'dotted'],
  [/^(dash|dot)/i, 'dashed'],
  [/wave/i, 'wave'],
  [/^thinThick/, 'thickthin'],
  [/^thickThin/, 'thinthick']
]
/** @type {[string, 't' | 'l' | 'b' | 'r'][]} */
const SIDES = [
  ['top', 't'],
  ['left', 'l'],
  ['bottom', 'b'],
  ['right', 'r']
]
/** @param {Element | undefined} node w:pgBorders @param {boolean} surround הגבול מקיף גם את הכותרות
 * @param {{ add: (text: string) => void }} warnings */
export function readBorders(node, surround, warnings) {
  if (!node) return null
  const found = SIDES.flatMap(([tag, side]) => {
    const el = child(node, tag),
      val = attr(el, 'val')
    return el && val && !/^(none|nil)$/.test(val) ? [{ el, side, val }] : []
  })
  if (!found.length) return null
  const [{ el, side, val }] = found
  let style = STYLES.find(([re]) => re.test(val))?.[1]
  // השמות של Word הם לפי הצד העליון, ובתחתון ובימני הם הפוכים (io/export/docxdecor.js)
  if (/^thi/.test(style || '') && 'br'.includes(side)) style = style === 'thickthin' ? 'thinthick' : 'thickthin'
  if (!style) warnings.add('מסגרת הציורים של העמוד הומרה לקו כפול.')
  const display = attr(node, 'display')
  return {
    style: style || 'double',
    width: style ? (+(attr(el, 'sz') || 0) || 4) / 8 : 0.75,
    color: hexOf(attr(el, 'color'), BORDER.color),
    sides: found.map(f => f.side).join(''),
    shadow: found.every(f => /^(1|true|on)$/.test(attr(f.el, 'shadow') || '')),
    from: attr(node, 'offsetFrom') === 'page' ? 'page' : 'text',
    dist: { ...BORDER.dist, ...Object.fromEntries(found.map(f => [f.side, +(attr(f.el, 'space') || 0)])) },
    on: display === 'firstPage' ? 'first' : display === 'notFirstPage' ? 'notFirst' : 'all',
    hf: surround
  }
}

// ---------- מספרי שורות ----------
/** @param {Element | undefined} node w:lnNumType */
export function readLineNumbers(node) {
  const by = +(attr(node, 'countBy') || 0)
  // בלי countBy מספרים לא מוצגים
  if (!node || !by) return null
  return {
    mode: { continuous: 'cont', newSection: 'section' }[attr(node, 'restart') || ''] || 'page',
    start: +(attr(node, 'start') || 0) + 1,
    by,
    dist: mm(attr(node, 'distance') || 0)
  }
}

// ---------- סימן מים ----------
const styleOf = el =>
  Object.fromEntries(
    (el?.getAttribute('style') || '').split(';').flatMap(part => {
      const at = part.indexOf(':')
      return at > 0 ? [[part.slice(0, at).trim().toLowerCase(), part.slice(at + 1).trim()]] : []
    })
  )
const pt = v =>
  (({ in: 72, cm: 28.35, mm: 2.835, px: 0.75 })[/[a-z]*$/.exec(v || '')?.[0] || ''] || 1) * (parseFloat(v) || 0)
// ב־VML מותר גם שם של צבע ("silver", "black [3213]")
function vmlColor(value) {
  const name = (value || '').split(' ')[0]
  if (/^#[0-9a-f]{3}$/i.test(name)) return '#' + [...name.slice(1)].map(c => c + c).join('')
  if (!name || name.startsWith('#') || typeof document === 'undefined') return name
  const pen = document.createElement('canvas').getContext('2d')
  if (!pen) return ''
  pen.fillStyle = name
  return String(pen.fillStyle)
}
// "19661f" הוא מספר חלקי 65536
const fraction = v => (/f$/.test(v || '') ? parseFloat(v) / 65536 : parseFloat(v))

const VML = 'urn:schemas-microsoft-com:vml'
/** הצורות בכותרת עליונה שהן סימן מים: טקסט אמנותי מאחורי הטקסט, או תמונה ש־Word סימן בשם שלה
 * @param {Element | null} header @returns {Element[]} */
export const watermarkShapes = header =>
  [...(header?.getElementsByTagNameNS(VML, 'shape') || [])].filter(shape => {
    const named = /watermark/i.test(shape.getAttribute('id') || ''),
      part = name => shape.getElementsByTagNameNS(VML, name)[0]
    return part('textpath')?.getAttribute('string')
      ? named || styleOf(shape).position === 'absolute'
      : named && !!part('imagedata')
  })

/** סימן המים בחלק של כותרת עליונה @param {Element | null} header
 * @param {(rid: string) => Promise<{ src: string, w: number, h: number } | null>} picture */
async function markIn(header, picture) {
  const all = name => [...(header?.getElementsByTagNameNS('*', name) || [])]
  for (const shape of watermarkShapes(header)) {
    const css = styleOf(shape),
      path = [...shape.children].find(e => e.localName === 'textpath'),
      image = [...shape.children].find(e => e.localName === 'imagedata')
    if (path?.getAttribute('string')) {
      const font = styleOf(path),
        size = pt(font['font-size']),
        opacity = fraction([...shape.children].find(e => e.localName === 'fill')?.getAttribute('opacity') || '1')
      return {
        kind: 'text',
        text: path.getAttribute('string'),
        font: (font['font-family'] || '').replace(/["']/g, '').split(',')[0].trim(),
        size: size > 1 ? size : 0,
        color: vmlColor(shape.getAttribute('fillcolor') || 'silver'),
        soft: opacity < 0.9,
        slant: !!(parseFloat(css.rotation) % 180)
      }
    }
    if (image) {
      const got = await picture(image.getAttributeNS(R_NS, 'id') || image.getAttributeNS(O_NS, 'relid') || '')
      if (!got) continue
      return {
        ...{ kind: 'pic', ...got },
        scale: Math.round((pt(css.width) / (got.w * 0.75)) * 100),
        wash: fraction(image.getAttribute('gain') || '1') < 0.9
      }
    }
  }
  // תוכנות אחרות כותבות את סימן המים כתמונה של DrawingML
  for (const anchor of all('anchor')) {
    const name =
        all('docPr')
          .find(e => anchor.contains(e))
          ?.getAttribute('name') || '',
      blip = all('blip').find(e => anchor.contains(e))
    if (!/watermark/i.test(name) || !blip) continue
    const got = await picture(blip.getAttributeNS(R_NS, 'embed') || ''),
      extent = all('extent').find(e => anchor.contains(e))
    if (got)
      return {
        ...{ kind: 'pic', ...got },
        scale: Math.round((+(extent?.getAttribute('cx') || 0) / 9525 / got.w) * 100),
        wash: [...anchor.getElementsByTagNameNS('*', 'lum')].length > 0
      }
  }
  return null
}

/** החלק שאליו מפנה קשר, יחסית ל־word/ */
const targetOf = rel => {
  const to = (rel?.getAttribute('Target') || '').replace(/^\//, '')
  return to.startsWith('word/') ? to : 'word/' + to.replace(/^\.\//, '')
}
const relations = async (read, name) =>
  new Map([...((await read(name).catch(() => null))?.children || [])].map(r => [r.getAttribute('Id'), r]))

async function picture(bytes, path) {
  const src = imageData(bytes, path),
    got = src && (await ImageFigure.fromSrc(src, MARK_SIDE).catch(() => null))
  return got ? { src: got.src, w: got.natW, h: got.natH } : null
}
/** @param {any} read zipParts @param {Element[]} sects */
async function readWatermark(read, sects) {
  const refs = sects.flatMap(s => [...s.children].filter(e => word(e, 'headerReference')))
  if (!refs.length) return null
  const rels = await relations(read, 'word/_rels/document.xml.rels')
  for (const path of new Set(refs.map(r => targetOf(rels.get(r.getAttributeNS(R_NS, 'id')))))) {
    if (!read.has(path)) continue
    const own = await relations(read, path.replace(/([^/]+)$/, '_rels/$1.rels'))
    const mark = await markIn(await read(path), async rid => {
      const file = own.has(rid) ? targetOf(own.get(rid)) : ''
      return read.has(file) ? picture(await read(file, true), file) : null
    })
    if (mark) return mark
  }
  return null
}

/** @param {any} read @param {Element} main w:document @param {Element | null} settings
 * @param {{ add: (text: string) => void }} warnings
 * @returns {Promise<import('../../doc/pagedecor.js').Decor>} */
export async function readDecor(read, main, settings, warnings) {
  const sects = [...main.getElementsByTagNameNS(main.namespaceURI, 'sectPr')].filter(
      s => !word(/** @type {Element} */ (s.parentNode), 'sectPrChange')
    ),
    // ברושם ההגדרה היא של כל החיבור: לפי המקטע הראשון שיש בו
    first = name => sects.map(s => child(s, name)).find(Boolean),
    page = isOn(child(settings, 'displayBackgroundShape')) ? hexOf(attr(child(main, 'background'), 'color'), '') : ''
  return cleanDecor({
    mark: await readWatermark(read, sects).catch(() => null),
    border: readBorders(first('pgBorders'), !isOn(child(settings, 'bordersDoNotSurroundHeader')), warnings),
    color: page ? { c: page } : null,
    lines: readLineNumbers(first('lnNumType'))
  })
}

// ---------- קובץ שיצא מרושם וחזר מ־Word ----------
const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const parsed = xml =>
  xml
    ? new DOMParser().parseFromString(
        xml.replace(/^<[\w:]+/, tag => `${tag} xmlns:w="${W_NS}"`),
        'application/xml'
      ).documentElement
    : undefined
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/** ההגדרות שרושם שמר בקובץ, מעודכנות במה ששונה בינתיים ב־Word. חלק שלא שונה נשאר בדיוק כמו שנשמר, גם כשב־Word
 * יש לו רק קירוב (מסגרת מעוטרת, "להדפיס את הצבע")
 * @param {any} saved @param {import('../../doc/pagedecor.js').Decor} read @returns {import('../../doc/pagedecor.js').Decor} */
export function mergeDecor(saved, read) {
  const was = cleanDecor(saved),
    quiet = { add() {} },
    { border, lines, color, mark } = was,
    surround = !(border?.from === 'text' && !border.hf),
    inWord = cleanDecor({
      border: readBorders(parsed(bordersXml(border)), surround, quiet),
      lines: readLineNumbers(parsed(lineNumbersXml(lines)))
    }),
    keep = {
      border: same(inWord.border, read.border),
      lines: same(inWord.lines, read.lines),
      color: color?.c === read.color?.c,
      mark:
        mark?.kind === 'pic' && read.mark?.kind === 'pic'
          ? mark.src === read.mark.src && mark.wash === read.mark.wash
          : same(mark, read.mark)
    }
  return {
    border: keep.border ? border : read.border,
    lines: keep.lines ? lines : read.lines,
    color: keep.color ? color : read.color,
    mark: keep.mark ? mark : read.mark
  }
}
