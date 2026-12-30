// @ts-check
// שפת ההגהה של מילים מסומנות (Word: "הגדרת שפת הגהה") – הסימן בסכמה, וההמרה ל־w:lang ול־w:noProof ובחזרה.
// "בלי בדיקת איות" מכבה את הקו האדום של הדפדפן על הטקסט הזה; השפה עצמה משמשת את Word ואת ההקראה.
// שפה לסגנון שלם – doc/paraframe.js (langOf).

import { langOf } from './paraframe.js'

/** @type {Array<[string, string]>} */
export const TEXT_LANGS = [
  ['he', 'עברית'],
  ['yi', 'יידיש'],
  ['en', 'אנגלית'],
  ['none', 'בלי בדיקת איות']
]
/** @param {any} code */
const okLang = code => (TEXT_LANGS.some(([id]) => id === code) ? code : 'he')

export const LANG_MARK = {
  attrs: { code: { default: 'he' } },
  parseDOM: [{ tag: 'span[data-lang]', getAttrs: d => ({ code: okLang(d.getAttribute('data-lang')) }) }],
  toDOM(m) {
    const code = okLang(m.attrs.code)
    return ['span', { 'data-lang': code, ...(code === 'none' ? { spellcheck: 'false' } : { lang: code }) }, 0]
  }
}

// ---- Word ----
/** @type {Record<string, string>} */
const WORD_LANG = {
  he: '<w:lang w:bidi="he-IL"/>',
  yi: '<w:lang w:bidi="yi-Hebr"/>',
  en: '<w:lang w:val="en-US" w:bidi="en-US"/>'
}
/** ממלא את noProof או lang של ‎w:rPr @param {string | null | undefined} code @param {Record<string, string>} r */
export function langProps(code, r) {
  if (code === 'none') r.noProof = '<w:noProof/>'
  else if (code && WORD_LANG[code]) {
    r.lang = WORD_LANG[code]
    delete r.noProof
  }
  return r
}

/** השפה של ריצת Word. עברית היא ברירת המחדל בכל מסמך, ולכן אינה נרשמת כסימון; אנגלית – רק כשהיא נקבעה גם לטקסט העברי
 * @param {(name: string) => any} child @param {(el: any, name: string) => string | null} attr
 * @param {(name: string) => boolean} on @returns {string | null} */
export function langFrom(child, attr, on) {
  if (on('noProof')) return 'none'
  const bidi = child('lang') && attr(child('lang'), 'bidi')
  return /^yi/i.test(bidi || '') ? 'yi' : /^en/i.test(bidi || '') ? 'en' : null
}

/** מוריד סימון שפה שבא מהסגנון של הפסקה: ביצוא השפה של הסגנון נכתבת על כל ריצה
 * @param {any} doc @param {any} meta */
export function dropStyleLang(doc, meta) {
  const styles = [...Object.values(meta?.styles?.para || {}), ...Object.values(meta?.styles?.heading || {})]
  if (!styles.some(st => /** @type {any} */ (st)?.lang)) return doc
  const clean = (/** @type {any} */ node, /** @type {string} */ lang) => {
    if (node.isText) return node.mark(node.marks.filter(m => !(m.type.name === 'lang' && m.attrs.code === lang)))
    const own = node.isTextblock ? langOf(node, { settings: {}, ...meta }) : lang
    const kids = []
    node.forEach(c => kids.push(clean(c, own)))
    return node.type.create(node.attrs, kids, node.marks)
  }
  return clean(doc, '')
}
