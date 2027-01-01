// @ts-check
// תמונה שאי אפשר להציג: הקובץ שלה חסר, נמצא מחוץ למסמך או מסוג לא מוכר. במקומה עומד ציון, וה־XML שלה נשמר
const RELS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const MISSING = '[תמונה חסרה: הקובץ שלה לא נמצא במסמך]'

/** @param {Element} node @returns {Element | undefined} */
export const pictureOf = node =>
  node.getElementsByTagNameNS('*', 'blip')[0] || node.getElementsByTagNameNS('*', 'imagedata')[0]
/** הקשר לקובץ: בתוך המסמך, ואם אין – קישור החוצה @param {Element} pic */
const ridsOf = pic => ['embed', 'id', 'link', 'href'].map(name => pic.getAttributeNS(RELS, name)).filter(Boolean)

/** הציון של כל תמונה שלא נקראה, לפי הקשר שלה @param {any} read @param {Map<string, string>} images
 * @returns {Promise<(pic: Element) => string>} */
export async function lostPictures(read, images) {
  const rels = await read('word/_rels/document.xml.rels').catch(() => null),
    notes = new Map()
  for (const r of rels?.children || []) {
    const id = r.getAttribute('Id'),
      target = r.getAttribute('Target') || ''
    if (!/\/image$/.test(r.getAttribute('Type') || '') || images.has(id)) continue
    const name = decode(target.split(/[\\/]/).pop() || '')
    if (r.getAttribute('TargetMode') === 'External') {
      notes.set(id, `[תמונה מקושרת שאינה שמורה במסמך${name ? ': ' + name : ''}]`)
      continue
    }
    const path = target.startsWith('/') ? target.slice(1) : 'word/' + target.replace(/^\.\//, ''),
      there = await read(path, true).catch(() => null),
      type = /\.(\w+)$/.exec(name)?.[1]
    notes.set(id, there?.length ? `[תמונה${type ? ' מסוג ' + type.toUpperCase() : ''} שרושם לא מציג]` : MISSING)
  }
  return pic =>
    ridsOf(pic)
      .map(id => notes.get(id))
      .find(Boolean) || MISSING
}
/** @param {string} name */
function decode(name) {
  try {
    return decodeURIComponent(name)
  } catch {
    return name
  }
}
