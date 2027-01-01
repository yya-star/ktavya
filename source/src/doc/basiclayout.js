// "עימוד בסיסי": חיבור שנכתב בפריסת הדפסה מעומד במנוע של העימוד התורני (layout/), לפי מה שנקבע בפריסת ההדפסה –
// ולא לפי התבנית (משנה ברורה וכו') שהחיבור נוצר בה. כך כל מה שיש במנוע הזה (ביאורים ברצף, טורים מאוזנים, מדור יחיד
// וכו') חל גם על חיבור רגיל, בלי לבנות אותו פעם שנייה בפריסת ההדפסה.
// meta.settings.plPaginate === 'basic' (בחירה ברשימה של חלונית העימוד). החיבור עצמו לא משתנה: העימוד מקבל עותק.
import { noteColsOf } from './model.js'
import { MB_NOTES } from './mblook.js'
import { byTemplate, centerLastLines } from './lastlines.js'

export const isBasicLayout = meta =>
  !!meta && !meta.word && !meta.leaflet && meta.settings?.printLayout === true && meta.settings.plPaginate === 'basic'

// סדר המערכות בתחתית העמוד: כמו בהגדרות, והערות השוליים (תפקיד foot) תמיד הכי למטה
export function bottomOrder(systems) {
  const ids = systems.map(s => s.id),
    foot = new Set(systems.filter(s => s.role === 'foot').map(s => s.id))
  return [...ids.filter(id => !foot.has(id)), ...ids.filter(id => foot.has(id))]
}

// הגופן של הביאורים בפריסת הדפסה (pagewrite.js css()): סגנון "ביאור", או סגנון ברירת המחדל, ולפחות 9 נק'
function noteFont(meta) {
  const P = meta.styles?.para || {}
  const N = P.note || P[meta.settings?.defaultStyle] || P.body || {}
  return { font: N.font || 'Frank Ruhl Libre', size: Math.max(9, N.size || 11) }
}

// מה שנלקח מהמדור שהמשתמש הגדיר (אשף הפריסה) – מה שחל גם בפריסת ההדפסה או שאין לו מקבילה שם. "ברצף" – לא מהמדור
// (בחיבור חדש המדורים של התבנית ברצף, ובפריסת ההדפסה זה לא נראה), אלא מהמערכת: sys.pwRunIn (חלון הסגנון של המערכת)
const FROM_SECTION = ['align', 'lead', 'leadN', 'labelBold', 'contMark', 'rule', 'indent2', 'lastCenter']

/** עותק של meta עם פריסה למנוע העימוד: הדף, הגוף והטורים כמו שהם; מדור לכל מערכת, לפי פריסת ההדפסה */
export function basicMeta(meta) {
  const L = meta.layout,
    S = meta.settings || {},
    { font, size } = noteFont(meta)
  const own = id => (L.sections || []).find(s => s.systems?.includes(id))
  const endSys = new Set((L.sections || []).filter(s => s.position === 'end').flatMap(s => s.systems || []))
  const byId = new Map(meta.systems.map(s => [s.id, s]))
  const sections = []
  for (const id of bottomOrder(meta.systems)) {
    const sys = byId.get(id),
      sec = own(id) || {}
    const position = sys.role === 'side' ? 'margin' : endSys.has(id) || sys.role === 'end' ? 'end' : 'bottom'
    const s = {
      id: 'pl-' + id,
      title: sys.name,
      systems: [id],
      position,
      // כמו בפריסת ההדפסה (שני טורים כברירת מחדל)
      columns: position === 'bottom' ? noteColsOf(meta, sys) : 1,
      widthFrac: 1,
      sideBySide: false,
      runIn: !!sys.pwRunIn,
      fontSize: position === 'margin' && sec.fontSize ? sec.fontSize : size,
      lh: 1.4,
      font,
      showTitle: S.pwTitles !== false && position !== 'margin',
      rule: true,
      labelBold: true,
      lead: 'none',
      leadN: 2,
      contMark: true
    }
    // מה שמשנה ברורה קובעת מעצמה לביאורים שייך לתבנית ולא למסמך הרגיל
    const look = L.look === 'mb' ? MB_NOTES[sec.id] : null
    for (const k of FROM_SECTION) if (sec[k] !== undefined && !(look && look[k] === sec[k])) s[k] = sec[k]
    if (byTemplate(L, sec)) delete s.lastCenter
    sections.push(s)
  }
  const body = { ...L.body }
  delete body.notesPlace
  delete body.engine
  delete body.lastCenter
  delete body.lastHeads
  delete body.noteGap
  body.headInCols = true
  body.laneBySection = true
  const layout = { ...L, template: 'regular', body, sections }
  return { ...meta, layout: S.basicLast ? centerLastLines(layout) : layout }
}
