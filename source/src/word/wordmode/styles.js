// @ts-check
// סגנונות חדשים/מעודכנים ל־styles.xml. בסגנון שעודכן נכתב רק מה שהשתנה, וכל השאר (רמת מתאר, מספור, שמירה עם
// הפסקה הבאה, גופן לועזי…) נשאר כמו שהיה בקובץ
import { X } from '../../io/export/xmlesc.js' // ישירות מהמקור – בלי ייבוא מעגלי עם write.js
import { elementText, withoutElement } from '../../io/docx/xmltext.js'
import { frameXml } from '../../io/export/docxframe.js'
import { isOpen } from '../../doc/spacing.js'
import { edgesOf, edgesXml, formatEdges } from '../../doc/paraborders.js'

// הסדר שבו Word דורש את התגיות (CT_PPr, CT_RPr)
export const P_ORDER =
  'keepNext keepLines pageBreakBefore framePr widowControl numPr suppressLineNumbers pBdr shd tabs suppressAutoHyphens kinsoku wordWrap overflowPunct topLinePunct autoSpaceDE autoSpaceDN bidi adjustRightInd snapToGrid spacing ind contextualSpacing mirrorIndents suppressOverlap jc textDirection textAlignment textboxTightWrap outlineLvl pPrChange'.split(
    ' '
  )
export const R_ORDER =
  'rStyle rFonts b bCs i iCs caps smallCaps strike dstrike outline shadow emboss imprint noProof snapToGrid vanish webHidden color spacing w kern position sz szCs highlight u effect bdr shd fitText vertAlign rtl cs em lang eastAsianLayout specVanish oMath rPrChange'.split(
    ' '
  )

/** התגיות הישירות שבתוך pPr או rPr, לפי השם @param {string} inner @returns {Map<string, string>} */
export function parts(inner) {
  const out = new Map()
  let depth = 0,
    start = 0,
    name = ''
  for (const m of inner.matchAll(/<(\/?)([\w:]+)[^>]*?(\/?)>/g)) {
    if (!m[1] && !depth) {
      start = m.index
      name = m[2].replace(/^\w+:/, '')
    }
    if (m[1]) depth--
    else if (!m[3]) depth++
    if (!depth) out.set(name, inner.slice(start, m.index + m[0].length))
  }
  return out
}
export const inOrder = (map, order) =>
  [...map]
    .sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
    .map(([, xml]) => xml)
    .join('')
/** תכולת pPr או rPr של הסגנון עצמו @param {string} style @param {string} tag */
export const innerOf = (style, tag) => elementText(style, 'w:' + tag).replace(/^<[^>]*>|<[^<]*>$/g, '')
const val = (xml, name = 'val') => new RegExp(`w:${name}="([^"]*)"`).exec(xml || '')?.[1]
const isOn = xml => !!xml && !['0', 'false', 'off', 'none'].includes(val(xml) || '')

/** @param {any} st @param {Map<string, string>} p @param {boolean} isNew */
function paragraphProps(st, p, isNew) {
  const put = (name, xml) => (xml ? p.set(name, xml) : p.delete(name))
  // סגנון שהיה בקובץ בלי כיוון נשאר כך: אחרת כל הפסקאות שלו היו מתהפכות
  if (isNew && !p.has('bidi')) p.set('bidi', '<w:bidi/>')
  const sp = []
  // מה שהסגנון לא קבע בעצמו ולא השתנה לא נכתב: בתוך טבלה הוא לפי סגנון הטבלה
  const open = name => !isNew && isOpen(st, name)
  if (st.spaceBefore != null && !open('before')) sp.push(`w:before="${Math.round(st.spaceBefore * 20)}"`)
  if (st.spaceAfter != null && !open('after')) sp.push(`w:after="${Math.round(st.spaceAfter * 20)}"`)
  if (st.lineExact) sp.push(`w:line="${Math.round(st.lineExact * 20)}" w:lineRule="exact"`)
  else if (st.lh && !open('line')) sp.push(`w:line="${Math.round((st.lh / 1.2) * 240)}" w:lineRule="auto"`)
  put('spacing', sp.length && `<w:spacing ${sp.join(' ')}/>`)
  const size = st.size || 11,
    tw = em => Math.round(em * size * 20)
  put(
    'ind',
    (st.indent || st.indentEnd || st.firstIndent) &&
      `<w:ind${st.indent ? ` w:left="${tw(st.indent)}"` : ''}${st.indentEnd ? ` w:right="${tw(st.indentEnd)}"` : ''}${st.firstIndent > 0 ? ` w:firstLine="${tw(st.firstIndent)}"` : st.firstIndent < 0 ? ` w:hanging="${tw(-st.firstIndent)}"` : ''}/>`
  )
  if (st.ctxSpace || st.ctx) put('contextualSpacing', '<w:contextualSpacing/>')
  // הסגנון נכתב מימין לשמאל, ושם left הוא תחילת השורה (כמו בקריאה – alignOf ב־wordimport.js)
  const jc = { justify: 'both', center: 'center', right: 'left', left: 'right' }[st.align]
  if (jc) put('jc', `<w:jc w:val="${jc}"/>`)
  // גבולות, הצללה וטאבים נכתבים רק כשנקבעו ברושם: בקריאה סוגי קו נדירים מוצגים בקירוב
  if (st.wordFrame?.border) put('pBdr', edgesXml(formatEdges(edgesOf({}, st)) || 'none'))
  if (st.wordFrame?.shade)
    put(
      'shd',
      /^#[0-9a-f]{6}$/i.test(st.bg || '') &&
        `<w:shd w:val="clear" w:color="auto" w:fill="${st.bg.slice(1).toUpperCase()}"/>`
    )
  if (st.wordNew && st.outline != null) put('outlineLvl', `<w:outlineLvl w:val="${st.outline}"/>`)
  if (st.tabs) put('tabs', frameXml({ tabs: st.tabs }, null))
}

/** מה שכבר כתוב כך בקובץ נשאר בלשונו, וגם מה שבא מהערכה @param {any} st @param {Map<string, string>} r
 * @param {{ font: string, color: string }} [link] */
function runProps(st, r, link) {
  if (st.font && st.font !== link?.font && val(r.get('rFonts'), 'cs') !== X(st.font))
    r.set('rFonts', `<w:rFonts w:ascii="${X(st.font)}" w:hAnsi="${X(st.font)}" w:cs="${X(st.font)}"/>`)
  const half = Math.round(st.size * 2)
  if (st.size && val(r.get('szCs')) !== String(half))
    r.set('sz', `<w:sz w:val="${half}"/>`).set('szCs', `<w:szCs w:val="${half}"/>`)
  for (const [key, tag] of [
    ['bold', 'b'],
    ['italic', 'i']
  ]) {
    if (!!st[key] === isOn(r.get(tag + 'Cs') || r.get(tag))) continue
    const off = st[key] ? '' : ' w:val="0"'
    r.set(tag, `<w:${tag}${off}/>`).set(tag + 'Cs', `<w:${tag}Cs${off}/>`)
  }
  if (st.underline && !isOn(r.get('u'))) r.set('u', '<w:u w:val="single"/>')
  const linked = !!st.color && st.color === link?.color
  if (
    !linked &&
    /^#[0-9a-f]{6}$/i.test(st.color || '') &&
    val(r.get('color'))?.toLowerCase() !== st.color.slice(1).toLowerCase()
  )
    r.set('color', `<w:color w:val="${st.color.slice(1).toUpperCase()}"/>`)
}

/** @param {any} st @param {string} [old] הסגנון כמו שהוא בקובץ @param {{ font: string, color: string }} [link] מה שבא מהערכה */
function stylePropsXml(st, old = '', link) {
  const p = parts(innerOf(old, 'pPr')),
    r = parts(innerOf(withoutElement(old, 'w:pPr'), 'rPr'))
  paragraphProps(st, p, !old)
  runProps(st, r, link)
  return `<w:pPr>${inOrder(p, P_ORDER)}</w:pPr>` + (r.size ? `<w:rPr>${inOrder(r, R_ORDER)}</w:rPr>` : '')
}
/** @param {string} xml @param {any} para @param {((id: string) => { font: string, color: string }) | null} [links] (docLook.js styleLinks) */
export function patchWordStyles(xml, para, links = null) {
  let out = xml
  const add = []
  for (const st of Object.values(para || {})) {
    if (!st?.word || (!st.wordNew && !st.wordDirty)) continue
    const re = new RegExp(
      `<w:style\\b[^>]*\\bw:styleId="${st.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>[\\s\\S]*?</w:style>`
    )
    const m = re.exec(out)
    if (m) {
      if (!st.wordDirty) continue
      let blk = withoutElement(withoutElement(m[0], 'w:pPr'), 'w:rPr')
      blk = blk.replace('</w:style>', stylePropsXml(st, m[0], links?.(st.word)) + '</w:style>')
      // לסגנון שנוצר ברושם וכבר נשמר בקובץ אפשר לשנות את השם
      if (st.wordNew) blk = blk.replace(/<w:name w:val="[^"]*"\/>/, () => `<w:name w:val="${X(st.name || st.word)}"/>`)
      out = out.slice(0, m.index) + blk + out.slice(m.index + m[0].length)
    } else {
      add.push(
        `<w:style w:type="paragraph" w:customStyle="1" w:styleId="${X(st.word)}"><w:name w:val="${X(st.name || st.word)}"/>${st.basedOn ? `<w:basedOn w:val="${X(st.basedOn)}"/>` : ''}<w:next w:val="${X(st.word)}"/><w:qFormat/>${stylePropsXml(st)}</w:style>`
      )
    }
  }
  if (add.length) out = out.replace('</w:styles>', add.join('') + '</w:styles>')
  return out
}

/** הגודל שסגנון קובע לטקסט, גם דרך הסגנונות שהוא מבוסס עליהם @param {string | null} xml styles.xml @param {string} id
 * @returns {number} בנקודות, או 0 כשאינו כתוב */
export function styleSize(xml, id) {
  const seen = new Set()
  while (xml && id && !seen.has(id)) {
    seen.add(id)
    const at = xml.indexOf(`w:styleId="${id}"`),
      style = at < 0 ? '' : xml.slice(at, xml.indexOf('</w:style>', at)),
      size = /<w:szCs\b[^>]*\bw:val="(\d+)"/.exec(style) || /<w:sz\b[^>]*\bw:val="(\d+)"/.exec(style)
    if (size) return +size[1] / 2
    id = /<w:basedOn\b[^>]*\bw:val="([^"]*)"/.exec(style)?.[1] || ''
  }
  return 0
}
