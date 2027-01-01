// @ts-check
// עיצוב של תווים ושל פסקאות: משינויי העיצוב של הקובץ הישן (sprm) ל־XML של ‎.docx
import { xml } from './bytes.js'

/** @typedef {import('./sprm.js').Sprm} Sprm */

const INK =
  '000000 0000FF 00FFFF 00FF00 FF00FF FF0000 FFFF00 FFFFFF 000080 008080 008000 800080 800000 808000 808080 C0C0C0'.split(
    ' '
  )
const MARKER =
  'black blue cyan green magenta red yellow white darkBlue darkCyan darkGreen darkMagenta darkRed darkYellow darkGray lightGray'.split(
    ' '
  )
/** @type {Record<number, string>} */
const UNDERLINE = {
  0: 'none',
  1: 'single',
  2: 'words',
  3: 'double',
  4: 'dotted',
  6: 'thick',
  7: 'dash',
  9: 'dotDash',
  10: 'dotDotDash',
  11: 'wave',
  20: 'dottedHeavy',
  23: 'dashedHeavy',
  25: 'dashDotHeavy',
  26: 'dashDotDotHeavy',
  27: 'wavyHeavy',
  39: 'dashLong',
  43: 'wavyDouble',
  55: 'dashLongHeavy'
}
const LINES =
  'none single thick double single single dotted dashed dotDash dotDotDash triple thinThickSmallGap thickThinSmallGap thinThickThinSmallGap thinThickMediumGap thickThinMediumGap thinThickThinMediumGap thinThickLargeGap thickThinLargeGap thinThickThinLargeGap wave doubleWave dashSmallGap dashDotStroked threeDEmboss threeDEngrave outset inset'.split(
    ' '
  )
const SHADES = [
  'clear',
  'solid',
  'pct5',
  'pct10',
  'pct20',
  'pct25',
  'pct30',
  'pct40',
  'pct50',
  'pct60',
  'pct70',
  'pct75',
  'pct80',
  'pct90'
]

const ink = n => INK[n - 1] || 'auto'
const hex = n => n.toString(16).padStart(2, '0').toUpperCase()
/** צבע בארבעה בתים: אדום, ירוק, כחול, והאם אוטומטי */
const rgb = (arg, at = 0) =>
  arg.u8(at + 3) === 255 ? 'auto' : hex(arg.u8(at)) + hex(arg.u8(at + 1)) + hex(arg.u8(at + 2))

/** רקע, בצורה החדשה (10 בתים) או הישנה (2) */
export function shade(arg, at = 0, old = false) {
  const raw = arg.u16(at)
  if (arg.length < at + (old ? 2 : 10) || (old && raw === 0xffff)) return ''
  const kind = old ? raw >> 10 : arg.u16(at + 8),
    fore = old ? ink(raw & 31) : rgb(arg, at),
    back = old ? ink((raw >> 5) & 31) : rgb(arg, at + 4)
  if (kind === 0xffff || (!kind && back === 'auto')) return ''
  return `<w:shd w:val="${SHADES[kind] || 'clear'}" w:color="${fore}" w:fill="${back}"/>`
}

/** קו מסגרת, בצורה החדשה (8 בתים) או הישנה (4); '' – לא נקבע */
export function border(name, arg, at = 0, old = false) {
  if (old && arg.u32(at) === 0xffffffff) return ''
  const width = arg.u8(at + (old ? 0 : 4)),
    kind = arg.u8(at + (old ? 1 : 5)),
    color = old ? ink(arg.u8(at + 2)) : rgb(arg, at),
    space = arg.u8(at + (old ? 3 : 6)) & 31
  if (!kind || kind === 255) return `<w:${name} w:val="nil"/>`
  return `<w:${name} w:val="${LINES[kind] || 'single'}" w:sz="${width}" w:space="${space}" w:color="${color}"/>`
}

/** @type {Record<number, string>} */
const TOGGLES = {
  0x0835: 'b',
  0x085c: 'bCs',
  0x0836: 'i',
  0x085d: 'iCs',
  0x083b: 'caps',
  0x083a: 'smallCaps',
  0x0837: 'strike',
  0x0838: 'outline',
  0x0839: 'shadow',
  0x0858: 'emboss',
  0x0854: 'imprint',
  0x083c: 'vanish'
}

/** עיצוב תווים לפי סדר השינויים. base – הערכים של הסגנון, לשינוי שאומר "הפוך מהסגנון"
 * @param {Sprm[]} list @param {(name: string) => boolean} [base] */
export function charLook(list, base = () => false) {
  /** @type {Record<string, any>} */
  const o = {}
  for (const { op, arg } of list) {
    const toggle = TOGGLES[op]
    if (toggle) {
      const v = arg.u8(0)
      if (v === 0x80) delete o[toggle]
      else o[toggle] = v === 0x81 ? !base(toggle) : !!(v & 1)
      continue
    }
    switch (op) {
      case 0x2a33: // חזרה לעיצוב של הסגנון
        for (const k of Object.keys(o)) if (!['special', 'style', 'pic', 'ins', 'del'].includes(k)) delete o[k]
        break
      case 0x4a30:
        o.style = arg.u16(0)
        break
      case 0x0855:
        o.special = !!arg.u8(0)
        break
      case 0x0806:
        o.data = !!arg.u8(0)
        break
      case 0x0802:
        o.fieldHidden = !!arg.u8(0)
        break
      case 0x6a03:
        o.pic = arg.u32(0)
        break
      case 0x6a09:
        o.symbol = { font: arg.u16(0), char: arg.u16(2) }
        break
      case 0x0800:
        o.del = !!arg.u8(0)
        break
      case 0x0801:
        o.ins = !!arg.u8(0)
        break
      case 0x4804:
        o.insBy = arg.u16(0)
        break
      case 0x4863:
        o.delBy = arg.u16(0)
        break
      case 0x6805:
        o.insAt = arg.u32(0)
        break
      case 0x6864:
        o.delAt = arg.u32(0)
        break
      case 0x4a4f:
        o.ascii = arg.u16(0)
        break
      case 0x4a50:
        o.eastAsia = arg.u16(0)
        break
      case 0x4a51:
        o.hAnsi = arg.u16(0)
        break
      case 0x4a5e:
        o.cs = arg.u16(0)
        break
      case 0x2a53:
        o.dstrike = !!arg.u8(0)
        break
      case 0x2a42:
        o.color = ink(arg.u8(0))
        break
      case 0x6870:
        o.color = rgb(arg)
        break
      case 0x6877:
        o.uColor = rgb(arg)
        break
      case 0x8840:
        o.spacing = arg.i16(0)
        break
      case 0x4852:
        o.scale = arg.u16(0)
        break
      case 0x484b:
        o.kern = arg.u16(0)
        break
      case 0x4845:
        o.position = arg.i16(0)
        break
      case 0x4a43:
        o.sz = arg.u16(0)
        break
      case 0x4a61:
        o.szCs = arg.u16(0)
        break
      case 0x2a0c:
        o.highlight = MARKER[arg.u8(0) - 1] || 'none'
        break
      case 0x2a3e:
        o.u = UNDERLINE[arg.u8(0)] || 'single'
        break
      case 0x4866:
        o.shd ||= shade(arg, 0, true)
        break
      case 0xca71:
        o.shd = shade(arg)
        break
      case 0x2a48:
        o.vert = ['baseline', 'superscript', 'subscript'][arg.u8(0)] || 'baseline'
        break
      case 0x085a:
        o.rtl = !!arg.u8(0)
        break
      case 0x0882:
        o.csFlag = !!arg.u8(0)
        break
    }
  }
  return o
}

const flag = (name, v) => (v == null ? '' : v ? `<w:${name}/>` : `<w:${name} w:val="0"/>`)
const value = (name, v) => (v == null ? '' : `<w:${name} w:val="${v}"/>`)

/** @param {Record<string, any>} o @param {{ font: (i: number) => string, style: (i: number) => string }} names
 * @returns {string} התוכן של w:rPr */
export function charXml(o, names) {
  const fonts = ['ascii', 'hAnsi', 'eastAsia', 'cs']
    .map(k => [k, o[k] == null ? '' : names.font(o[k])])
    .filter(([, name]) => name)
    .map(([k, name]) => ` w:${k}="${xml(name)}"`)
    .join('')
  const id = o.style ? names.style(o.style) : ''
  return (
    value('rStyle', id || null) +
    (fonts && `<w:rFonts${fonts}/>`) +
    [
      'b',
      'bCs',
      'i',
      'iCs',
      'caps',
      'smallCaps',
      'strike',
      'dstrike',
      'outline',
      'shadow',
      'emboss',
      'imprint',
      'vanish'
    ]
      .map(k => flag(k, o[k]))
      .join('') +
    value('color', o.color) +
    value('spacing', o.spacing) +
    value('w', o.scale >= 1 && o.scale <= 600 ? o.scale : null) +
    value('kern', o.kern) +
    value('position', o.position) +
    value('sz', o.sz || null) +
    value('szCs', o.szCs || null) +
    value('highlight', o.highlight) +
    (o.u ? `<w:u w:val="${o.u}"${o.uColor ? ` w:color="${o.uColor}"` : ''}/>` : '') +
    (o.shd || '') +
    value('vertAlign', o.vert) +
    flag('rtl', o.rtl) +
    flag('cs', o.csFlag)
  )
}

const TAB = ['left', 'center', 'right', 'decimal', 'bar'],
  LEADER = ['', 'dot', 'hyphen', 'underscore', 'heavy', 'middleDot']
const EDGES = ['top', 'left', 'bottom', 'right', 'between']
/** @type {Record<number, string>} */
const PARA_FLAGS = {
  0x2405: 'keepLines',
  0x2406: 'keepNext',
  0x2407: 'pageBreakBefore',
  0x240c: 'suppressLineNumbers',
  0x2431: 'widowControl',
  0x246d: 'contextualSpacing',
  0x2441: 'bidi',
  0x2416: 'inTable',
  0x2417: 'rowEnd',
  0x244b: 'innerCell',
  0x244c: 'innerRowEnd'
}

/** עיצוב פסקה לפי סדר השינויים. הכיוון קובע מה פירוש "ימין" ו"שמאל" בקבצים של Word 97
 * @param {Sprm[]} list @param {boolean} styleBidi הכיוון של הסגנון */
export function paraLook(list, styleBidi = false) {
  /** @type {Record<string, any>} */
  const o = {},
    tabs = new Map()
  const last = list.filter(s => s.op === 0x2441).at(-1),
    bidi = last ? !!last.arg.u8(0) : styleBidi
  for (const { op, arg } of list) {
    if (PARA_FLAGS[op]) {
      o[PARA_FLAGS[op]] = !!arg.u8(0)
      continue
    }
    switch (op) {
      // יישור: הקוד הישן אומר צד ממש, והחדש – תחילת השורה או סופה. ב־docx השם left הוא תחילת השורה
      case 0x2403:
        o.jc = (bidi ? [2, 1, 0] : [0, 1, 2])[arg.u8(0)] ?? arg.u8(0)
        break
      case 0x2461:
        o.jc = arg.u8(0)
        break
      case 0x840f:
        o[bidi ? 'right' : 'left'] = arg.i16(0)
        break
      case 0x840e:
        o[bidi ? 'left' : 'right'] = arg.i16(0)
        break
      case 0x845e:
        o.left = arg.i16(0)
        break
      case 0x845d:
        o.right = arg.i16(0)
        break
      case 0x8411:
      case 0x8460:
        o.first = arg.i16(0)
        break
      case 0xa413:
        o.before = arg.u16(0)
        break
      case 0xa414:
        o.after = arg.u16(0)
        break
      case 0x245b:
        o.beforeAuto = !!arg.u8(0)
        break
      case 0x245c:
        o.afterAuto = !!arg.u8(0)
        break
      case 0x6412:
        o.line = { v: arg.i16(0), many: !!arg.u16(2) }
        break
      case 0x2640:
        o.outline = arg.u8(0)
        break
      case 0x260a:
        o.level = arg.u8(0)
        break
      case 0x460b:
        o.list = arg.u16(0)
        break
      case 0x6649:
        o.depth = arg.i32(0)
        break
      case 0x442d:
        o.shd ||= shade(arg, 0, true)
        break
      case 0xc64d:
        o.shd = shade(arg)
        break
      case 0x442c:
        o.drop = { kind: arg.u8(0) & 7, lines: arg.u8(0) >> 3 }
        break
      case 0xc60d:
      case 0xc615: {
        const gone = arg.u8(0),
          start = 1 + gone * (op === 0xc615 ? 4 : 2),
          more = arg.u8(start)
        for (let i = 0; i < gone; i++) tabs.set(arg.i16(1 + i * 2), 'clear')
        for (let i = 0; i < more; i++) tabs.set(arg.i16(start + 1 + i * 2), arg.u8(start + 1 + more * 2 + i))
        break
      }
      default:
        if (op >= 0x6424 && op <= 0x6428) (o.edges ||= [])[op - 0x6424] ||= border(EDGES[op - 0x6424], arg, 0, true)
        else if (op >= 0xc64e && op <= 0xc652) (o.edges ||= [])[op - 0xc64e] = border(EDGES[op - 0xc64e], arg)
    }
  }
  if (tabs.size)
    o.tabs = [...tabs]
      .sort(([a], [b]) => a - b)
      .map(([pos, t]) =>
        t === 'clear'
          ? `<w:tab w:val="clear" w:pos="${pos}"/>`
          : `<w:tab w:val="${TAB[t & 7] || 'left'}"${LEADER[(t >> 3) & 7] ? ` w:leader="${LEADER[(t >> 3) & 7]}"` : ''} w:pos="${pos}"/>`
      )
      .join('')
  return o
}

/** @param {Record<string, any>} o @param {string} [style] @param {boolean} [list] האם יש במסמך רשימה כזאת
 * @returns {string} התוכן של w:pPr, בלי rPr ו־sectPr */
export function paraXml(o, style = '', list = true) {
  const edges = (o.edges || []).filter(Boolean).join('')
  const spacing =
    (o.before == null ? '' : ` w:before="${o.before}"`) +
    (o.beforeAuto == null ? '' : ` w:beforeAutospacing="${+o.beforeAuto}"`) +
    (o.after == null ? '' : ` w:after="${o.after}"`) +
    (o.afterAuto == null ? '' : ` w:afterAutospacing="${+o.afterAuto}"`) +
    (o.line?.v
      ? ` w:line="${Math.abs(o.line.v)}" w:lineRule="${o.line.many ? 'auto' : o.line.v < 0 ? 'exact' : 'atLeast'}"`
      : '')
  const first = o.first == null ? '' : o.first < 0 ? ` w:hanging="${-o.first}"` : ` w:firstLine="${o.first}"`
  const indent =
    (o.left == null ? '' : ` w:left="${o.left}"`) + (o.right == null ? '' : ` w:right="${o.right}"`) + first
  const number = o.list === 0x7ff ? null : o.list
  return (
    value('pStyle', style || null) +
    flag('keepNext', o.keepNext) +
    flag('keepLines', o.keepLines) +
    flag('pageBreakBefore', o.pageBreakBefore) +
    (o.drop?.kind === 1 || o.drop?.kind === 2
      ? `<w:framePr w:dropCap="${o.drop.kind === 1 ? 'drop' : 'margin'}" w:lines="${o.drop.lines || 1}" w:wrap="around" w:vAnchor="text" w:hAnchor="text"/>`
      : '') +
    flag('widowControl', o.widowControl) +
    (number != null && list
      ? `<w:numPr><w:ilvl w:val="${Math.min(8, o.level || 0)}"/><w:numId w:val="${number}"/></w:numPr>`
      : '') +
    flag('suppressLineNumbers', o.suppressLineNumbers) +
    (edges && `<w:pBdr>${edges}</w:pBdr>`) +
    (o.shd || '') +
    (o.tabs ? `<w:tabs>${o.tabs}</w:tabs>` : '') +
    flag('bidi', o.bidi) +
    (spacing && `<w:spacing${spacing}/>`) +
    (indent && `<w:ind${indent}/>`) +
    flag('contextualSpacing', o.contextualSpacing) +
    value('jc', o.jc == null ? null : ['left', 'center', 'right', 'both', 'distribute', 'both'][o.jc] || 'both') +
    value('outlineLvl', o.outline == null ? null : Math.min(9, o.outline))
  )
}
