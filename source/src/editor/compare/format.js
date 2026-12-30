// @ts-check
// הבדלים בעיצוב בלבד: הם אינם נרשמים כשינויים, והסיכום של ההשוואה מונה אותם.

// לא עיצוב: מזהים, מה שמחושב מחדש, והמצב של ביאור
const IGNORED = new Set(['id', 'tc', 'sys', 'done', 'cache', 'n', 'wl', 'wnum'])
const NOT_LOOK = new Set(['comment', 'anchor', 'ins', 'del'])

/** @param {any} a @param {any} b @returns {string[]} */
export const changedAttrs = (a, b) =>
  Object.keys(a.attrs).filter(key => !IGNORED.has(key) && JSON.stringify(a.attrs[key]) !== JSON.stringify(b.attrs[key]))

/** העיצוב של קטע, לפי הסדר @param {any} fragment */
export function marksKey(fragment) {
  /** @type {string[]} */
  const out = []
  fragment.forEach(node => {
    const key = JSON.stringify(node.marks.filter(m => !NOT_LOOK.has(m.type.name)).map(m => [m.type.name, m.attrs]))
    if (out.at(-1) !== key) out.push(key)
  })
  return out.join()
}

/** הטקסט של הבלוק לסיכום; בפסקה – בלי הביאורים שבה */
export const plainText = node =>
  (node.isTextblock
    ? node.children.map(child => child.text || ' ').join('')
    : node.textBetween(0, node.content.size, ' ', ' ')
  )
    .replace(/\s+/g, ' ')
    .trim()

const GROUPS = [
  ['סגנון', ['style']],
  ['יישור', ['align', 'lastCenter', 'dir']],
  ['הזחה', ['indent', 'firstIndent', 'indent2', 'indentEnd', 'mirror']],
  ['ריווח', ['spaceBefore', 'spaceAfter', 'lineHeight', 'lineExact', 'lineMin', 'ctxSpace', 'track', 'wordSpace']],
  ['גופן', ['font', 'size']],
  ['מספור', ['numbered', 'order', 'kind', 'cont', 'levels', 'base']],
  ['פתיחת הפסקה', ['lead', 'leadEnd', 'dropcap', 'ending']],
  ['מעבר בין עמודים', ['breakBefore', 'keepNext', 'keepTogether', 'nudge', 'widow']],
  ['גודל', ['width', 'height', 'colwidth', 'fit', 'rule', 'cropT', 'cropR', 'cropB', 'cropL']],
  ['גבולות ורקע', ['border', 'borderColor', 'edges', 'shade', 'borders', 'look', 'background']]
]
/** שמות קצרים למאפיינים שהשתנו @param {string[]} attrs */
export function attrLabels(attrs) {
  const labels = GROUPS.filter(([, names]) => attrs.some(name => names.includes(name))).map(([label]) => label)
  const known = GROUPS.flatMap(([, names]) => names)
  if (attrs.some(name => !known.includes(name))) labels.push('מאפיינים אחרים')
  return labels.join(', ')
}
