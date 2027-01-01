// @ts-check
// תבניות של דפי שער ודפים מיוחדים: לכל תבנית עיטור (ornaments/titleart.js) וטקסט התחלתי. הטקסט הוא מקום לכתוב בו בלבד.
// תבנית חדשה – רשומה אחת כאן. מסגרת או שער חדשים בספרייה מקבלים תבנית מעצמם (allTemplates)
import { FRAME_KINDS } from '../shared/ornaments/titleart.js'
import { ornamentsOf } from '../shared/ornaments/registry.js'

/** שורה: הטקסט ({title}, {author}, {year} מתחלפים), הגודל בנקודות בספר רגיל, והפרטים. before, after – רווח בנקודות;
 * end – סוף קבוצה: בשער פרוש המקום הפנוי מתחלק בין הקבוצות; track – ריווח אותיות באלפיות; rule – קו בצבע העיטור;
 * wrap – שם ארוך יורד לשתי שורות במקום לקטון
 * @typedef {{ before?: number, after?: number, end?: boolean, bold?: boolean, track?: number, align?: 'right' | 'left' | 'justify',
 *   rule?: 'top' | 'bottom', lh?: number, wrap?: boolean }} LineLook */
/** @typedef {[string, number, LineLook?]} TitleLine */
/** look – הצורה שנשמרת בצומת, לתאימות עם גרסאות שאין בהן עיטור; היא גם אומרת אם הדף הוא השער של החיבור (cover.js)
 * @typedef {{ id: string, name: string, group: string, look: string, text: string,
 *   art?: import('../shared/ornaments/titleart.js').TitleArt }} TitleTemplate */

/** @type {[string, string][]} */
export const TEMPLATE_GROUPS = [
  ['classic', 'שער קלאסי'],
  ['ornate', 'שער מעוטר'],
  ['gate', 'שער עמודים'],
  ['modern', 'שער מודרני'],
  ['half', 'חצי שער'],
  ['section', 'שער פנימי'],
  ['dedication', 'הקדשה'],
  ['memorial', 'לעילוי נשמת'],
  ['approbations', 'הסכמות'],
  ['thanks', 'תודות'],
  ['imprint', 'גב השער'],
  ['blank', 'עמוד ריק']
]

/** @type {Record<string, string>} */
const LOOKS = {
  ...{ classic: 'plain', ornate: 'plain', gate: 'gate', modern: 'plain' },
  ...{ section: 'section', dedication: 'dedication', memorial: 'memorial', blank: 'blank' }
}

const TITLE = '{title}'
const AUTHOR = '{author}'
/** @type {Record<string, TitleLine[]>} */
export const TEXTS = {
  classic: [
    ['ספר', 17, { track: 120, before: 14, after: 6 }],
    [TITLE, 46, { bold: true, after: 10 }],
    ['על ענייני…', 18, { end: true }],
    ['חובר ונערך בעזה״י על ידי', 13, { after: 5 }],
    [AUTHOR, 22, { bold: true, after: 4 }],
    ['בן לאאמו״ר…', 13, { end: true }],
    ['מקום', 13, { after: 2 }],
    ['שנת {year} לפ״ק', 14]
  ],
  full: [
    ['ספר', 16, { track: 120, before: 12, after: 6 }],
    [TITLE, 42, { bold: true, after: 10 }],
    ['והוא חיבור על…', 16, { after: 3 }],
    ['בו יבוארו…', 13, { end: true }],
    ['חוברו ונערכו בעזה״י על ידי', 13, { after: 5 }],
    [AUTHOR, 21, { bold: true, after: 4 }],
    ['בן לאאמו״ר…', 12, { end: true }],
    ['ונלוו אליו הסכמות גדולי ישראל שליט״א', 13, { end: true }],
    ['יוצא לאור על ידי…', 12, { after: 2 }],
    ['מקום · שנת {year} לפ״ק', 13]
  ],
  // פתח השער צר, ולכן הגדלים כאן יחסיים אליו: שם ארוך עומד בשתי שורות
  gate: [
    ['ספר', 23, { track: 120, before: 8, after: 5 }],
    [TITLE, 62, { bold: true, wrap: true, after: 10 }],
    ['על ענייני…', 21, { after: 4 }],
    ['עם פירושים וחידושים', 17, { end: true }],
    ['חוברו על ידי', 17, { after: 5 }],
    [AUTHOR, 28, { bold: true, end: true }],
    ['נדפס בשנת', 16, { after: 2 }],
    ['{year} לפ״ק', 20]
  ],
  modern: [
    [TITLE, 50, { bold: true, before: 40, after: 12 }],
    ['על ענייני…', 17, { end: true }],
    [AUTHOR, 21, { end: true }],
    ['מקום · {year}', 12, { track: 60 }]
  ],
  modernSide: [
    [AUTHOR, 17, { align: 'right', end: true }],
    [TITLE, 52, { bold: true, align: 'right', rule: 'bottom', after: 12 }],
    ['על ענייני…', 17, { align: 'right', end: true }],
    ['מקום · {year}', 12, { align: 'right', track: 60 }]
  ],
  half: [[TITLE, 26, { bold: true, before: 110 }]],
  halfAuthor: [
    [TITLE, 28, { bold: true, after: 14 }],
    [AUTHOR, 15]
  ],
  section: [
    ['חלק ראשון', 36, { bold: true, after: 18 }],
    ['שם החלק', 22]
  ],
  sectionRuled: [
    ['חלק ראשון', 36, { bold: true, rule: 'top', after: 18 }],
    ['שם החלק', 22, { rule: 'bottom' }]
  ],
  sectionFull: [
    ['ספר ' + TITLE, 14, { after: 26 }],
    ['חלק ראשון', 36, { bold: true, after: 14 }],
    ['שם החלק', 22, { after: 26 }],
    ['ובו יבוארו…', 14]
  ],
  dedication: [
    ['הספר מוקדש', 16, { after: 16 }],
    ['לכבוד הורי היקרים', 26, { bold: true, after: 14 }],
    ['שיחיו לאורך ימים ושנים טובות', 15]
  ],
  donor: [
    ['הוצאת הספר נתרמה על ידי', 15, { after: 14 }],
    ['שם התורם', 26, { bold: true, after: 14 }],
    ['להצלחתו ולהצלחת בני ביתו', 15, { after: 22 }],
    ['בהוקרה, …', 13]
  ],
  memorial: [
    ['לעילוי נשמת', 18, { after: 18 }],
    ['אבי מורי', 15, { after: 6 }],
    ['ר׳ … ב״ר … ז״ל', 27, { bold: true, after: 12 }],
    ['נלב״ע … לחודש … תשפ״…', 14, { after: 26 }],
    ['ת.נ.צ.ב.ה.', 16, { track: 60 }]
  ],
  memorials: [
    ['לעילוי נשמת', 24, { bold: true, before: 14, end: true }],
    ['ר׳ … ב״ר … ז״ל', 18, { after: 3 }],
    ['נלב״ע … לחודש …', 12, { end: true }],
    ['מרת … ב״ר … ע״ה', 18, { after: 3 }],
    ['נלב״ע … לחודש …', 12, { end: true }],
    ['ר׳ … ב״ר … ז״ל', 18, { after: 3 }],
    ['נלב״ע … לחודש …', 12, { end: true }],
    ['ת.נ.צ.ב.ה.', 16, { track: 60 }]
  ],
  approbations: [
    ['הסכמות', 40, { bold: true, after: 14 }],
    ['ומכתבי ברכה', 20, { after: 20 }],
    ['מגדולי ישראל שליט״א', 15]
  ],
  letter: [
    ['הסכמת הרב … שליט״א', 22, { bold: true, after: 5 }],
    ['רב ואב״ד …', 14, { after: 26 }],
    ['ב״ה, יום … לחודש … {year}', 12, { align: 'left', after: 14 }],
    ['כאן יבוא נוסח ההסכמה…', 14, { align: 'justify', lh: 1.5, after: 60 }],
    ['החותם…', 14, { align: 'left', after: 4 }],
    ['שם הרב', 17, { bold: true, align: 'left' }]
  ],
  thanks: [
    ['תודות', 32, { bold: true, after: 24 }],
    ['תודתי נתונה לכל מי שסייע בהכנת הספר ובהוצאתו לאור', 15, { lh: 1.5, after: 20 }],
    ['שם – על העריכה', 14, { after: 5 }],
    ['שם – על ההגהה', 14, { after: 5 }],
    ['שם – על העימוד והעיצוב', 14, { after: 24 }],
    [AUTHOR, 16, { bold: true }]
  ],
  imprint: [
    [TITLE, 17, { bold: true, after: 3 }],
    [AUTHOR, 13, { end: true }],
    ['© כל הזכויות שמורות למחבר', 13, { bold: true, after: 3 }],
    ['אין להעתיק או להדפיס מן הספר בלי רשות בכתב', 12, { end: true }],
    ['מהדורה ראשונה · {year}', 12, { after: 3 }],
    ['עריכה: …', 12, { after: 3 }],
    ['עימוד: …', 12, { after: 3 }],
    ['הדפסה: …', 12, { end: true }],
    ['להשגת הספר: …', 12, { after: 3 }],
    ['טלפון: … · דוא״ל: …', 12]
  ],
  imprintSide: [
    [TITLE, 17, { bold: true, align: 'right', rule: 'bottom', after: 6 }],
    [AUTHOR, 13, { align: 'right', end: true }],
    ['מהדורה ראשונה · {year}', 12, { align: 'right', after: 3 }],
    ['עריכה: …', 12, { align: 'right', after: 3 }],
    ['עימוד: …', 12, { align: 'right', after: 3 }],
    ['הדפסה: …', 12, { align: 'right', after: 14 }],
    ['להשגת הספר: …', 12, { align: 'right', after: 3 }],
    ['טלפון: … · דוא״ל: …', 12, { align: 'right', after: 14 }],
    ['© כל הזכויות שמורות למחבר', 12, { align: 'right' }]
  ],
  blank: [['', 12]]
}

const spread = /** @type {const} */ ('spread')
/** @type {TitleTemplate[]} */
export const TEMPLATES = [
  t('classic', 'classic', 'קווים וכתר', 'classic', { frame: 'crown-rule', place: spread }),
  t('classic-full', 'classic', 'מסגרת עלים, טקסט מלא', 'full', { frame: 'laurel', size: 8, place: spread }),
  t('classic-lines', 'classic', 'קווים בראש ובסיום', 'classic', {
    head: 'divider-diamonds',
    tail: 'divider-diamonds',
    color: '#333333',
    place: spread
  }),
  t('classic-plain', 'classic', 'בלי עיטור', 'classic', { place: spread }),

  t('ornate-crown', 'ornate', 'כתר ופינות סלסול', 'classic', {
    frame: 'corner-scroll',
    head: 'head-crown',
    tail: 'tail-spray',
    place: spread
  }),
  t('ornate-laurel', 'ornate', 'זר עלים וכתר', 'classic', {
    frame: 'laurel',
    head: 'head-crown',
    tail: 'tail-spray',
    color: '#2d5a3a',
    place: spread
  }),
  t('ornate-arcade', 'ornate', 'קשתות ומדרגות', 'full', {
    frame: 'corner-steps',
    head: 'head-arcade',
    tail: 'tail-steps',
    color: '#5a3d1e',
    place: spread
  }),

  t('gate-arch', 'gate', 'קשת ועמודים', 'gate', { frame: 'gate-arch', color: '#5a3d1e', place: spread }),
  t('gate-twisted', 'gate', 'עמודים מפותלים', 'gate', { frame: 'gate-twisted', color: '#1f3f66', place: spread }),

  t('modern-side', 'modern', 'שם מיושר לימין', 'modernSide', { color: '#1d4e89', place: spread }),
  t('modern-steps', 'modern', 'פינות מדורגות', 'modern', { frame: 'corner-steps', color: '#1d4e89', place: spread }),
  t('modern-tail', 'modern', 'סיום מדורג', 'modern', { tail: 'tail-steps', color: '#8a1c1c', place: spread }),

  t('half', 'half', 'שם הספר בלבד', 'half', { place: 'top' }),
  t('half-leaf', 'half', 'שם, מחבר וענף', 'halfAuthor', { tail: 'divider-leaf' }),

  t('section', 'section', 'שני קווים', 'sectionRuled', { color: '#6b4a22' }),
  t('section-frame', 'section', 'במסגרת', 'sectionFull', { frame: 'crown-rule' }),
  t('section-corners', 'section', 'פינות סלסול', 'section', { frame: 'corner-scroll' }),

  t('dedication', 'dedication', 'זר עלים', 'dedication', { frame: 'laurel', color: '#8a6a3a' }),
  t('dedication-spray', 'dedication', 'ענפים בראש ובסיום', 'dedication', {
    head: 'divider-leaf',
    tail: 'divider-leaf',
    color: '#8a6a3a'
  }),
  t('dedication-donor', 'dedication', 'לתורם הספר', 'donor', { frame: 'corner-scroll', color: '#8a6a3a' }),

  t('memorial', 'memorial', 'פינות כהות', 'memorial', { frame: 'corner-steps', color: '#222222' }),
  t('memorial-frame', 'memorial', 'קווים ועלים', 'memorial', { frame: 'laurel', color: '#444444' }),
  t('memorial-names', 'memorial', 'כמה שמות', 'memorials', { frame: 'corner-steps', color: '#222222', place: spread }),

  t('approbations', 'approbations', 'שער להסכמות', 'approbations', { frame: 'crown-rule' }),
  t('approbation-letter', 'approbations', 'מכתב הסכמה', 'letter', { head: 'divider-leaf', place: 'top' }),

  t('thanks', 'thanks', 'דברי תודה', 'thanks', { head: 'divider-leaf', tail: 'tail-spray' }),

  t('imprint', 'imprint', 'באמצע השורה', 'imprint', { tail: 'divider-diamonds', color: '#333333', place: spread }),
  t('imprint-side', 'imprint', 'מיושר לימין', 'imprintSide', { color: '#333333', place: spread }),

  t('blank', 'blank', 'עמוד ריק', 'blank', null)
]

/** @param {string} id @param {string} group @param {string} name @param {string} text
 * @param {import('../shared/ornaments/titleart.js').TitleArt | null} art @returns {TitleTemplate} */
function t(id, group, name, text, art) {
  return { id, name, group, look: LOOKS[group] || 'page', text, ...(art ? { art } : {}) }
}

/** התבניות, ואחריהן תבנית לכל מסגרת, שער או פינה מהספרייה שאין להם אחת כזאת @returns {TitleTemplate[]} */
export function allTemplates() {
  const used = new Set(TEMPLATES.map(x => x.art?.frame))
  const more = ornamentsOf(...FRAME_KINDS)
    .filter(rec => !used.has(rec.id))
    .map(rec => {
      const gate = rec.kind === 'gate'
      return t('frame-' + rec.id, gate ? 'gate' : 'ornate', rec.name, gate ? 'gate' : 'classic', {
        frame: rec.id,
        place: spread
      })
    })
  const all = [...TEMPLATES, ...more]
  return TEMPLATE_GROUPS.flatMap(([group]) => all.filter(x => x.group === group))
}
