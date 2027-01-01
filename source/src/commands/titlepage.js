// @ts-check
// דפי שער: הוספה, החלפת צורה, והעיטור של השער שבו הסמן. צורות השער הוותיקות (look) מצוירות ב־CSS; עיטור (art) בא
// מהספרייה, ומחליף את הציור של הצורה (ornaments/titleart.js)
import { TextSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { authorName } from '../doc/author.js'
import { findCover, isCover, pageAround } from '../doc/cover.js'
import { propsOf } from '../doc/docprops.js'
import { hebrewYear } from '../doc/hebrewdate.js'
import { schema } from '../doc/schema.js'
import { NO_TITLE } from '../doc/titletext.js'
import { cleanArt } from '../shared/ornaments/titleart.js'
import { newId } from '../util.js'
import { DECOR_ICONS } from '../ui/decoricons.js'
import { def } from './registry.js'
import { canWrite, commit } from './transaction.js'

/** @type {[string, string, string][]} */
export const TITLE_LOOKS = [
  ['plain', 'שער פשוט', '📖'],
  ['frame', 'שער במסגרת קלאסית', '🖼'],
  ['gate', 'שער גמרא (עמודים וקשת)', '🏛'],
  ['full', 'שער מלא: מחבר, הסכמות ושנה', '📜'],
  // דפים מיוחדים – עמוד שלם, בלי כותרת ובלי מספר
  ['dedication', 'דף הקדשה', '✿'],
  ['memorial', 'דף לעילוי נשמת', '🕯'],
  ['section', 'שער פנימי (חלק / מדור)', '❦'],
  ['blank', 'עמוד ריק', '▭']
]

/** שורה בדף שער @param {string} text @param {number} size @param {any} [extra] */
export const titleLine = (text, size, extra = {}) =>
  schema.nodes.paragraph.create(
    { id: newId(), align: 'center', size, lineMin: Math.round(size * 1.25), ...extra },
    text ? schema.text(text) : null
  )
/** שם הספר, או מקום לכתוב אותו */
export const bookTitle = () => bookNames().title || NO_TITLE
/** מה שידוע על הספר, לשורות של השער; מה שחסר – ריק @returns {import('../doc/titletext.js').BookNames} */
export function bookNames() {
  const { meta } = docState,
    props = propsOf(meta)
  return {
    title: meta?.title && meta.title !== 'חיבור חדש' ? meta.title : '',
    author: props.author || (props.anonymous ? '' : authorName()),
    year: hebrewYear()
  }
}

/** התוכן ההתחלתי של כל צורה @param {string} look */
function titleText(look) {
  const P = titleLine,
    t = bookTitle(),
    year = hebrewYear()
  return {
    plain: () => [
      P(t, 36, { spaceAfter: 18 }),
      P('על ענייני…', 16, { spaceAfter: 36 }),
      P('חובר על ידי', 13),
      P('שם המחבר', 18, { spaceAfter: 48 }),
      P(`מקום · שנת ${year}`, 13)
    ],
    frame: () => [
      P('ספר', 15, { spaceAfter: 4 }),
      P(t, 38, { spaceAfter: 14 }),
      P('❦', 16, { spaceAfter: 14 }),
      P('על ענייני…', 16, { spaceAfter: 30 }),
      P('חוברו ונערכו בעזה״י', 13),
      P('על ידי', 13),
      P('שם המחבר', 18, { spaceAfter: 40 }),
      P('מקום', 13),
      P(`שנת ${year} לפ״ק`, 13)
    ],
    gate: () => [
      P('ספר', 16, { spaceAfter: 2 }),
      P(t, 40, { spaceAfter: 12 }),
      P('על ענייני…', 15, { spaceAfter: 10 }),
      P('עם פירושים וחידושים', 13, { spaceAfter: 26 }),
      P('חוברו על ידי', 12),
      P('שם המחבר', 17, { spaceAfter: 30 }),
      P('נדפס בשנת', 12),
      P(`${year} לפ״ק`, 14)
    ],
    dedication: () => [
      P('❦', 18, { spaceAfter: 20 }),
      P('הספר מוקדש', 15, { spaceAfter: 12 }),
      P('לכבוד הורי היקרים', 20, { spaceAfter: 10 }),
      P('שיחיו לאורך ימים ושנים טובות', 14, { spaceAfter: 20 }),
      P('❦', 18)
    ],
    memorial: () => [
      P('לעילוי נשמת', 17, { spaceAfter: 16 }),
      P('אבי מורי', 14),
      P('ר׳ … ב״ר … ז״ל', 22, { spaceAfter: 10 }),
      P('נלב״ע … לחודש … תשפ״…', 13, { spaceAfter: 18 }),
      P('ת.נ.צ.ב.ה.', 15)
    ],
    section: () => [P('חלק ראשון', 30, { spaceAfter: 18 }), P('❦', 18, { spaceAfter: 18 }), P('שם החלק', 20)],
    blank: () => [P('', 12)],
    full: () => [
      P('ספר', 15),
      P(t, 38, { spaceAfter: 10 }),
      P('והוא חיבור על…', 15, { spaceAfter: 6 }),
      P('בו יבוארו…', 13, { spaceAfter: 18 }),
      P('❦  ❦  ❦', 13, { spaceAfter: 18 }),
      P('חוברו ונערכו בעזה״י על ידי', 13),
      P('שם המחבר', 19, { spaceAfter: 6 }),
      P('בן לאאמו״ר…', 12, { spaceAfter: 20 }),
      P('ונלוו אליו הסכמות גדולי ישראל שליט״א', 13, { spaceAfter: 30 }),
      P('יוצא לאור על ידי…', 12),
      P(`מקום · שנת ${year} לפ״ק`, 13)
    ]
  }[look]()
}
/** השורה שנבחרת אחרי ההוספה, כדי שההקלדה תחליף אותה */
const FIRST = { plain: 0, section: 0, blank: 0, dedication: 2, memorial: 2 }

/** צעד ביטול לעצמו, גם כשמנסים כמה עיטורים מהר @param {import('prosemirror-state').Transaction} tr */
const ownStep = tr => tr.setMeta('closeHistory$', true)

/** הדף שבו הסמן: שער, הקדשה או עמוד ריק */
export const currentTitle = () => docState.view && pageAround(docState.view.state.selection.$from)
/** השער של החיבור */
export const bookCover = () => docState.view && findCover(docState.view.state.doc, docState.view.state.selection.$from)

/** מקום לדף חדש: שער – בראש החיבור; דף אחר – אחרי הדף שבו הסמן, או לפני הפסקה שלו @param {string} look */
function placeFor(look) {
  const { $from } = docState.view.state.selection,
    around = pageAround($from)
  if (isCover(look)) return 0
  return around ? around.pos + around.node.nodeSize : $from.depth === 0 ? $from.pos : $from.before(1)
}

/** מוסיף דף שער או דף מיוחד, בצעד אחד
 * @param {{ look?: string, art?: any, lines?: import('prosemirror-model').Node[], pick?: number, at?: number }} title
 * lines – פסקאות (titleLine); pick – השורה שתיבחר; at – מקום אחר בחיבור, בין שני בלוקים */
export function insertTitle({ look = 'plain', art = null, lines = titleText(look), pick = FIRST[look] ?? 1, at }) {
  const v = docState.view
  if (!canWrite(v)) return false
  const node = schema.nodes.title_page.create({ id: newId(), look, art: cleanArt(art) }, lines),
    line = Math.min(pick, node.childCount - 1),
    pos = at ?? placeFor(look),
    tr = ownStep(v.state.tr).insert(pos, node),
    start = pos + 2 + node.children.slice(0, line).reduce((sum, n) => sum + n.nodeSize, 0)
  tr.setSelection(TextSelection.create(tr.doc, start, start + node.child(line).content.size))
  return commit(v, tr)
}

/** משנה את הדף שבו הסמן (או דף אחר, page), בצעד אחד ובלי לגעת בטקסט. כשאין דף כזה – false
 * @param {{ look?: string, art?: any }} attrs @param {import('../doc/cover.js').Page | null} [page] */
export function changeTitle(attrs, page = currentTitle()) {
  const v = docState.view
  if (!page || !canWrite(v)) return false
  return commit(v, ownStep(v.state.tr).setNodeMarkup(page.pos, null, { ...page.node.attrs, ...attrs }))
}
/** מוסיף או משנה פרטים בעיטור של השער שבו הסמן. ערך null מסיר את הפרט, ו־setTitleArt(null) – את כל העיטור
 * @param {Partial<Record<keyof import('../shared/ornaments/titleart.js').TitleArt, any>> | null} patch */
export const setTitleArt = patch =>
  changeTitle({ art: patch && cleanArt({ ...cleanArt(currentTitle()?.node.attrs.art), ...patch }) })

/** דף מאותו סוג שכבר נמצא מקבל את הצורה החדשה, והטקסט שלו נשאר @param {string} look */
function titlePage(look) {
  if (!canWrite(docState.view)) return false
  const around = currentTitle(),
    page = isCover(look) ? bookCover() : around && !isCover(around.node.attrs.look) ? around : null
  if (!changeTitle({ look, art: null }, page)) return insertTitle({ look })
  services.toast('צורת השער: ' + TITLE_LOOKS.find(x => x[0] === look)?.[1])
  return true
}
/** חלון התבניות: דף חדש, או עיצוב אחר לדף שבו הסמן */
function titleGallery() {
  if (docState.meta?.leaflet) return services.toast('בעלון אין דפי שער.')
  import('../ui/titles/gallery.js').then(m => m.titleGallery())
}
def('title_gallery', 'דפי שער ודפים מיוחדים…', 'הוספה', titleGallery, {
  short: 'דף שער',
  icon: DECOR_ICONS.title,
  desc: 'בחירת דף שער, הקדשה, הסכמות ועוד מתוך תצוגה עם שם הספר שלכם. כשהסמן בדף כזה – גם החלפת העיצוב שלו'
})
def('title_page', 'דף שער', 'הוספה', () => titlePage('plain'), { icon: '📖' })
for (const [k, n, ic] of TITLE_LOOKS)
  def('title_page_' + k, n, 'הוספה', () => titlePage(k), {
    icon: ic,
    desc: isCover(k)
      ? 'מוסיף דף שער בראש החיבור. אם כבר יש שער – מחליף את צורתו בלי לגעת בטקסט'
      : 'מוסיף דף כזה לפני הפסקה שבסמן. כשהסמן בתוך דף מיוחד אחר – מחליף את צורתו'
  })
