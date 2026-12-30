// @ts-check
// דפי שער: הוספה, החלפת צורה, והעיטור של השער שבו הסמן. צורות השער הוותיקות (look) מצוירות ב־CSS; עיטור (art) בא
// מהספרייה, ומחליף את הציור של הצורה (ornaments/titleart.js)
import { TextSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { schema } from '../doc/schema.js'
import { cleanArt } from '../ornaments/titleart.js'
import { newId } from '../util.js'
import { def } from './registry.js'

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
  schema.nodes.paragraph.create({ id: newId(), align: 'center', size, ...extra }, text ? schema.text(text) : null)
/** שם הספר, או מקום לכתוב אותו */
export const bookTitle = () =>
  docState.meta?.title && docState.meta.title !== 'חיבור חדש' ? docState.meta.title : 'שם הספר'

/** התוכן ההתחלתי של כל צורה @param {string} look */
function titleText(look) {
  const P = titleLine,
    t = bookTitle()
  return {
    plain: () => [
      P(t, 36, { spaceAfter: 18 }),
      P('על ענייני…', 16, { spaceAfter: 36 }),
      P('חובר על ידי', 13),
      P('שם המחבר', 18, { spaceAfter: 48 }),
      P('מקום · שנת תשפ״ז', 13)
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
      P('שנת תשפ״ז לפ״ק', 13)
    ],
    gate: () => [
      P('ספר', 16, { spaceAfter: 2 }),
      P(t, 40, { spaceAfter: 12 }),
      P('על ענייני…', 15, { spaceAfter: 10 }),
      P('עם פירושים וחידושים', 13, { spaceAfter: 26 }),
      P('חוברו על ידי', 12),
      P('שם המחבר', 17, { spaceAfter: 30 }),
      P('נדפס בשנת', 12),
      P('תשפ״ז לפ״ק', 14)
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
      P('מקום · שנת תשפ״ז לפ״ק', 13)
    ]
  }[look]()
}
/** השורה שנבחרת אחרי ההוספה, כדי שההקלדה תחליף אותה */
const FIRST = { plain: 0, section: 0, blank: 0, dedication: 2, memorial: 2 }

/** צעד ביטול לעצמו, גם כשמנסים כמה עיטורים מהר @param {import('prosemirror-state').Transaction} tr */
const ownStep = tr => tr.setMeta('closeHistory$', true)

/** דף השער שבו הסמן @returns {{ node: import('prosemirror-model').Node, pos: number } | null} */
export function currentTitle() {
  const $p = docState.view?.state.selection.$from
  for (let d = $p?.depth || 0; d > 0; d--)
    if ($p.node(d).type.name === 'title_page') return { node: $p.node(d), pos: $p.before(d) }
  return null
}

/** מוסיף דף שער לפני הפסקה שבה הסמן, בצעד אחד
 * @param {{ look?: string, art?: any, lines?: import('prosemirror-model').Node[], pick?: number }} title
 * lines – פסקאות (titleLine); pick – השורה שתיבחר */
export function insertTitle({ look = 'plain', art = null, lines = titleText(look), pick = FIRST[look] ?? 1 }) {
  const v = docState.view,
    $p = v.state.selection.$from,
    node = schema.nodes.title_page.create({ id: newId(), look, art: cleanArt(art) }, lines),
    at = Math.min(pick, node.childCount - 1),
    pos = $p.depth === 0 ? $p.pos : $p.before(1),
    tr = ownStep(v.state.tr).insert(pos, node),
    start = pos + 2 + node.children.slice(0, at).reduce((sum, n) => sum + n.nodeSize, 0)
  tr.setSelection(TextSelection.create(tr.doc, start, start + node.child(at).content.size))
  v.dispatch(tr.scrollIntoView())
  v.focus()
  return true
}

/** משנה את דף השער שבו הסמן, בצעד אחד ובלי לגעת בטקסט. כשהסמן לא בשער – false
 * @param {{ look?: string, art?: any }} attrs */
export function changeTitle(attrs) {
  const at = currentTitle(),
    v = docState.view
  if (!at) return false
  v.dispatch(ownStep(v.state.tr).setNodeMarkup(at.pos, null, { ...at.node.attrs, ...attrs }))
  v.focus()
  return true
}
/** מוסיף או משנה פרטים בעיטור של השער שבו הסמן. ערך null מסיר את הפרט, ו־setTitleArt(null) – את כל העיטור
 * @param {Partial<Record<keyof import('../ornaments/titleart.js').TitleArt, any>> | null} patch */
export const setTitleArt = patch =>
  changeTitle({ art: patch && cleanArt({ ...cleanArt(currentTitle()?.node.attrs.art), ...patch }) })

/** @param {string} look */
function titlePage(look) {
  if (!changeTitle({ look, art: null })) return insertTitle({ look })
  services.toast('צורת השער: ' + TITLE_LOOKS.find(x => x[0] === look)?.[1])
  return true
}
def('title_page', 'דף שער', 'הוספה', () => titlePage('plain'), { icon: '📖' })
for (const [k, n, ic] of TITLE_LOOKS)
  def('title_page_' + k, n, 'הוספה', () => titlePage(k), {
    icon: ic,
    desc: 'מוסיף דף שער בצורה זו. כשהסמן בתוך דף שער קיים – מחליף את צורתו בלי לגעת בטקסט'
  })
