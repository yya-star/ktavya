// קטלוג הגדרות העימוד: רשימה אחת לחלון "הגדרות עימוד" (layout.js) וליוצר התבניות (../layoutmaker/).
// topic – הנושא בחלון ההגדרות; make – הנושא ביוצר, כשהוא אחר; only – צורות הדף שההגדרה נוגעת להן (בלי ערך: כולן);
// keys – השדות בעימוד שההגדרה קובעת. בדיקה (tests/chrome/v384t.js) מוודאת שכל שדה של עימוד רשום כאן, כדי שהגדרה
// חדשה לא תישכח ביוצר; own – שורה שהיוצר בונה בעצמו; classic – פועלת גם בשיטת "מדורים קלאסיים".
import { userPrefs } from '../../../ctx/prefs.js'
import { TEMPLATES } from '../../../doc/model.js'
import { groupsOf } from '../../../doc/notegroups.js'

const TORANI = ['mb', 'gemara', 'sa', 'parallel']
export const LAYOUT_ITEMS = {
  method: { topic: 'shape', only: TORANI, keys: ['body.engine'], classic: true },
  mbExpand: { topic: 'shape', only: ['mb'], keys: ['body.expand'] },
  pairRatio: { topic: 'shape', only: ['mb'], keys: ['body.pairRatio'] },
  pairGaps: { topic: 'shape', only: ['mb'], keys: ['body.pairGap', 'body.pairBelow'] },
  crownLines: { topic: 'shape', only: ['gemara'], keys: ['body.crownLines'] },
  notesPlace: { topic: 'shape', only: ['gemara', 'sa', 'parallel', 'regular'], keys: ['body.notesPlace'] },
  columns: { topic: 'text', only: ['regular', 'mb'], keys: ['body.columns'] },
  lastCenter: {
    topic: 'text',
    only: ['regular', 'mb', 'sa', 'gemara', 'parallel'],
    keys: ['body.lastCenter', 'body.lastHeads'],
    classic: true
  },
  noteGap: { topic: 'shape', make: 'gaps', only: ['mb', 'sa', 'gemara', 'regular'], keys: ['body.noteGap'] },
  mbPrint: { topic: 'shape', only: ['mb'], keys: ['body.print', 'body.titleSize', 'body.pairLines'] },
  mbNew: { topic: 'text', make: 'shape', only: ['mb'], keys: ['look'] },
  alignCols: { topic: 'text', keys: ['body.alignCols'] },
  pageSize: { topic: 'page', keys: ['page.size', 'page.w', 'page.h'], classic: true },
  marginsV: { topic: 'page', keys: ['page.top', 'page.bottom'], classic: true },
  marginsH: { topic: 'page', keys: ['page.inner', 'page.outer'], classic: true },
  mirror: { topic: 'page', keys: ['page.mirror'], classic: true },
  marginPresets: { topic: 'page', keys: [], classic: true },
  gutter: { topic: 'page', keys: ['page.gutter'], classic: true },
  edges: { topic: 'heads', keys: ['page.headerEdge', 'page.footerEdge'], classic: true },
  headGaps: { topic: 'heads', keys: ['page.headerGap', 'page.footerGap'], classic: true },
  pageNum: {
    topic: 'heads',
    keys: ['page.pageNum', 'page.pageNumFmt', 'page.firstPage', 'page.firstDaf'],
    classic: true
  },
  header: { topic: 'heads', keys: ['page.header', 'page.headerText', 'page.headerRule'], classic: true },
  hfFont: { topic: 'heads', keys: ['page.hfFont', 'page.hfSize'], classic: true },
  sideWidth: { topic: 'shape', only: ['gemara', 'sa'], keys: ['body.sideWidth'], classic: true },
  openGap: { topic: 'shape', only: ['gemara', 'sa'], keys: ['body.crownGap', 'body.crownAfter'] },
  gapUnit: { topic: 'shape', only: ['gemara', 'sa'], keys: ['body.gapUnit'] },
  catchBody: { topic: 'shape', only: ['gemara', 'sa'], keys: ['body.catchword'] },
  chapterStart: { topic: 'text', keys: ['chapterStart.mode', 'chapterStart.level'] },
  chapterDrop: { topic: 'text', keys: ['chapterStart.drop'], classic: true },
  vAlign: { topic: 'text', only: ['regular', 'mb'], keys: ['body.vAlign', 'body.vLines', 'body.vParas'] },
  bottomGroups: { own: true, topic: 'notes', only: ['regular', 'mb', 'sa', 'gemara'], keys: ['groups.pairs'] },
  opener: { own: true, topic: 'text', keys: ['body.opener', 'body.openerLook'] },
  widows: { topic: 'text', keys: ['widows', 'orphans'], classic: true },
  notesGap: { topic: 'notes', make: 'gaps', keys: ['notesGap'], classic: true },
  notesShort: { topic: 'notes', make: 'gaps', keys: ['notesShort'] },
  fillPage: { topic: 'notes', make: 'gaps', keys: ['fillPage'] },
  ruleWidth: { topic: 'notes', make: 'gaps', keys: ['ruleWidth'], classic: true },
  noteRule: { topic: 'notes', make: 'gaps', keys: [], classic: true },
  toraniRule: { topic: 'notes', make: 'gaps', keys: ['marks.toraniRule'], classic: true },
  sideHeads: { topic: 'notes', make: 'gaps', keys: ['marks.sideHead'], classic: true },
  headZones: {
    own: true,
    topic: 'heads',
    keys: ['page.hfZones', 'page.hfPrev', 'page.hdrDiffOddEven', 'page.hdrFirst', 'page.hdrOdd', 'page.hdrEven'],
    classic: true
  },
  bodyCols: {
    own: true,
    topic: 'text',
    only: ['regular', 'mb'],
    keys: ['body.colGap', 'body.colRule', 'body.headInCols']
  },
  sideGap: { own: true, topic: 'shape', only: ['gemara', 'sa'], keys: ['body.sideGap'], classic: 'only' }
}

// פועלות רק כשמנוע השורות מעמד את הפירושים שבצדדים
const LINES = new Set(['openGap', 'gapUnit', 'catchBody'])
const linesOn = beside => {
  const { layoutEngine, linesSides } = userPrefs.prefs || {}
  return layoutEngine === 'lines' && (!beside || linesSides === 'on')
}
const CLASSIC = 'מדורים קלאסיים ברוחב קבוע',
  ONLY_LINES = 'פועל רק במנוע העימוד החדש'
const names = list => list.map(t => '"' + TEMPLATES[t].name + '"').join(', ')

/** למה אי אפשר לסדר את תחתית העמוד בקבוצות (doc/notegroups.js), או '' */
export function groupsOff(L) {
  if (L.template === 'parallel') return 'בצורת הדף הזאת ההערות בטור אחד'
  if (L.body.engine === 'classic') return 'לא פועל בשיטת "' + CLASSIC + '"'
  return linesOn(L.template === 'sa' || L.template === 'gemara') ? '' : ONLY_LINES
}
/** למה הגדרה לא פועלת בעימוד הזה, או '' אם היא פועלת */
export function itemOff(id, L) {
  const it = LAYOUT_ITEMS[id]
  if (it.only && !it.only.includes(L.template)) return 'פועל רק בצורות הדף: ' + names(it.only)
  const classic = L.body.engine === 'classic'
  if (classic && !it.classic) return 'לא פועל בשיטת "' + CLASSIC + '"'
  if (!classic && it.classic === 'only') return 'פועל רק בשיטת "' + CLASSIC + '"'
  if (LINES.has(id) && !linesOn(true)) return ONLY_LINES
  if (id === 'notesPlace' && (L.template === 'sa' || L.template === 'gemara') && linesOn(true))
    return 'לא פועל במנוע העימוד החדש'
  if (id === 'vAlign' && !linesOn(false)) return ONLY_LINES
  if (id === 'opener') return linesOn(L.template === 'sa' || L.template === 'gemara') ? '' : ONLY_LINES
  if ((id === 'bodyCols' || (id === 'notesPlace' && L.template === 'regular')) && (L.body.columns || 1) < 2)
    return 'פועל כשהטקסט בשני טורים או בשלושה'
  return ''
}

// לשורה יש הסבר וכפתור משלה, או שהיא עושה דבר גם כשצורת הדף אחרת
const NO_LOCK = new Set(['vAlign', 'mbNew'])
/** למה השורה נעולה בחלון "הגדרות עימוד", או ''. נעול רק מה שלא משנה שום עמוד: חיבור שהמנוע החדש לא תומך בו עובר למנוע
 * הקודם, ושם "ביאורים תחתונים" פועל גם בגמרא ובשולחן ערוך @param {string} id @param {any} L */
export function itemLock(id, L) {
  if (NO_LOCK.has(id)) return ''
  if (id === 'notesPlace' && L.body.engine !== 'classic' && (L.template === 'sa' || L.template === 'gemara')) return ''
  return itemOff(id, L)
}

/** שדות המדור (noteSections.js, bodynotes.js, mblook.js) */
export const SECTION_FIELDS = [
  'position columns widthFrac sideBySide runIn font fontSize lh align title showTitle sep lead leadN',
  'indent2 lastCenter labelBold contMark colRule',
  'sideW sideGap sideLine crown titleAt titleSize leadSize leadFont wordSpace track soloWrap catchword marginSide marginFlow',
  'leadTo titleFont titleAlign color bold points firstIndent noteGap startLines joinSame colGap'
]
  .join(' ')
  .split(' ')

export const SIDE = new Set(['inner', 'outer', 'right', 'left'])
const inPair = (sec, L) => L.template === 'mb' && sec.position === 'bottom' && (sec.id === 'x1' || sec.id === 'x2')
/** מדור שמתחת לזוג הביאורים של משנה ברורה: רק שם אפשר מפריד משלו */
export const underPair = (sec, L) => L.template === 'mb' && sec.position === 'bottom' && !inPair(sec, L)

const BESIDE = new Set(['sideW', 'sideGap', 'sideLine', 'crown', 'titleAt', 'soloWrap', 'catchword'])
const hasSides = L => L.template === 'gemara' || L.template === 'sa'
const NOTE_ONLY = new Set(['color', 'bold', 'points', 'firstIndent', 'noteGap', 'startLines', 'joinSame'])
const grouped = (sec, L) => sec.position === 'bottom' && !groupsOff(L) && !!groupsOf(L)
// השני בזוג: המפריד שמעל הזוג שייך לראשון
const second = (sec, L) => grouped(sec, L) && groupsOf(L).some(g => g[1] === sec)
const inMargin = sec => sec.position === 'margin' && !!sec.marginSide && linesOn(false)

/** למה הגדרה של פירוש אחד (commentary.js) לא פועלת במקום שבו הוא עומד, או '' */
function commentaryOff(field, sec, L) {
  if (BESIDE.has(field)) {
    if (!hasSides(L) || !SIDE.has(sec.position)) return 'פועל בפירוש שבצד הטקסט, בשולחן ערוך ובגמרא'
    return linesOn(true) ? '' : ONLY_LINES
  }
  if (field === 'marginSide' || field === 'marginFlow') {
    if (sec.position !== 'margin') return 'פועל בהערות שבשוליים'
    if (field === 'marginFlow' && !sec.marginSide) return 'פועל אחרי שבוחרים באיזה שול'
    return linesOn(false) ? '' : ONLY_LINES
  }
  if (field === 'titleSize')
    return (SIDE.has(sec.position) && sec.titleAt) || ((inMargin(sec) || grouped(sec, L)) && sec.showTitle)
      ? ''
      : 'פועל כשהשם מוצג בראש העמוד או בשוליים'
  if (field === 'wordSpace' || field === 'track') return ''
  if (field === 'colGap' || field === 'colRule') {
    if (!grouped(sec, L) || groupsOf(L).some(g => g.length === 2 && g.includes(sec)) || !(sec.columns > 1))
      return 'פועל במדור שעומד לבדו בכמה טורים, אחרי "סידור בקבוצות"'
    return linesOn(false) ? '' : ONLY_LINES
  }
  if (NOTE_ONLY.has(field)) {
    if ((field === 'firstIndent' || field === 'joinSame') && sec.runIn !== false) return 'פועל כשכל הערה בשורה חדשה'
    return linesOn(false) ? '' : ONLY_LINES
  }
  if (field === 'titleFont' || field === 'titleAlign') {
    const shown = SIDE.has(sec.position) ? !!sec.titleAt || (sec.showTitle && L.template === 'sa') : sec.showTitle
    if (!shown || (field === 'titleAlign' && SIDE.has(sec.position))) return 'פועל כשהשם מוצג מעל המדור'
    return grouped(sec, L) || inPair(sec, L) || inMargin(sec) || SIDE.has(sec.position)
      ? linesOn(false)
        ? ''
        : ONLY_LINES
      : 'פועל כשהשם מוצג מעל המדור'
  }
  if (field === 'leadSize' || field === 'leadFont') {
    if (!sec.lead) return 'פועל כשיש דיבור המתחיל'
    return linesOn(false) ? '' : ONLY_LINES
  }
  return null
}

/** למה שדה של מדור לא פועל בעימוד הזה, או '' אם הוא פועל */
export function sectionOff(field, sec, L) {
  if (L.body.engine === 'classic')
    return ['indent2', 'lastCenter', 'sep'].includes(field) || commentaryOff(field, sec, L) !== null
      ? 'לא פועל בשיטת "' + CLASSIC + '"'
      : ''
  if (['widthFrac', 'sideBySide', 'labelBold', 'contMark', 'order'].includes(field))
    return 'פועל רק בשיטת "' + CLASSIC + '"'
  const own = commentaryOff(field, sec, L)
  if (own !== null) return own
  if (field === 'columns')
    return grouped(sec, L)
      ? 'נקבע ב"הסדר בתחתית העמוד"'
      : L.template === 'mb'
        ? 'במשנה ברורה שני סוגי ההערות הראשונים תמיד זה לצד זה, והשאר בטור אחד'
        : L.template === 'parallel'
          ? 'בצורת הדף הזאת ההערות בטור אחד'
          : 'מספר הטורים אחד לכל ההערות שבתחתית, ונקבע בראש הנושא'
  if (field === 'sep' && grouped(sec, L)) return second(sec, L) ? 'המפריד נקבע במדור הימני של הזוג' : ''
  if (field === 'sep')
    return underPair(sec, L) || inMargin(sec) ? '' : 'פועל במדורים שמתחת לזוג של משנה ברורה, ובשוליים כשנבחר שול'
  if (field === 'showTitle') {
    if (inPair(sec, L) || underPair(sec, L) || sec.position === 'end' || grouped(sec, L) || inMargin(sec)) return ''
    if (SIDE.has(sec.position) && sec.titleAt) return 'השם כבר מוצג בראש העמוד'
    if (L.template === 'sa' && SIDE.has(sec.position)) return ''
    return 'בצורת הדף הזאת השם לא מוצג במקום הזה'
  }
  return ''
}
