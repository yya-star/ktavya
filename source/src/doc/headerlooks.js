// @ts-check
// כותרות מוכנות, והמקום של מספר העמוד. מה שנבחר נכתב לשלושת האזורים (doc/headerzones.js), ומשם אפשר להמשיך לערוך
import { setZones, threeOf, zoneKey, zonesFromClassic } from './headers.js'

/** @typedef {import('./headerzones.js').Part} Part @typedef {import('./headerzones.js').Kind} Kind */
/** odd – לכל העמודים, או לאי־זוגיים כשיש even. looks – עיצוב של אזור (0 – ימין)
 * @typedef {{ id: string, name: string, odd: string[], even?: string[], rule?: boolean, looks?: Record<number, any> }} HeaderLook */

/** @type {HeaderLook[]} */
export const TOP_LOOKS = [
  { id: 'title', name: 'שם החיבור במרכז', odd: ['', '{שם}', ''] },
  { id: 'line', name: 'שם וכותרת, עם קו', odd: ['{שם}', '', '{פרק}'], rule: true },
  { id: 'chapter', name: 'הכותרת הנוכחית ומספר', odd: ['{פרק}', '', '{עמוד}'], rule: true },
  { id: 'book', name: 'ספר: ימין ושמאל', odd: ['', '{פרק}', '{עמוד}'], even: ['{עמוד}', '{שם}', ''], rule: true },
  { id: 'date', name: 'שם ותאריך', odd: ['{שם}', '', '{תאריך עברי}'] },
  { id: 'bold', name: 'שם מודגש', odd: ['', '{שם}', ''], rule: true, looks: { 1: { b: true, size: 14 } } },
  { id: 'letter', name: 'שם ומחבר בשתי שורות', odd: ['', '{שם}\n{מחבר}', ''], looks: { 1: { b: true } } },
  { id: 'blank', name: 'ריקה, לכתיבה', odd: ['', '', ''] }
]
/** @type {HeaderLook[]} */
export const BOTTOM_LOOKS = [
  { id: 'number', name: 'מספר במרכז', odd: ['', '{עמוד}', ''] },
  { id: 'of', name: 'עמוד מתוך', odd: ['', 'עמוד {עמוד} מתוך {עמודים}', ''] },
  { id: 'side', name: 'שם ומספר', odd: ['{שם}', '', '{עמוד}'] },
  { id: 'outer', name: 'ספר: מספר בצד החיצוני', odd: ['', '', '{עמוד}'], even: ['{עמוד}', '', ''] },
  { id: 'author', name: 'מחבר, מספר ותאריך', odd: ['{מחבר}', '{עמוד}', '{תאריך}'] },
  { id: 'file', name: 'קובץ, תאריך ושעה', odd: ['{קובץ}', '{תאריך} {שעה}', '{עמוד}'] },
  { id: 'blank', name: 'ריקה, לכתיבה', odd: ['', '', ''] }
]
/** @param {Part} part */
export const looksOf = part => (part === 'top' ? TOP_LOOKS : BOTTOM_LOOKS)

const PARTS = /** @type {Part[]} */ (['top', 'bottom'])
const clone = v => JSON.parse(JSON.stringify(v))
/** האזורים שאפשר לערוך: של החיבור, או מה שמקביל לכותרת הרגילה @param {any} P */
export const editableZones = P => clone(P.hfZones || zonesFromClassic(P))

/** מעתיק שורה, עם העיצוב והתמונות שלה @param {any} Z @param {Part} part @param {Kind} from @param {Kind} to */
export function copyRow(Z, part, from, to) {
  Z[part] = { ...Z[part], [to]: threeOf(Z, part, from) }
  for (const store of ['looks', 'pics'])
    for (const i of [0, 1, 2]) {
      const value = Z[store]?.[zoneKey(part, from, i)]
      if (value) Z[store][zoneKey(part, to, i)] = clone(value)
      else if (Z[store]) delete Z[store][zoneKey(part, to, i)]
    }
}
const isEmpty = (Z, part, kind) => !threeOf(Z, part, kind).join('').trim()

/** "עמוד ראשון שונה" ו"זוגי ואי־זוגי". עמוד זוגי שעוד אין בו כלום מקבל את מה שהיה בכל העמודים, כמו ב־Word
 * @param {any} P @param {{ first?: boolean, diff?: boolean }} on @param {any} [Z] האזורים שנערכים עכשיו */
export function setVariants(P, { first = !!P.hdrFirst, diff = !!P.hdrDiffOddEven }, Z = P.hfZones) {
  if (diff && !P.hdrDiffOddEven && Z)
    for (const part of PARTS) if (isEmpty(Z, part, 'even') || isStale(Z, part)) copyRow(Z, part, 'odd', 'even')
  // בכותרת הרגילה ערך שלא היה בה נשאר חסר
  if (first || P.hdrFirst) P.hdrFirst = first
  if (diff || P.hdrDiffOddEven) P.hdrDiffOddEven = diff
  if (P.hfZones) setZones(P, P.hfZones)
}
// שורה זוגית שנוצרה מהכותרת הרגילה ומעולם לא הוצגה
const isStale = (Z, part) => threeOf(Z, part, 'even').join() === (part === 'top' ? ',{שם},' : ',,')

/** בוחר כותרת מוכנה לחלק אחד @param {any} P @param {Part} part @param {HeaderLook} look */
export function applyLook(P, part, look) {
  const Z = editableZones(P)
  if (look.even && !P.hdrDiffOddEven) setVariants(P, { diff: true }, Z)
  const kinds = /** @type {Kind[]} */ (P.hdrDiffOddEven ? ['odd', 'even'] : ['odd'])
  for (const kind of kinds) {
    Z[part] = { ...Z[part], [kind]: [...((kind === 'even' && look.even) || look.odd)] }
    for (const i of [0, 1, 2]) {
      const key = zoneKey(part, kind, i)
      if (Z.pics) delete Z.pics[key]
      if (Z.looks) delete Z.looks[key]
      if (look.looks?.[i]) Z.looks = { ...Z.looks, [key]: { ...look.looks[i] } }
    }
  }
  if (part === 'top') P.headerRule = !!look.rule
  setZones(P, Z)
}
/** מסיר את הכותרת העליונה או התחתונה מכל העמודים @param {any} P @param {Part} part */
export function removePart(P, part) {
  if (!P.hfZones) {
    if (part === 'top') P.header = false
    if ((P.pageNum || '').startsWith(part)) P.pageNum = ''
    return
  }
  const Z = clone(P.hfZones)
  Z[part] = {}
  for (const store of ['looks', 'pics'])
    for (const key of Object.keys(Z[store] || {})) if (key.startsWith(part + '.')) delete Z[store][key]
  setZones(P, Z)
}

// ---------- מספר העמוד ----------
const NUMBER = '{עמוד}'
const WITH_NUMBER = /(עמוד )?\{עמוד\}( מתוך \{עמודים\})?/g
/** האזור של מקום: [בעמוד אי־זוגי, בזוגי]. העמוד האי־זוגי הוא השמאלי, והצד החיצוני שלו משמאל */
const SIDE = { center: [1, 1], outer: [2, 0], inner: [0, 2], right: [0, 0], left: [2, 2] }

/** @param {any} P @param {string} place '' – בלי מספר; אחרת top או bottom, מקף, והצד */
export function placeNumber(P, place) {
  if (!P.hfZones) {
    P.pageNum = place
    return
  }
  const Z = clone(P.hfZones)
  for (const part of PARTS)
    for (const [kind, zones] of Object.entries(Z[part] || {}))
      Z[part][kind] = zones.map(t =>
        String(t || '')
          .replace(WITH_NUMBER, '')
          .trim()
      )
  if (place) {
    const [part, side] = /** @type {[Part, keyof typeof SIDE]} */ (place.split('-')),
      [odd, even] = SIDE[side]
    if (odd !== even && !P.hdrDiffOddEven) setVariants(P, { diff: true }, Z)
    for (const [kind, i] of /** @type {[Kind, number][]} */ ([
      ['odd', odd],
      ['even', even]
    ])) {
      const row = threeOf(Z, part, kind)
      row[i] = (row[i] + ' ' + NUMBER).trim()
      Z[part] = { ...Z[part], [kind]: row }
    }
  }
  setZones(P, Z)
}
/** איפה המספר עכשיו, או '' @param {any} P */
export function numberPlace(P) {
  if (!P.hfZones) return P.pageNum && P.pageNum !== 'none' ? P.pageNum : ''
  for (const part of PARTS) {
    const at = kind => threeOf(P.hfZones, part, kind).findIndex(t => t.includes(NUMBER)),
      odd = at('odd')
    if (odd < 0) continue
    const even = P.hdrDiffOddEven ? at('even') : odd,
      side = Object.entries(SIDE).find(([, [a, b]]) => a === odd && b === even)
    return part + '-' + (side?.[0] || 'center')
  }
  return ''
}
