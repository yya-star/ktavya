// © רושם
// @ts-check
// מראי המקומות שכתובים בחיבור: פסוקים, דפים בש"ס, וסימנים בטור ובשולחן ערוך. רק מה שכתוב במפורש; שום דבר לא מושלם מהידע
// של התוכנה, ומה שלא ברור (כמו "שם") נשאר בחוץ. ספרייה משותפת: לא תלויה בעורך, במסמך או בדפדפן (docs/shared-libs.md)
import { readGematria } from './gematria.js'

const BIBLE =
  'בראשית|שמות|ויקרא|במדבר|דברים|יהושע|שופטים|שמואל א|שמואל ב|מלכים א|מלכים ב|ישעיה|ירמיה|יחזקאל|הושע|יואל|עמוס|עובדיה|יונה|מיכה|נחום|חבקוק|צפניה|חגי|זכריה|מלאכי|תהלים|משלי|איוב|שיר השירים|רות|איכה|קהלת|אסתר|דניאל|עזרא|נחמיה|דברי הימים א|דברי הימים ב'.split(
    '|'
  )
const SHAS =
  'ברכות|שבת|עירובין|פסחים|שקלים|יומא|סוכה|ביצה|ראש השנה|תענית|מגילה|מועד קטן|חגיגה|יבמות|כתובות|נדרים|נזיר|סוטה|גיטין|קידושין|בבא קמא|בבא מציעא|בבא בתרא|סנהדרין|מכות|שבועות|עבודה זרה|הוריות|זבחים|מנחות|חולין|בכורות|ערכין|תמורה|כריתות|מעילה|תמיד|נדה'.split(
    '|'
  )
const TUR = ['אורח חיים', 'יורה דעה', 'אבן העזר', 'חושן משפט']
/** כתיב אחר, וראשי תיבות ← השם שברשימה @type {Record<string, string>} */
const ALSO = {
  תהילים: 'תהלים',
  ישעיהו: 'ישעיה',
  ירמיהו: 'ירמיה',
  'שה״ש': 'שיר השירים',
  'דה״י א': 'דברי הימים א',
  'דה״י ב': 'דברי הימים ב',
  'דהי״א': 'דברי הימים א',
  'דהי״ב': 'דברי הימים ב',
  'שמו״א': 'שמואל א',
  'שמו״ב': 'שמואל ב',
  'מל״א': 'מלכים א',
  'מל״ב': 'מלכים ב',
  'ר״ה': 'ראש השנה',
  'מו״ק': 'מועד קטן',
  'ב״ק': 'בבא קמא',
  'ב״מ': 'בבא מציעא',
  'ב״ב': 'בבא בתרא',
  'ע״ז': 'עבודה זרה',
  קדושין: 'קידושין',
  ערובין: 'עירובין',
  'או״ח': 'אורח חיים',
  'יו״ד': 'יורה דעה',
  'אה״ע': 'אבן העזר',
  'אבהע״ז': 'אבן העזר',
  'חו״מ': 'חושן משפט'
}
const QUOTE = '["”״\'׳]'
/** הביטוי של כל השמות, הארוך קודם @param {string[]} list */
const names = list =>
  [...list, ...Object.keys(ALSO).filter(k => list.includes(ALSO[k]))]
    .sort((a, b) => b.length - a.length)
    .map(n => n.replace(/״/g, `(?:''|${QUOTE})`).replace(/ /g, '\\s+'))
    .join('|')
const NUM = `[א-ת]{1,3}(?:${QUOTE}[א-ת])?${QUOTE}?`
// לפני השם יכולות לבוא אותיות שימוש ("ובתהלים"), ולא מילה אחרת
const START = `(?<![א-ת״"'׳])[ובכלמדש]{0,3}?`
const END = `(?![א-ת״"'׳])`

// בראשית א, ב · תהלים קיט, א-ח · שמות פרק כ פסוק ב
const VERSE = new RegExp(
  `${START}(${names(BIBLE)})${QUOTE}?,?\\s+(?:פרק\\s+)?(${NUM})\\s*[,:\\s]\\s*(?:פסוק(?:ים)?\\s+)?(${NUM})(?:\\s*[-–־]\\s*(${NUM}))?${END}`,
  'g'
)
// ברכות ב ע"א · שבת דף ל, ב · (ב"מ נט:) · דף ק.
const DAF = new RegExp(
  `${START}(${names(SHAS)}),?\\s+(דף\\s+)?(${NUM})\\s*(?:([.:])(?=[\\s,;)\\]]|$)|,?\\s*(?:ע${QUOTE}?|עמוד\\s+)([אב])${QUOTE}?${END}|,\\s*([אב])${QUOTE}?${END})`,
  'g'
)
// או"ח סימן שכח סעיף ב · יו"ד סי' א ס"ב
const SIMAN = new RegExp(
  `${START}(${names(TUR)}),?\\s+(?:סימן\\s+|סי${QUOTE}?\\s*)(${NUM})(?:,?\\s+(?:סעיף\\s+|סעי?${QUOTE}?\\s+|ס${QUOTE})(${NUM}))?${END}`,
  'g'
)
const ORDER = [...BIBLE, ...SHAS, ...TUR]

const plain = (/** @type {string | undefined} */ t) => (t || '').replace(/["”'׳״]/g, '')
const nameOf = (/** @type {string} */ text) => {
  const n = text.replace(/\s+/g, ' ').replace(/''|["”'׳]/g, '״')
  return ALSO[n] || n
}
/** המקום בתוך סוגריים שעוד לא נסגרו @param {string} text @param {number} at */
const bracketed = (text, at) => {
  const before = text.slice(Math.max(0, at - 200), at)
  return (
    Math.max(before.lastIndexOf('('), before.lastIndexOf('[')) >
    Math.max(before.lastIndexOf(')'), before.lastIndexOf(']'))
  )
}

/** @typedef {{ from: number, to: number, kind: string, name: string, place: string, a: string, b: string }} SourceRef
 *   a, b – המספרים: פרק ופסוק, דף ועמוד, סימן וסעיף */

/** @param {string} text @returns {SourceRef[]} לפי הסדר */
export function sourcesIn(text) {
  /** @type {SourceRef[]} */
  const out = []
  const add = (
    /** @type {RegExpMatchArray} */ m,
    /** @type {string} */ kind,
    /** @type {string} */ place,
    /** @type {string} */ a,
    b = ''
  ) => {
    // מילה שאינה מספר כתוב כהלכתו: "שבת היא"
    if (!readGematria(a) || (b && !readGematria(b))) return
    const from = m.index || 0
    out.push({ from, to: from + m[0].length, kind, name: nameOf(m[1]), place, a, b })
  }
  for (const m of text.matchAll(VERSE)) {
    if (!/[,:]|פרק|פסוק/.test(m[0].slice(m[1].length))) continue
    const [a, b, last] = m.slice(2).map(plain)
    add(m, 'תנ״ך', `${a}, ${b}${last ? '–' + last : ''}`, a, b)
  }
  for (const m of text.matchAll(DAF)) {
    // נקודה או נקודתיים יכולות להיות גם סוף של משפט, ולכן רק אחרי "דף" או בתוך סוגריים
    if (m[4] && !m[2] && !bracketed(text, m.index)) continue
    const a = plain(m[3]),
      b = m[4] ? (m[4] === '.' ? 'א' : 'ב') : m[5] || m[6]
    add(m, 'ש״ס', `${a} ע״${b}`, a, b)
  }
  for (const m of text.matchAll(SIMAN)) {
    const [a, b] = m.slice(2).map(plain)
    add(m, 'טור ושו״ע', `סימן ${a}${b ? ' סעיף ' + b : ''}`, a, b)
  }
  return out.sort((x, y) => x.from - y.from)
}

/** לפי סדר הספרים, ובתוכם לפי המספר. at – כל המופעים, לפי סדר הטקסטים
 * @param {string[]} texts @returns {{ kind: string, name: string, places: { place: string, at: { text: number, from: number, to: number }[] }[] }[]} */
export function collectSources(texts) {
  /** @type {Map<string, SourceRef & { at: { text: number, from: number, to: number }[] }>} */
  const all = new Map()
  texts.forEach((t, text) => {
    for (const s of sourcesIn(t)) {
      const key = s.name + '|' + s.place,
        one = all.get(key) || { ...s, at: [] }
      one.at.push({ text, from: s.from, to: s.to })
      all.set(key, one)
    }
  })
  const books = []
  for (const s of [...all.values()].sort(
    (x, y) =>
      ORDER.indexOf(x.name) - ORDER.indexOf(y.name) ||
      readGematria(x.a) - readGematria(y.a) ||
      readGematria(x.b) - readGematria(y.b)
  )) {
    if (books.at(-1)?.name !== s.name) books.push({ kind: s.kind, name: s.name, places: [] })
    books.at(-1)?.places.push({ place: s.place, at: s.at })
  }
  return books
}
