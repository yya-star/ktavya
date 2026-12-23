// @ts-check
// מפרידים – מראות, וכיתוב אופציונלי במרכז ("סימן ראשון", "סוף הפרק").
// כשהכיתוב ריק מופיע העיטור של המראה.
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
const WRAP = { leaves: ['❧ ', ' ☙'], diamond: ['◆ ', ' ◆'], ornament: ['❦ ', ' ❦'], stars: ['✻ ', ' ✻'] }

// מבנה ה־DOM: מפריד ישן בלי כיתוב נשאר <hr> (העימוד של מסמכים קיימים לא משתנה)
export function dividerDOM(node) {
  const { id, kind, caption } = node.attrs
  const cap = (caption || '').trim()
  if (!cap && !NEW_LOOKS.has(kind)) return ['hr', { 'data-bid': id, 'data-kind': kind, class: 'dv dv-' + kind }]
  const look = lookOf(kind)[0]
  const [a, b] = cap ? WRAP[look] || ['', ''] : ['', '']
  return [
    'div',
    {
      'data-bid': id,
      'data-kind': kind,
      'data-caption': cap,
      class: `dvc dvc-${look}${cap ? ' dvc-has' : ''}`,
      contenteditable: 'false'
    },
    ['span', { class: 'dvc-side' }],
    ['span', { class: 'dvc-mid' }, cap ? a + cap + b : lookOf(kind)[2] || ' '],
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
