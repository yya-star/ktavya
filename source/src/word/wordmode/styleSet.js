// @ts-check
// ערכת סגנונות (doc/stylesets.js) ב־styles.xml של מסמך Word. הטקסט הרגיל נכתב בברירות המחדל של המסמך, כמו ב־Word, ולכן מגיע
// לכל סגנון שלא קובע אחרת; הכותרות, הציטוט והערות השוליים – בסגנונות שלהם, לפי השם הקבוע של Word. מה שאינו מראה
// (רמת מתאר, מספור, טאבים, שמירה עם הפסקה הבאה) נשאר כמו בקובץ, וסגנון שאין בקובץ לא נוסף
import { X } from '../../io/export/xmlesc.js'
import { withoutElement } from '../../io/docx/xmltext.js'
import { HEADING_LH } from '../../doc/docstyles.js'
import { edgesOf, edgesXml, formatEdges } from '../../doc/paraborders.js'
import { P_ORDER, R_ORDER, innerOf, inOrder, parts } from './styles.js'

/** @typedef {{ id: string, name: string, fields: Record<string, any>, fonts?: boolean, colors?: boolean }} WordSet
 *   fields – בלי ערכים ריקים; fonts, colors – אחרי הערכה נבחרו גופני ערכה או צבעי ערכה, והיא הולכת לפיהם */

const STYLE = /<w:style\b[^>]*>[\s\S]*?<\/w:style>/g
const val = (xml, name = 'val') => new RegExp(`\\bw:${name}="([^"]*)"`).exec(xml || '')?.[1] || ''
const tagIn = (xml, name) => new RegExp(`<w:${name}\\b[^>]*>`).exec(xml)?.[0] || ''
const twips = pt => Math.round(pt * 20)

/** הכותרת 5 ומטה נראות כמו הרביעית, כי בערכה יש ארבע @param {string} name @returns {string} */
function pathOf(name) {
  const level = /^heading ([1-9])$/i.exec(name)?.[1]
  if (level) return 'heading.' + Math.min(4, +level)
  return { quote: 'para.source', 'footnote text': 'para.note', 'endnote text': 'para.note' }[name.toLowerCase()] || ''
}
/** סוג הסגנון, השם שלו, וממה הוא @param {string} xml */
const about = xml => ({
  type: val(xml.slice(0, xml.indexOf('>')), 'type'),
  id: val(xml.slice(0, xml.indexOf('>')), 'styleId'),
  normal: /^<w:style\b[^>]*\bw:default="(?:1|true|on)"/.test(xml),
  name: val(tagIn(xml, 'name')),
  link: val(tagIn(xml, 'link'))
})
/** הסגנונות שהערכה קובעת: המזהה לפי השדות @param {string} styles @returns {Record<string, string>} */
export function setStyles(styles) {
  /** @type {Record<string, string>} */
  const out = {}
  for (const [xml] of styles.matchAll(STYLE)) {
    const { type, id, normal, name } = about(xml)
    if (type !== 'paragraph') continue
    const path = normal ? 'para.body' : pathOf(name)
    if (path) out[path] ??= id
  }
  return out
}

// הצבעים של הערכות המוכנות הם גוונים של ההדגשה הראשונה בערכת הנושא של Word
const ACCENT = {
  '#1f4e79': ['accent1', 'Shade', '80'],
  '#2e75b6': ['accent1', 'Shade', 'BF'],
  '#deebf7': ['accent1', 'Tint', '33']
}
/** @param {string} color @param {WordSet} set @param {'Color' | 'Fill'} kind */
function themed(color, set, kind) {
  const [slot, tone, by] = (set.colors && ACCENT[/** @type {keyof typeof ACCENT} */ (color)]) || []
  if (!slot) return ''
  const name = kind === 'Fill' ? 'Fill' : ''
  return ` w:theme${kind}="${slot}" w:theme${name}${tone}="${by}"`
}
const hex = color => (/^#[0-9a-f]{6}$/i.test(color || '') ? color.slice(1).toUpperCase() : '')

/** הגופן ללועזית ולעברית; גופן של שפות אחרות נשאר @param {string} old @param {string} font @param {string} kind '' – לא לפי הערכה */
function fontsXml(old, font, kind) {
  const kept = [...old.matchAll(/\sw:eastAsia(?:Theme)?="[^"]*"/g)].join(''),
    own = kind
      ? ` w:asciiTheme="${kind}HAnsi" w:hAnsiTheme="${kind}HAnsi" w:cstheme="${kind}Bidi"`
      : ` w:ascii="${X(font)}" w:hAnsi="${X(font)}" w:cs="${X(font)}"`
  return `<w:rFonts${own}${kept}/>`
}
/** @param {Map<string, string>} r @param {Record<string, any>} look @param {WordSet} set @param {boolean} heading */
function typeProps(r, look, set, heading) {
  if (look.font)
    r.set('rFonts', fontsXml(r.get('rFonts') || '', look.font, set.fonts ? (heading ? 'major' : 'minor') : ''))
  if (look.size) {
    const half = Math.round(look.size * 2)
    r.set('sz', `<w:sz w:val="${half}"/>`).set('szCs', `<w:szCs w:val="${half}"/>`)
  }
}
/** @param {Map<string, string>} r @param {Record<string, any>} look @param {WordSet} set @param {boolean} [bold] */
function inkProps(r, look, set, bold = false) {
  for (const [on, tag] of /** @type {[any, string][]} */ ([
    [look.bold ?? bold, 'b'],
    [look.italic, 'i']
  ])) {
    const off = on ? '' : ' w:val="0"'
    r.set(tag, `<w:${tag}${off}/>`).set(tag + 'Cs', `<w:${tag}Cs${off}/>`)
  }
  r.set('u', `<w:u w:val="${look.underline ? 'single' : 'none'}"/>`)
  r.set('color', `<w:color w:val="${hex(look.color) || 'auto'}"${themed(look.color, set, 'Color')}/>`)
  for (const name of ['caps', 'smallCaps', 'shd', 'bdr', 'highlight']) r.delete(name)
}

/** צורת הכותרת, כשיש לה מקבילה בגבולות של Word @param {Record<string, any>} look */
function frameOf(look) {
  if (look.edges || look.border) return formatEdges(edgesOf(look))
  if (look.deco === 'underline') return `bottom=double,0.75,${look.color || '#444444'},2`
  return ''
}
/** @param {Map<string, string>} p @param {Record<string, any>} look @param {WordSet} set @param {number} single ריווח השורות
 * שב־Word הוא "בודד" @param {{ before: number, after: number }} usual */
function paraProps(p, look, set, single, usual) {
  const line = Math.round(((look.lh || single) / single) * 240)
  p.set(
    'spacing',
    `<w:spacing w:before="${twips(look.spaceBefore ?? usual.before)}" w:after="${twips(look.spaceAfter ?? usual.after)}" w:line="${line}" w:lineRule="auto"/>`
  )
  p.delete('contextualSpacing')
  // left ב־Word הוא תחילת השורה, גם בפסקה מימין לשמאל
  const jc = { justify: 'both', center: 'center', right: 'left', left: 'right' }[look.align]
  if (jc) p.set('jc', `<w:jc w:val="${jc}"/>`)
  const edges = frameOf(look)
  if (edges) p.set('pBdr', edgesXml(edges))
  else p.delete('pBdr')
  const fill = hex(look.shade)
  if (fill) p.set('shd', `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"${themed(look.shade, set, 'Fill')}/>`)
  else p.delete('shd')
}

/** @param {string} xml סגנון שלם @param {(p: Map<string, string>, r: Map<string, string>) => void} change */
function editStyle(xml, change) {
  const p = parts(innerOf(xml, 'pPr')),
    r = parts(innerOf(withoutElement(xml, 'w:pPr'), 'rPr'))
  change(p, r)
  const body =
    (p.size ? `<w:pPr>${inOrder(p, P_ORDER)}</w:pPr>` : '') + (r.size ? `<w:rPr>${inOrder(r, R_ORDER)}</w:rPr>` : '')
  const rest = withoutElement(withoutElement(xml, 'w:pPr'), 'w:rPr')
  // בסגנון טבלה באים אחריהם עוד חלקים, אבל כאן רק סגנונות של פסקה ותו
  return rest.replace(/<\/w:style>$/, () => body + '</w:style>')
}

/** @param {string} styles styles.xml @param {WordSet} set @param {(styles: string, tag: 'pPr' | 'rPr',
 * change: (props: Map<string, string>) => void, order: string[]) => string} patchDefaults */
export function patchStyleSet(styles, set, patchDefaults) {
  const lookAt = path =>
    /** @type {Record<string, any>} */ (
      Object.fromEntries(
        Object.entries(set.fields)
          .filter(([key]) => key.startsWith(path + '.'))
          .map(([key, value]) => [key.slice(path.length + 1), value])
      )
    )
  const body = lookAt('para.body')
  let xml = patchDefaults(styles, 'rPr', r => typeProps(r, body, set, false), R_ORDER)
  xml = patchDefaults(
    xml,
    'pPr',
    p => {
      const all = new Map()
      paraProps(all, body, set, 1.2, { before: 0, after: 0 })
      p.set('spacing', all.get('spacing'))
    },
    P_ORDER
  )
  /** סגנון התו שמקושר לכותרת נראה כמוה @type {Map<string, string>} */
  const links = new Map()
  for (const [style] of xml.matchAll(STYLE)) {
    const { type, name, link } = about(style)
    if (type === 'paragraph' && link && pathOf(name)) links.set(link, pathOf(name))
  }
  return xml.replace(STYLE, style => {
    const { type, id, normal, name } = about(style)
    if (type === 'paragraph' && normal)
      return editStyle(style, (p, r) => {
        for (const tag of ['rFonts', 'sz', 'szCs', 'b', 'bCs', 'i', 'iCs', 'u', 'color', 'caps', 'smallCaps', 'shd'])
          r.delete(tag)
        for (const tag of ['spacing', 'contextualSpacing', 'pBdr', 'shd']) p.delete(tag)
        // כאן ולא בברירות המחדל: סגנון שאינו מבוסס על הרגיל לא נעשה מודגש או צבעוני
        if (body.bold || body.italic || body.underline || body.color) inkProps(r, body, set)
      })
    const path = type === 'paragraph' ? pathOf(name) : type === 'character' ? links.get(id) : ''
    if (!path) return style
    const look = lookAt(path),
      heading = path.startsWith('heading')
    return editStyle(style, (p, r) => {
      typeProps(r, look, set, heading)
      inkProps(r, look, set, heading)
      if (type !== 'paragraph') return
      paraProps(p, look, set, heading ? HEADING_LH : 1.2, heading ? { before: 12, after: 6 } : { before: 0, after: 0 })
      if (path !== 'para.source') return
      const em = look.size * 20
      p.set(
        'ind',
        `<w:ind w:left="${Math.round((look.indent || 0) * em)}" w:right="${Math.round((look.indentEnd || 0) * em)}"/>`
      )
    })
  })
}

/** המראה של סגנון Word (word/wordimport.js toKtavya) כשדות של ערכה @param {any} st @param {boolean} heading */
export function setLookOf(st, heading) {
  const line = st.lineExact ? st.lineExact / st.size : st.lh || 1.2,
    lh = Math.round((heading ? (line / 1.2) * HEADING_LH : line) * 1000) / 1000
  const out = {
    ...{ font: st.font, size: st.size, bold: heading ? !!st.bold : st.bold || null, italic: st.italic || null },
    ...{ underline: st.underline || null, color: hex(st.color) ? st.color.toLowerCase() : null, align: st.align, lh },
    ...{ spaceBefore: st.spaceBefore || 0, spaceAfter: st.spaceAfter || 0 },
    edges: formatEdges(edgesOf({}, { ...st, word: st.word || 'x' })),
    shade: hex(st.bg) ? st.bg : null,
    ...(heading ? { deco: 'plain' } : { indent: st.indent || null, indentEnd: st.indentEnd || null })
  }
  return Object.fromEntries(Object.entries(out).filter(([, value]) => value != null))
}
