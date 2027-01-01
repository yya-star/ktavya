// @ts-check
// עיטורי הכותרות ומסגרות אותיות הפתיחה (data/heads.js, data/caps.js) כ־CSS: בכל מקום שמציג את החיבור – העורך, שני מנועי
// העימוד, ההדפסה, HTML והתצוגות המקדימות – אותו כלל ואותה תמונה, ולכן אין מה למדוד אחרי העימוד.
// המידות לפי גודל האות של הסגנון, וכך העיטורים אחידים בכל החיבור גם בכותרת שהגודל שלה שונה
import { okColor } from '../doc/colors.js'
import { CAP_LOOKS, capLook } from '../shared/ornaments/data/caps.js'
import { HEAD_LOOKS, headLook } from '../shared/ornaments/data/heads.js'
import { flexSvg } from '../shared/ornaments/flex.js'

const PX = 96 / 72
export const HEAD_INK = '#444444' // כמו העיטורים הישנים, בכותרת שלא נקבע לה צבע
/** צבע העיטור של כותרת: הצבע שבסגנון שלה @param {any} st */
export const headInk = st => (!st?.word && okColor(st?.color)) || HEAD_INK

/** @type {Map<string, string>} */
const drawn = new Map()
/** @param {'head' | 'cap'} kind @param {any} look @param {number} size גודל האות בפיקסלים @param {string} color */
function image(kind, look, size, color) {
  const key = [kind, look.id, size, color].join()
  let got = drawn.get(key)
  if (!got) {
    if (drawn.size > 400) drawn.clear()
    const svg = flexSvg(look.parts, { unit: size / 100, color })
    // ה־SVG כתוב בגרשיים בודדים, ולכן בתוך url("…") רק שני התווים האלה דורשים החלפה
    drawn.set(key, (got = `url("data:image/svg+xml,${svg.replace(/%/g, '%25').replace(/#/g, '%23')}")`))
  }
  return got
}
const px = v => Math.round(v * 100) / 100 + 'px'
const PAINT = 'background-repeat:no-repeat;background-position:center;background-size:100% 100%'
const INKED = '-webkit-print-color-adjust:exact;print-color-adjust:exact'

/** הכללים של כותרת מעוטרת; ריק – עיטור ישן, שמצויר ב־CSS הקבוע (.deco-*)
 * @param {string | null | undefined} deco @param {number} size גודל האות בנקודות @param {string} [color] */
export function headLookCss(deco, size, color = HEAD_INK) {
  const look = headLook(deco)
  if (!look) return ''
  const em = size * PX,
    [top, side, bottom] = look.pad.map(v => px((v * em) / 100)),
    least = [look.least && px((look.least * em) / 100), look.share && look.share * 100 + '%'].filter(Boolean)
  return [
    `background-image:${image('head', look, em, color)};${PAINT};${INKED}`,
    `box-sizing:border-box;width:fit-content;max-width:100%;padding:${top} ${side} ${bottom}`,
    least.length ? `min-width:min(100%,${least.length > 1 ? `max(${least.join()})` : least[0]})` : '',
    'margin-inline:auto!important;text-wrap:balance'
  ]
    .filter(Boolean)
    .join(';')
}

/** גובה התיבה של אות פתיחה והמקום שלה, לפי מספר השורות. הגובה: מראש האותיות של השורה הראשונה עד לבסיס של האחרונה */
export const CAP_BOX = { top: 0.16, less: 0.42, letter: 0.8 }
/** גודל החלקים של המסגרת לעומת גודל האות בפסקה @param {number} lines */
export const capUnit = lines => ({ 2: 0.7, 4: 1.25 })[lines] || 1

/** @param {string} id @param {number} lines @param {number} size @param {string} [color] */
export function capLookCss(id, lines, size, color = HEAD_INK) {
  const look = capLook(id)
  if (!look) return ''
  const unit = size * PX * capUnit(lines),
    high = `(${lines}lh - ${CAP_BOX.less}em)`,
    // גודל האות כבר שונה במקום שבו הריווח נקרא, ולכן כאן הגובה בפיקסלים של הפסקה
    side = px((look.side * unit) / 100)
  return [
    `float:right;font-weight:700;font-size:calc(${CAP_BOX.letter}*${high})`,
    `line-height:calc(${lines}lh - ${px(CAP_BOX.less * size * PX)})`,
    `margin-top:${px(CAP_BOX.top * size * PX)};margin-inline-end:${px(0.32 * size * PX)};padding:0 ${side}`,
    `background-image:${image('cap', look, unit, color)};${PAINT};${INKED}`,
    look.white ? 'color:#fff' : ''
  ]
    .filter(Boolean)
    .join(';')
}

/** כל הכללים של החיבור. only – רק עיטורים שבשימוש (קובץ HTML)
 * @param {any} meta @param {string} scope @param {{ heads: Set<string>, caps: Set<string> } | null} [only] */
export function looksCSS(meta, scope, only = null) {
  const out = [],
    P = meta.styles.para,
    text = P[meta.settings.defaultStyle] || P.body
  for (const [lv, st] of Object.entries(meta.styles.heading))
    for (const { id } of HEAD_LOOKS)
      if (!only || only.heads.has(id))
        out.push(`${scope} h${lv}.deco-${id}{${headLookCss(id, st.size || 14, headInk(st))}}`)
  for (const { id } of CAP_LOOKS)
    for (const lines of [2, 3, 4])
      if (!only || only.caps.has(id))
        out.push(
          `${scope} p.dropcap${lines === 3 ? ":not([data-dropcap='2'],[data-dropcap='4'])" : `[data-dropcap='${lines}']`}[data-cap='${id}']::first-letter{` +
            capLookCss(id, lines, text?.size || 12, capInk(meta)) +
            '}'
        )
  return out
}
/** העיטורים שבשימוש בחיבור @param {import('prosemirror-model').Node} doc @param {any} meta */
export function looksIn(doc, meta) {
  const heads = new Set(),
    caps = new Set()
  doc.descendants(n => {
    if (n.type.name === 'heading') heads.add(n.attrs.deco || meta.styles.heading[n.attrs.level]?.deco)
    if (n.attrs.dropcap && n.attrs.capLook) caps.add(n.attrs.capLook)
    return !n.isTextblock
  })
  return { heads, caps }
}

/** צבע המסגרת של אות הפתיחה: כמו העיטורים של הכותרות הראשיות @param {any} meta */
export const capInk = meta => headInk(meta.styles.heading?.[1])
