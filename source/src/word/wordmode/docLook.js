// @ts-check
// המראה של מסמך Word כולו: צבעי הערכה, גופני הערכה וריווח הפסקאות. ב־Word כל אחד מהם יושב במקום אחד בקובץ (theme1.xml, או
// ברירות המחדל שב־styles.xml), ומה שמפנה אליו משתנה יחד איתו. הבחירה נשמרת ב־meta.word.look, ולכן ביטול מחזיר את הקובץ כמו שהיה.
import { strToU8 } from 'fflate'
import { X } from '../../io/export/xmlesc.js'
import { lightness } from '../../io/shapes/colors.js'
import { withoutElement } from '../../io/docx/xmltext.js'
import { P_ORDER, innerOf, inOrder, parts } from './styles.js'

export const THEME = 'word/theme/theme1.xml',
  STYLES = 'word/styles.xml'

/** @typedef {{ colors?: { id: string, name: string, slots: Record<string, string> }, fonts?: { heading: string, body: string },
 *   spacing?: { id: string, after: number, line: number } }} DocLook spacing – רווח אחרי פסקה בנקודות, ומכפיל השורה של Word */

// ---------- הערכה ----------
const block = name => new RegExp(`<(\\w+:)?${name}\\b[^>]*>[\\s\\S]*?</\\1?${name}>`)
const SLOT = /<(\w+:)?(dk1|lt1|dk2|lt2|accent[1-6]|hlink|folHlink)>([\s\S]*?)<\/\1?\2>/g

/** הצבעים שבערכה @param {string | null} theme @returns {Record<string, string>} */
export function slotsOf(theme) {
  /** @type {Record<string, string>} */
  const out = {}
  for (const [, , name, inner] of (block('clrScheme').exec(theme || '')?.[0] || '').matchAll(SLOT)) {
    const hex = /\blastClr="([\da-f]{6})"/i.exec(inner) || /\bval="([\da-f]{6})"/i.exec(inner)
    if (hex) out[name] = hex[1].toUpperCase()
  }
  return out
}

const named = (xml, name) => xml.replace(/^<[^>]*>/, tag => tag.replace(/\bname="[^"]*"/, () => `name="${X(name)}"`))
/** גופן אחד בערכה. panose שייך לגופן הקודם @param {string} xml @param {string} tag @param {string} font */
function typeface(xml, tag, font) {
  const re = new RegExp(`<(\\w+:)?${tag}\\b[^>]*?(?:/>|></\\1?${tag}>)`)
  return xml.replace(re, (_, prefix = '') => `<${prefix}${tag} typeface="${X(font)}"/>`)
}

/** @param {string} theme @param {DocLook} look */
export function patchTheme(theme, { colors, fonts }) {
  let out = theme
  if (colors)
    out = out.replace(block('clrScheme'), xml =>
      named(xml, colors.name).replace(SLOT, (old, prefix = '', slot) =>
        colors.slots[slot]
          ? `<${prefix}${slot}><${prefix}srgbClr val="${colors.slots[slot]}"/></${prefix}${slot}>`
          : old
      )
    )
  if (fonts)
    out = out.replace(block('fontScheme'), xml => {
      const { heading, body } = fonts
      let made = named(xml, heading === body ? body : `${heading} - ${body}`)
      for (const [kind, font] of [
        ['majorFont', heading],
        ['minorFont', body]
      ])
        made = made.replace(block(kind), part => typeface(typeface(part, 'latin', font), 'cs', font))
      return made
    })
  return out
}

// ---------- צבע לפי הערכה ----------
const SLOTS = {
  ...{ dark1: 'dk1', light1: 'lt1', dark2: 'dk2', light2: 'lt2', hyperlink: 'hlink', followedHyperlink: 'folHlink' },
  ...{ text1: 'dk1', background1: 'lt1', text2: 'dk2', background2: 'lt2' }
}
const attrIn = (tag, name) => new RegExp(`\\bw:${name}="([^"]*)"`).exec(tag)?.[1] || ''

/** ההפניה לערכה: שם, הבהרה והכהיה. '' – הצבע אינו מהערכה
 * @param {(name: string) => string | null | undefined} get תכונה של התגית @param {'Color' | 'Fill'} [kind] */
export function refOf(get, kind = 'Color') {
  const [name, tint, shade] = kind === 'Fill' ? ['Fill', 'FillTint', 'FillShade'] : ['Color', 'Tint', 'Shade'],
    slot = get('theme' + name)
  return slot && slot !== 'none' ? [slot, get('theme' + tint) || '', get('theme' + shade) || ''].join('/') : ''
}
/** @param {string} tag @param {'Color' | 'Fill'} [kind] */
const refIn = (tag, kind) => refOf(name => attrIn(tag, name), kind)
/** התכונות של הפניה, לכתיבה @param {string} ref */
export function refAttrs(ref) {
  const [slot, tint, shade] = ref.split('/')
  return ` w:themeColor="${X(slot)}"${tint ? ` w:themeTint="${X(tint)}"` : ''}${shade ? ` w:themeShade="${X(shade)}"` : ''}`
}
const slotOf = ref => {
  const name = ref.split('/')[0]
  return SLOTS[/** @type {keyof typeof SLOTS} */ (name)] || name
}
/** הצבע שההפניה נותנת, באותיות גדולות ובלי #; '' – אין צבע כזה בערכה
 * @param {string} ref @param {Record<string, string>} slots */
export function colorOf(ref, slots) {
  const hex = slots[slotOf(ref)],
    [, tint, shade] = ref.split('/').map(v => parseInt(v, 16) / 255)
  if (!hex) return ''
  if (shade >= 0) return lightness(hex, shade, 0)
  return tint >= 0 ? lightness(hex, tint, 1 - tint) : hex
}
/** הצבע אחרי החלפת הערכה, או null כשהצבע הזה בערכה לא הוחלף @param {string} ref
 * @param {Record<string, string>} was @param {Record<string, string>} now */
export const movedColor = (ref, was, now) =>
  ref && now[slotOf(ref)] && was[slotOf(ref)] !== now[slotOf(ref)] ? colorOf(ref, now) : null

const THEMED = /<w:(\w+)\b[^>]*\bw:theme(?:Color|Fill)="[^>]*>/g
/** הצבעים שרשומים ליד ההפניות לערכה. Word כותב אותם מחדש כשהערכה משתנה, ומי שלא קורא את הערכה מציג אותם
 * @param {string} xml @param {Record<string, string>} was @param {Record<string, string>} now */
export const paint = (xml, was, now) =>
  xml.replace(THEMED, (tag, name) => {
    const put = (out, attr, color) =>
      color ? out.replace(new RegExp(`\\bw:${attr}="[\\da-fA-F]{6}"`), `w:${attr}="${color}"`) : out
    return put(
      put(tag, name === 'color' ? 'val' : 'color', movedColor(refIn(tag), was, now)),
      'fill',
      movedColor(refIn(tag, 'Fill'), was, now)
    )
  })

// ---------- ריווח הפסקאות ----------
const openTag = (xml, name) =>
  xml.replace(new RegExp(`<w:${name}\\b([^>]*?)\\s*/>`), (_, attrs) => `<w:${name}${attrs}></w:${name}>`)
/** הריווח שבברירות המחדל של המסמך. סגנון שקובע ריווח בעצמו נשאר שלו, כמו ב־Word
 * @param {string} styles @param {{ after: number, line: number }} spacing */
export function patchSpacing(styles, { after, line }) {
  let xml = openTag(styles, 'docDefaults')
  if (!/<w:docDefaults\b/.test(xml))
    xml = xml.replace(/<w:styles\b[^>]*>/, root => root + '<w:docDefaults></w:docDefaults>')
  xml = openTag(xml, 'pPrDefault')
  if (!/<w:pPrDefault\b/.test(xml))
    xml = xml.replace('</w:docDefaults>', '<w:pPrDefault></w:pPrDefault></w:docDefaults>')
  return xml.replace(/(<w:pPrDefault\b[^>]*>)([\s\S]*?)(<\/w:pPrDefault>)/, (_, open, inner, close) => {
    const [, pPr = '<w:pPr>', own = ''] = /^\s*(<w:pPr\b[^>/]*>)([\s\S]*)<\/w:pPr>\s*$/.exec(inner) || [],
      props = parts(own),
      before = /\bw:before=/.test(props.get('spacing') || '') ? ' w:before="0"' : ''
    props.set(
      'spacing',
      `<w:spacing${before} w:after="${Math.round(after * 20)}" w:line="${Math.round(line * 240)}" w:lineRule="auto"/>`
    )
    return open + pPr + inOrder(props, P_ORDER) + '</w:pPr>' + close
  })
}

// ---------- בשמירה ----------
/** הערכה והסגנונות עם הבחירה. צריך להיות לפני כל כתיבה אחרת של הסגנונות
 * @param {{ files: Record<string, Uint8Array>, text: (name: string) => string | null, meta: any }} o files משתנה במקום */
export function patchDocLook({ files, text, meta }) {
  /** @type {DocLook} */
  const look = meta.word.look || {},
    theme = text(THEME),
    was = slotsOf(theme)
  if (theme && (look.colors || look.fonts)) files[THEME] = strToU8(patchTheme(theme, look))
  const now = slotsOf(text(THEME)),
    styles = text(STYLES)
  const made = styles && lookStyles(styles, look, was, now)
  if (made && made !== styles) files[STYLES] = strToU8(made)
  return {
    was,
    now,
    /** הסימן עוד מראה את מה שההפניה שלו נותנת. סימן שהודבק ממסמך אחר נכתב כצבע רגיל @param {any} mark */
    follows(mark) {
      const { ref, family, color } = mark.attrs
      if (!ref) return false
      return family == null ? near(colorOf(ref, now), color) : fontOf(text(THEME), ref) === family
    },
    /** בסוף: שאר חלקי הקובץ */
    finish() {
      if (!look.colors) return
      for (const name of Object.keys(files))
        if (/^word\/(?!styles\.xml|theme\/)[^/]+\.xml$/.test(name)) {
          const xml = text(name),
            painted = xml && paint(xml, was, now)
          if (painted && painted !== xml) files[name] = strToU8(painted)
        }
    }
  }
}
/** @param {string} styles @param {DocLook} look @param {Record<string, string>} was @param {Record<string, string>} now */
export const lookStyles = (styles, look, was, now) => {
  const spaced = look.spacing ? patchSpacing(styles, look.spacing) : styles
  return look.colors ? paint(spaced, was, now) : spaced
}
// Word מעגל את הצבע קצת אחרת
const near = (a, b) =>
  a.length === 6 &&
  [0, 2, 4].every(i => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i + 1, i + 3), 16)) < 3)

/** הגופן שבערכה, להפניה כמו minorBidi @param {string | null} theme @param {string} ref */
export function fontOf(theme, ref) {
  const part = block(/^major/.test(ref) ? 'majorFont' : 'minorFont').exec(theme || '')?.[0] || '',
    face = re => re.exec(part)?.[1] || ''
  if (!/Bidi$/.test(ref)) return face(/<(?:\w+:)?latin\b[^>]*\btypeface="([^"]*)"/)
  return (
    face(/<(?:\w+:)?cs\b[^>]*\btypeface="([^"]*)"/) ||
    face(/<(?:\w+:)?font\b(?=[^>]*\bscript="Hebr")[^>]*\btypeface="([^"]*)"/)
  )
}

/** הגופן והצבע שסגנון מקבל מהערכה, בעצמו או מהסגנון שהוא מבוסס עליו; '' – לא מהערכה. סגנון שנערך ברושם ממשיך לפיהם
 * @param {string} styles @param {string | null} theme @returns {(id: string) => { font: string, color: string }} */
export function styleLinks(styles, theme) {
  const slots = slotsOf(theme),
    xmlOf = id =>
      new RegExp(
        `<w:style\\b[^>]*\\bw:styleId="${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[\\s\\S]*?</w:style>`
      ).exec(styles)?.[0]
  return id => {
    let font, color
    const look = xml => {
      const props = parts(innerOf(withoutElement(xml, 'w:pPr'), 'rPr')),
        fonts = props.get('rFonts') || '',
        ink = props.get('color') || '',
        ref = attrIn(fonts, 'cstheme')
      if (ref || attrIn(fonts, 'cs')) font ??= ref ? fontOf(theme, ref) : ''
      if (ink) color ??= refIn(ink) && '#' + (attrIn(ink, 'val') || colorOf(refIn(ink), slots)).toLowerCase()
    }
    const seen = new Set()
    for (
      let at = id, xml;
      !seen.has(at) && (xml = xmlOf(at));
      at = /<w:basedOn\b[^>]*w:val="([^"]*)"/.exec(xml)?.[1] || ''
    ) {
      seen.add(at)
      look(xml)
    }
    look(/<w:rPrDefault\b[^>]*>[\s\S]*?<\/w:rPrDefault>/.exec(styles)?.[0] || '')
    return { font: font || '', color: color || '' }
  }
}

/** הרקע שהתא היה מקבל מהקובץ עם הערכה של עכשיו @param {any} row השורה כמו שנקראה @param {number} i
 * @param {Record<string, string>} was @param {Record<string, string>} now */
export function cellFill(row, i, was, now) {
  const shade = /<w:shd\b[^>]*>/.exec((row.cells[i] || '').split('<w:tcPrChange', 1)[0])?.[0] || '',
    moved = movedColor(refIn(shade, 'Fill'), was, now)
  return moved && /\bw:fill="[\da-f]{6}"/i.test(shade) ? '#' + moved : row.fills?.[i]
}
/** הטבלה כמו שנקראה, עם הצבעים של עכשיו: תא שצבעו בא מהערכה לא נחשב לתא שנערך
 * @param {any} source @param {Record<string, string>} was @param {Record<string, string>} now */
export const tableNow = (source, was, now) =>
  source && {
    ...source,
    rows: source.rows.map(row =>
      row.fills ? { ...row, fills: row.fills.map((_, i) => cellFill(row, i, was, now)) } : row
    )
  }
