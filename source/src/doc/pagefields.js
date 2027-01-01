// הגדרות העימוד של דף עם פירושים (גמרא ושולחן ערוך) שנקבעות לכל פירוש ולכל מדור לחוד: מה מותר בכל שדה, ומה
// לומר על שדה שאין ברושם. שדה חסר – כמו בעימוד הרגיל של התבנית
import { capLook } from '../shared/ornaments/data/caps.js'
import { cleanGroups } from './notegroups.js'
import { TRACK, WORD_SPACE } from './spacing.js'

const num = (min, max) => v => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
const int = (min, max) => v => Number.isInteger(v) && v >= min && v <= max
const oneOf = list => v => list.includes(v)
const on = v => v === true
const font = v => typeof v === 'string' && !!v && v.length <= 80 && !/[<>{};"'\\()\n]/.test(v)

export const SIDE_WIDTH = [0.12, 0.42]
export const SECTION_RULES = {
  sideW: num(...SIDE_WIDTH), // חלק מרוחב הטקסט
  sideGap: num(0, 30), // לפי body.gapUnit
  sideLine: oneOf([false]), // בלי קו בין הפירוש לטקסט
  crown: int(0, 10), // שורות פתיחה
  titleAt: oneOf(['text', 'gap']), // השם מעל הטור: באמצע הטור, או באמצע הטור עם הרווח שלידו
  titleSize: num(5, 40),
  leadSize: num(50, 300), // דיבור המתחיל, באחוזים מהאותיות של הפירוש
  leadFont: font,
  wordSpace: num(...WORD_SPACE), // בין המילים, באחוזים מהרגיל
  track: num(...TRACK), // בין האותיות, באלפיות em
  leadTo: v => typeof v === 'string' && !!v.trim() && v.length <= 10, // דיבור המתחיל עד התווים האלה (leadto.js)
  titleFont: font,
  titleAlign: oneOf(['right', 'left']),
  color: v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v),
  bold: on,
  points: oneOf(['nikud', 'none']), // ניקוד בלי טעמים, או בלי שניהם
  firstIndent: num(-10, 10), // הזחת שורה ראשונה (em), כשכל הערה בשורה חדשה
  noteGap: num(0, 30), // מ״מ בין הערה להערה
  startLines: int(2, 8), // כמה שורות של הערה חדשה לפחות באותו עמוד, כשאפשר
  joinSame: on, // הערות על אותה מילה באות ברצף, גם כשכל הערה בשורה חדשה
  colGap: num(1, 30),
  colRule: v => typeof v === 'boolean',
  soloWrap: on, // פירוש שהשני חסר בעמוד שלו עומד בשני הצדדים
  catchword: on, // שומר דף
  pair: oneOf(['right', 'left']), // זוג בתחתית, בתבנית מגרסה 0.3.88 (notegroups.js)
  marginSide: oneOf(['right', 'left', 'inner', 'outer']),
  marginFlow: oneOf(['line'])
}
export const BODY_RULES = {
  gapUnit: oneOf(['pct']),
  crownAfter: num(0, 4), // בשורות של הפירוש
  crownGap: num(0, 30),
  opener: int(2, 4), // אות פתיחה בפסקה שאחרי כותרת סימן: גובה בשורות
  openerLook: v => !!capLook(v), // והמסגרת שלה
  catchword: on,
  noteGapSync: v => typeof v === 'boolean', // הרווח בין טורי ההערות כמו בגוף (notecolgap.js)
  noteColGap: num(1, 30),
  lastHeads: v => typeof v === 'boolean'
}
export const PAGE_RULES = { firstDaf: int(2, 400) }

/** מסיר ערכים שמחוץ לטווח. משנה את L עצמו @param {any} L */
export function cleanPageFields(L) {
  const clean = (o, rules) => {
    for (const [k, ok] of Object.entries(rules)) if (o && k in o && !ok(o[k])) delete o[k]
  }
  clean(L.body, BODY_RULES)
  clean(L.page, PAGE_RULES)
  for (const s of L.sections) clean(s, SECTION_RULES)
  cleanGroups(L)
}

const KNOWN = {
  '': 'template page body sections groups marks widows orphans notesGap notesShort ruleWidth fillPage chapterStart look preset justLadder justLadderMax mine ready',
  page:
    'size w h top bottom inner outer mirror gutter header headerText headerRule headerGap footerGap headerEdge footerEdge ' +
    'pageNum pageNumFmt pageNumOrn pageNumChap pageNumSep firstPage edgesOwn hfFont hfSize hfZones hfPrev hdrDiffOddEven hdrFirst hdrOdd hdrEven',
  body:
    'columns sideWidth sideGap colGap colRule headInCols engine expand pairRatio pairGap pairBelow pairLines print titleSize ' +
    'crownLines notesPlace lastCenter noteGap alignCols vAlign vLines vParas laneBySection',
  sections:
    'id title position roles systems columns widthFrac sideBySide runIn font fontSize lh align showTitle rule sep lead leadN indent2 ' +
    'lastCenter labelBold contMark colsManual side titleSet'
}
const known = Object.fromEntries(Object.entries(KNOWN).map(([k, v]) => [k, new Set(v.split(' '))]))
for (const [k, rules] of [
  ['page', PAGE_RULES],
  ['body', BODY_RULES],
  ['sections', SECTION_RULES]
])
  for (const f of Object.keys(rules)) known[k].add(f)

// שמות לשדות של תוכנות אחרות, כדי שההודעה תהיה מובנת
const NAMES = {
  bodySize: 'גודל האותיות של הטקסט',
  bodyHeight: 'הריווח של הטקסט',
  opening: 'הרווח שלפני הטקסט',
  spacing: 'הרווח שבין מדורי השוליים',
  stripPct: 'רוחב הפירושים באחוזים',
  gapPct: 'הרווח שליד הפירושים באחוזים',
  soloWrap: 'פירוש יחיד בשני הצדדים',
  folio: 'מספור דפים',
  rank: 'סדר המדורים',
  initial: 'הגדלת המילה הפותחת',
  printLabel: 'האות שלפני הביאור'
}
// שדות שתוכנה אחרת שומרת לעצמה, ואין להם השפעה על הדף
const SILENT = /^(studio\w*|calibrateInline|watch|mode|threshold|titleWhen|offset)$/

/** מה שהתבנית מבקשת בעימוד ואין ברושם. נקרא על הקובץ כמו שהוא, לפני הניקוי @param {any} L @returns {string[]} */
export function missingInLayout(L) {
  if (!L || typeof L !== 'object') return []
  const out = new Set(),
    other = new Set()
  const check = (o, where, rules = {}) => {
    if (!o || typeof o !== 'object') return
    for (const [k, v] of Object.entries(o)) {
      if (v == null || SILENT.test(k) || (k === 'initial' && v === 100)) continue
      // כיבוי של תכונה הוא המצב הרגיל, ולא חסר בו כלום
      const ok = known[where].has(k) && (!rules[k] || rules[k](v) || v === false || v === '')
      if (ok || (!known[where].has(k) && v === false)) continue
      if (NAMES[k]) out.add(NAMES[k])
      else other.add(k)
    }
  }
  check(L, '')
  check(L.page, 'page', PAGE_RULES)
  check(L.body, 'body', BODY_RULES)
  for (const s of Array.isArray(L.sections) ? L.sections : []) check(s, 'sections', SECTION_RULES)
  if (other.size) out.add('הגדרות עימוד לא מוכרות (' + [...other].slice(0, 6).join(', ') + ')')
  return [...out]
}
