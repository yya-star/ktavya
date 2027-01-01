// @ts-check
// מפרידים – מראות, וכיתוב אופציונלי במרכז ("סימן ראשון", "סוף הפרק").
// כשהכיתוב ריק מופיע העיטור של המראה. kind הוא אחת מהצורות הוותיקות שכאן, או מזהה של עיטור מהספרייה (ornaments)
import { cleanDivider, dividerArt } from '../shared/ornaments/dividerart.js'
import { dividerParts } from '../ornaments/dividerdom.js'

export const DIVIDER_LOOKS = [
  // [kind, שם, עיטור כשאין כיתוב, צד שמאל/ימין של הכיתוב]
  ['ornament', 'מפריד מעוטר ❦', '❦'],
  ['stars', 'כוכבים ✻ ✻ ✻', '✻   ✻   ✻'],
  ['line', 'קו מפריד', ''],
  ['double', 'קו כפול', ''],
  ['diamond', 'מעוין וקו דק', '◆'],
  ['leaves', 'עלי דפוס', '☙ ❦ ❧'],
  ['pearls', 'שרשרת פנינים', '●'],
  ['label', 'תווית ממוסגרת', '✦'],
  ['bars', 'פסים כפולים', '✧']
]
export const NEW_LOOKS = new Set(['diamond', 'leaves', 'pearls', 'label', 'bars'])
export const lookOf = kind => DIVIDER_LOOKS.find(l => l[0] === kind) || DIVIDER_LOOKS[4]
// עיטור שמקיף כיתוב (בעלי דפוס – עלים משני הצדדים)
export const WRAP = { leaves: ['❧ ', ' ☙'], diamond: ['◆ ', ' ◆'], ornament: ['❦ ', ' ❦'], stars: ['✻ ', ' ✻'] }

/** הצורות הוותיקות שיש להן קווים: בהן אפשר לקבוע רוחב @type {Set<string>} */
export const LINED = new Set(['line', 'double', 'diamond', 'pearls', 'label', 'bars'])

/** מה שנוסף לאלמנט רק כשנקבע: צבע, רוחב, גודל ומקום הכיתוב @param {import('../shared/ornaments/dividerart.js').DividerLook} look */
const extras = ({ color, width, scale, under }) => ({
  ...(color ? { 'data-color': color } : {}),
  ...(width ? { 'data-width': width } : {}),
  ...(scale !== 1 ? { 'data-scale': scale } : {}),
  ...(under ? { 'data-under': 1 } : {})
})
/** @param {HTMLElement} d @param {string} kind הסוג כשהוא לא כתוב */
export const dividerAttrs = (d, kind) => {
  const got = k => d.getAttribute('data-' + k),
    { color, width, scale, under } = cleanDivider({
      ...{ color: got('color'), width: got('width'), scale: got('scale'), under: got('under') }
    })
  return { kind: got('kind') || kind, caption: got('caption') || '', color, width, scale, under }
}

/** מבנה ה־DOM: מפריד ישן בלי כיתוב נשאר <hr> (העימוד של מסמכים קיימים לא משתנה)
 * @param {{ attrs: Record<string, any> }} node */
export function dividerDOM(node) {
  const { id, kind } = node.attrs,
    look = cleanDivider(node.attrs),
    { caption: cap, color, width } = look,
    data = { 'data-bid': id, 'data-kind': kind, ...extras(look) },
    art = dividerArt(kind)
  if (art) {
    const { style, parts } = dividerParts(art, look)
    return ['div', { ...data, 'data-caption': cap, class: 'dvc dvo', contenteditable: 'false', style }, ...parts]
  }
  const own = [color && `--dv:${color}`, width && LINED.has(kind) && `width:${width}%`].filter(Boolean).join(';'),
    styled = own ? { style: own } : {}
  const known = lookOf(kind)[0] // סוג לא מוכר (מגירסה חדשה יותר) נראה כמעוין, והשם שלו נשמר
  if (!cap && !NEW_LOOKS.has(known)) return ['hr', { ...data, class: 'dv dv-' + kind, ...styled }]
  const [a, b] = cap ? WRAP[known] || ['', ''] : ['', '']
  return [
    'div',
    {
      ...data,
      'data-caption': cap,
      class: `dvc dvc-${known}${cap ? ' dvc-has' : ''}`,
      contenteditable: 'false',
      ...styled
    },
    ['span', { class: 'dvc-side' }],
    ['span', { class: 'dvc-mid' }, cap ? a + cap + b : lookOf(kind)[2] || ' '],
    ['span', { class: 'dvc-side' }]
  ]
}

// טקסט פשוט (ייצוא TXT/Word)
export function dividerText(node) {
  const cap = (node.attrs.caption || '').trim(),
    look = lookOf(node.attrs.kind)[0]
  if (cap) {
    const [a, b] = WRAP[look] || ['— ', ' —']
    return a + cap + b
  }
  return lookOf(node.attrs.kind)[2] || '❦'
}
