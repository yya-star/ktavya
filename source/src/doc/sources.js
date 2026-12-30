// @ts-check
// המקורות של החיבור (meta.settings.sources), הציטוט הקצר שבתוך הטקסט והרשימה המלאה שבסוף, כמו "ציטוטים וביבליוגרפיה"
// ב־Word. ציטוט הוא צומת cite שמצביע על מקור, והרשימה היא צומת bib_block; הטקסט של שניהם נשמר ב־cache ומתעדכן לבד.

/** @typedef {{ id: string, type: string, author: string, title: string, inside: string, place: string, year: string, publisher: string, page: string }} Source
 * inside – כתב העת או הקובץ שבו נדפס המאמר; page – העמודים של המאמר */

export const SOURCE_TYPES = /** @type {Array<[string, string]>} */ ([
  ['book', 'ספר'],
  ['article', 'מאמר'],
  ['other', 'אחר']
])
/** השדות לפי הסדר בחלון, ובאילו סוגים כל אחד מופיע @type {Array<[string, string, string[]]>} */
export const SOURCE_FIELDS = [
  ['author', 'מחבר', ['book', 'article', 'other']],
  ['title', 'שם', ['book', 'article', 'other']],
  ['inside', 'נדפס בתוך', ['article']],
  ['place', 'מקום ההוצאה', ['book', 'article', 'other']],
  ['publisher', 'הוצאה', ['book', 'other']],
  ['year', 'שנה', ['book', 'article', 'other']],
  ['page', 'עמודים', ['article', 'other']]
]
/** צורת הציטוט בטקסט @type {Array<[string, string]>} */
export const CITE_STYLES = [
  ['author', '(מחבר, שנה, עמ׳ 5)'],
  ['title', '(שם הספר, עמ׳ 5)'],
  ['num', '[1, עמ׳ 5]']
]

const clean = v => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 400) : '')
/** @param {any} s @returns {Source} */
export function cleanSource(s) {
  const out = /** @type {any} */ ({
    id: clean(s?.id),
    type: SOURCE_TYPES.some(t => t[0] === s?.type) ? s.type : 'book'
  })
  for (const [key] of SOURCE_FIELDS) out[key] = clean(s?.[key])
  return out
}
/** @param {any} meta @returns {Source[]} */
export const sourcesOf = meta =>
  (Array.isArray(meta.settings?.sources) ? meta.settings.sources : []).map(cleanSource).filter(s => s.id)
/** @param {any} meta */
export const citeStyle = meta =>
  CITE_STYLES.some(s => s[0] === meta.settings?.citeStyle) ? meta.settings.citeStyle : 'author'

/** השם שבו מכירים את המקור ברשימות @param {Source} s */
export const sourceName = s => [s.author, s.title].filter(Boolean).join(', ') || 'מקור בלי שם'

/** השורה המלאה ברשימת המקורות @param {Source} s */
export function fullSource(s) {
  const where = [s.place, s.publisher].filter(Boolean).join(': '),
    when = [where, s.year].filter(Boolean).join(', '),
    title = s.type === 'article' && s.title ? '״' + s.title + '״' : s.title,
    parts = [s.author, title, s.inside && 'בתוך: ' + s.inside, when, s.page && 'עמ׳ ' + s.page]
  return parts.filter(Boolean).join(', ') + '.'
}

/** @param {Source | undefined} s @param {string} page @param {string} style @param {number} n המספר ברשימה */
export function shortCite(s, page, style, n) {
  if (!s) return '(⚠ מקור חסר)'
  const at = page ? 'עמ׳ ' + page : ''
  if (style === 'num') return '[' + [n, at].filter(Boolean).join(', ') + ']'
  const name = style === 'title' ? [s.title || s.author] : [s.author || s.title, s.year]
  return '(' + [...name, at].filter(Boolean).join(', ') + ')'
}

const byName = new Intl.Collator('he', { numeric: true })
/** המקורות לפי הסדר שבו הם מופיעים ברשימה: לפי א״ב, ובציטוט לפי מספר – לפי ההופעה הראשונה בטקסט
 * @param {any} meta @param {string[]} cited המזהים לפי סדר הציטוטים @param {boolean} all גם מקורות שלא צוטטו */
export function orderSources(meta, cited, all) {
  const list = sourcesOf(meta),
    place = new Map([...new Set(cited)].map((id, i) => [id, i])),
    shown = list.filter(s => all || place.has(s.id)),
    alphabetic = (a, b) => byName.compare(sourceName(a), sourceName(b))
  if (citeStyle(meta) !== 'num') return shown.sort(alphabetic)
  const at = s => place.get(s.id) ?? Infinity
  return shown.sort((a, b) => (at(a) === at(b) ? alphabetic(a, b) : at(a) - at(b)))
}

/** @param {import('prosemirror-model').Node} doc @param {any} meta @returns {{ pos: number, attrs: Record<string, any> }[]} */
export function sourceUpdates(doc, meta) {
  /** @type {{ n: any, pos: number }[]} */
  const cites = [],
    /** @type {{ n: any, pos: number }[]} */
    lists = []
  doc.descendants((n, pos) => {
    if (n.type.name === 'cite') cites.push({ n, pos })
    else if (n.type.name === 'bib_block') lists.push({ n, pos })
    return true
  })
  if (!cites.length && !lists.length) return []
  const cited = cites.map(c => c.n.attrs.src),
    style = citeStyle(meta),
    numbers = new Map(orderSources(meta, cited, true).map((s, i) => [s.id, { s, n: i + 1 }]))
  const short = cites.map(({ n, pos }) => {
    const known = numbers.get(n.attrs.src)
    return { pos, old: n.attrs.cache, attrs: { cache: shortCite(known?.s, n.attrs.page, style, known?.n || 0) } }
  })
  const full = lists.map(({ n, pos }) => {
    const rows = orderSources(meta, cited, n.attrs.all),
      cache = rows.map((s, i) => (style === 'num' ? `[${i + 1}] ` : '') + fullSource(s))
    return { pos, old: n.attrs.cache, attrs: { cache } }
  })
  return [...short, ...full]
    .filter(u => JSON.stringify(u.old) !== JSON.stringify(u.attrs.cache))
    .map(({ pos, attrs }) => ({ pos, attrs }))
}
