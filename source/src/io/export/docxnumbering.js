// @ts-check
// רשימות ממוספרות ב־Word – numbering.xml: abstractNum לכל תבנית, num לכל רשימה. במסמך Word – גם word/wordlists.js.
import { X } from './xmlesc.js'
import { LEVELS, STEP, bulletLevel, kindLevel, shiftLevel, toWord } from '../../doc/listformat.js'
import { specAt } from '../../doc/flatlist.js'

/** @typedef {import('../../doc/listformat.js').ListLevel} ListLevel */
/** @typedef {import('../../doc/listlabels.js').ListInfo} ListInfo */

// תבליטים שאינם בגופן של הטקסט: אלה שיש להם אות ב־Wingdings נכתבים בה, כמו ש־Word עצמו כותב
/** @type {Record<string, number>} */
const WINGDINGS = { '➢': 0xf0d8, '❖': 0xf076, '◆': 0xf075, '□': 0xf06f, '■': 0xf06e, '●': 0xf06c, '➔': 0xf0e8 }
const SYMBOL_FONT = 'Segoe UI Symbol'
/** @param {ListLevel} spec @returns {ListLevel} */
function bulletGlyph(spec) {
  if (spec.fmt !== 'bullet' || spec.font) return spec
  const code = WINGDINGS[spec.text]
  if (code) return { ...spec, text: String.fromCharCode(code), font: 'Wingdings' }
  return /[\u2190-\u21ff\u25a0-\u27ff\u2b00-\u2bff]/.test(spec.text) && !/[◦▪○]/.test(spec.text)
    ? { ...spec, font: SYMBOL_FONT }
    : spec
}

const JC = { center: 'center', end: 'right' }
/** רמה אחת של abstractNum. rtl – הרשימה מימין לשמאל (במסמך Word הכיוון נקבע בפסקה) @param {ListLevel} source @param {number} level
 * @param {boolean} rtl */
function levelXml(source, level, rtl) {
  const spec = bulletGlyph(toWord(source)),
    ind = spec.ind || { start: STEP * (level + 1), hang: STEP },
    side = rtl ? 'start' : 'left',
    font = spec.font ? X(spec.font) : '',
    look =
      (font
        ? `<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}" w:hint="default"/>`
        : !rtl && spec.fmt === 'bullet'
          ? '<w:rFonts w:hint="default"/>'
          : '') +
      (spec.bold == null ? '' : `<w:b w:val="${+spec.bold}"/><w:bCs w:val="${+spec.bold}"/>`) +
      (spec.color ? `<w:color w:val="${X(spec.color.slice(1).toUpperCase())}"/>` : '') +
      (spec.size ? `<w:sz w:val="${Math.round(spec.size * 2)}"/><w:szCs w:val="${Math.round(spec.size * 2)}"/>` : '') +
      (rtl ? '<w:rtl/>' : '')
  return (
    `<w:lvl w:ilvl="${level}"><w:start w:val="${spec.start ?? 1}"/><w:numFmt w:val="${X(spec.fmt)}"/>` +
    (spec.restart != null ? `<w:lvlRestart w:val="${X(spec.restart)}"/>` : '') +
    (spec.legal ? '<w:isLgl/>' : '') +
    (spec.suff && spec.suff !== 'tab' ? `<w:suff w:val="${X(spec.suff)}"/>` : '') +
    `<w:lvlText w:val="${X(spec.text)}"/><w:lvlJc w:val="${JC[/** @type {'center' | 'end'} */ (spec.jc)] || 'left'}"/>` +
    `<w:pPr>${rtl ? '<w:bidi/>' : ''}<w:ind w:${side}="${ind.start}" ` +
    (ind.hang < 0 || (!ind.hang && ind.first) ? `w:firstLine="${ind.first || -ind.hang}"` : `w:hanging="${ind.hang}"`) +
    `/></w:pPr>${look ? `<w:rPr>${look}</w:rPr>` : ''}</w:lvl>`
  )
}
/** @param {string | number} id @param {ListLevel[]} levels @param {boolean} rtl @param {boolean} multi */
export const abstractXml = (id, levels, rtl, multi) =>
  `<w:abstractNum w:abstractNumId="${X(id)}"><w:multiLevelType w:val="${multi ? 'multilevel' : 'hybridMultilevel'}"/>` +
  levels.map((spec, l) => levelXml(spec, l, rtl)).join('') +
  '</w:abstractNum>'

export function wordNumbering() {
  /** @type {Map<string, { id: number, xml: string }>} */
  const abstracts = new Map()
  /** @type {{ id: number, abs: number, start: number, level: number }[]} */
  const nums = []
  /** @type {Map<any, number>} */
  const last = new Map() // תבנית ורמה → הרשימה האחרונה שלה, לרשימה שממשיכה את קודמתה; או הרשימה שקובעת את הרמות
  /** @param {string} key @param {(level: number) => ListLevel} make @param {boolean} multi */
  function abstract(key, make, multi) {
    let got = abstracts.get(key)
    if (!got) {
      const id = abstracts.size + 1
      got = {
        id,
        xml: abstractXml(
          id,
          Array.from({ length: LEVELS }, (_, l) => make(l)),
          true,
          multi
        )
      }
      abstracts.set(key, got)
    }
    return got.id
  }
  const add = (abs, start, level) => {
    nums.push({ id: nums.length + 1, abs, start, level })
    return nums.length
  }
  /** המופע והרמה של כל פריטי הרשימה @param {ListInfo} list @returns {{ numId: number, ilvl: number }} */
  function numberOf(list) {
    const { node, spec, governor, governed, depth, level } = list
    // רשימה רגילה שההזחה שלה באה מרשימה עם הזחה אחרת שמעליה נכתבת עם המידות שלה
    if (governed && governor) return ruled(list, governor.levels, governor.from, governor)
    if (list.at !== STEP * (depth + 1))
      return ruled(list, [{ ...spec, ind: { start: list.at, hang: list.hang } }], depth, {})
    const kind = spec.fmt === 'bullet' ? 'bullet' : node.attrs.kind,
      key = kind + ':' + level + ':' + depth,
      abs = abstract(kind, l => (kind === 'bullet' ? bulletLevel(l) : kindLevel(kind, l)), false)
    let numId = node.attrs.cont ? last.get(key) : undefined
    if (!numId) last.set(key, (numId = add(abs, list.first, Math.min(depth, 8))))
    return { numId, ilvl: Math.min(depth, 8) }
  }
  /** @param {ListInfo} list @param {ListLevel[]} levels @param {number} from העומק של הרמה הראשונה @param {any} owner */
  function ruled(list, levels, from, owner) {
    // הרמה ב־Word היא העומק ברשימה כולה, ולכן רשימה פנימית עם תבנית משלה מתחילה שם ברמה גבוהה יותר
    const by = Math.max(0, from),
      ilvl = Math.min(LEVELS - 1, (list.governed ? list.level : 0) + by),
      key = JSON.stringify([levels, by]),
      make = l => (levels[l - by] ? shiftLevel(levels[l - by], by) : kindLevel('decimal', l)),
      abs = abstract(key, make, levels.length > 1),
      open = last.get(owner) ?? (list.continues ? last.get(key) : undefined),
      natural = last.has(owner) && !list.again && list.first === (list.spec.start ?? 1)
    if (open && (list.continues || natural)) {
      last.set(owner, open)
      return { numId: open, ilvl }
    }
    const numId = add(abs, list.first, ilvl)
    if (!last.has(owner)) {
      last.set(owner, numId)
      last.set(key, numId)
    }
    return { numId, ilvl }
  }
  /** לכל תבנית של פריטים בתאים ובביאורים: המופע האחרון, והמספר ש־Word הגיע אליו בכל רמה
   * @type {Map<number, { numId: number, counts: (number | undefined)[] }>} */
  const flat = new Map()
  /** פריט בתא או בביאור. מופע חדש נפתח רק כשהמספר ש־Word היה נותן אינו המספר של הפריט
   * @param {import('../../doc/flatrows.js').Resolved} item */
  function numberOfItem({ li, n, counts }) {
    const { level: ilvl, kind, levels } = li,
      make = l => specAt(li, l),
      abs = abstract(kind || 'flat' + JSON.stringify(levels), make, (levels?.length || 0) > 1),
      last = flat.get(abs),
      natural = (last?.counts[ilvl] ?? (make(ilvl).start ?? 1) - 1) + 1,
      numId = last && (natural === n || make(ilvl).fmt === 'bullet') ? last.numId : add(abs, n, ilvl)
    flat.set(abs, { numId, counts: counts.slice(0, ilvl + 1) })
    return { numId, ilvl }
  }
  return {
    numberOf,
    numberOfItem,
    numberingXml: () =>
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      [...abstracts.values()].map(a => a.xml).join('') +
      nums
        .map(
          n =>
            `<w:num w:numId="${n.id}"><w:abstractNumId w:val="${n.abs}"/><w:lvlOverride w:ilvl="${n.level}"><w:startOverride w:val="${n.start}"/></w:lvlOverride></w:num>`
        )
        .join('') +
      '</w:numbering>',
    get any() {
      return abstracts.size > 0
    }
  }
}
