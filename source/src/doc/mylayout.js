// תבניות עימוד אישיות: העימוד של חיבור (העמוד, הגוף והמדורים) נשמר כתבנית בשם, ואפשר להחיל אותו על כל חיבור.
// המדורים משויכים לפי תפקיד המערכת ולא לפי המזהה שלה, כדי שהתבנית תתאים גם לחיבור שהמערכות בו נקראות אחרת:
// לכל מדור נשמרת רשימת { role, n } – התפקיד, ומספר המערכת מאותו תפקיד (הראשונה, השנייה...).
// בחיבור הפעיל התבנית האישית מסומנת ב־layout.mine ({ id, name, saved }); layout.template נשאר סוג המנוע
// (regular / mb / sa / gemara / parallel), כי ממנו המנוע יודע איך לעמד.
import { clone } from '../util.js'
import { appLook, cleanApp, cleanStyle, lookOfRecord, styleFromLook } from './layoutstyle.js'
import { enterLook, leaveLook, roleIndex } from './looks.js'
import { cleanPageFields } from './pagefields.js'
import { OLD_NAMES, READY_TEMPLATES, TEMPLATES, ensureSystemsAssigned, layoutKey, namedTitles } from './model.js'
import { SIDE_ALIGN, SIDE_COLORS, SIDE_LOOKS, SIDE_PLACES, TORANI_RULES } from './notelook.js'

export { layoutKey }
export const MINE = 'u:'
export const RECORD_KIND = 'ktav-layout'
const POSITIONS = new Set(['bottom', 'inner', 'outer', 'right', 'left', 'margin', 'end', 'hidden', 'top', 'inline'])

export function templateName(meta) {
  const L = meta?.layout
  return (
    L?.mine?.name ||
    READY_TEMPLATES[L?.preset]?.name ||
    OLD_NAMES[L?.template] ||
    TEMPLATES[L?.template]?.name ||
    L?.template ||
    ''
  )
}

export const newRecordId = () => Math.random().toString(36).slice(2, 10)

/** העימוד של החיבור כתבנית. look – המראה שנשמר איתה (doc/layoutstyle.js); null – בלי מראה, והוא נשאר של החיבור;
 *  בלי הפרמטר – שמירה חוזרת משאירה את המראה שכבר היה בתבנית (io/layoutstore.js)
 * @param {any} meta @param {string} name @param {string} [desc] @param {Record<string, any> | null} [look]
 * @param {import('./cover.js').CoverStyle} [cover] דף השער */
export function layoutToRecord(meta, name, desc = '', look, cover) {
  const L = clone(meta.layout)
  const roles = roleIndex(meta.systems)
  for (const s of L.sections) {
    s.roles = (s.systems || []).map(id => roles.get(id)).filter(Boolean)
    delete s.systems
  }
  const id = L.mine?.id || newRecordId()
  delete L.mine
  delete L.preset
  delete L.ready
  const saved = new Date().toISOString()
  const style = look
    ? { style: styleFromLook(look, cover?.look), app: appLook(look, saved, cover?.art) }
    : look === null
      ? { style: null }
      : {}
  return {
    kind: RECORD_KIND,
    v: 1,
    id,
    name: String(name).trim().slice(0, 60),
    desc: String(desc || '').slice(0, 200),
    saved,
    base: L.template,
    layout: L,
    ...style
  }
}

/** הפריסה לחיבור מתוך תבנית: המדורים מקבלים את המערכות של החיבור לפי תפקיד */
export function layoutFromRecord(rec, systems) {
  const L = clone(rec.layout)
  L.template = rec.base
  L.mine = { id: rec.id, name: rec.name, saved: rec.saved }
  const roles = roleIndex(systems)
  const taken = new Set()
  for (const s of L.sections) s.systems = []
  // קודם התאמה מדויקת (אותו תפקיד ואותו מספר), ואחר כך מערכת נוספת מאותו תפקיד – למדור הראשון של התפקיד
  for (const exact of [true, false])
    for (const [id, r] of roles) {
      if (taken.has(id)) continue
      const sec = L.sections.find(s => s.roles?.some(x => x.role === r.role && (!exact || x.n === r.n)))
      if (!sec) continue
      sec.systems.push(id)
      taken.add(id)
    }
  for (const s of L.sections) delete s.roles
  return L
}

/** החלת תבנית אישית על חיבור. הפריסה הקודמת נשמרת ב־meta.layouts כמו בהחלפת תבנית רגילה */
export function applyMyLayout(meta, rec) {
  meta.layouts = meta.layouts || {}
  leaveLook(meta)
  if (meta.layout) meta.layouts[layoutKey(meta.layout)] = clone(meta.layout)
  // אם החיבור כבר השתמש בתבנית הזאת והיא לא נשמרה מחדש מאז – חוזרים למה שהיה (כולל שינויים בחיבור)
  const kept = meta.layouts[MINE + rec.id]
  const same = kept && kept.mine?.saved === rec.saved
  meta.layout = same ? clone(kept) : layoutFromRecord(rec, meta.systems)
  if (!same) namedTitles(meta)
  ensureSystemsAssigned(meta)
  enterLook(meta, same ? kept.mine.look?.set : lookOfRecord(rec))
}

/** התבניות שבקובץ ‎.ktlayout (טקסט): קובץ עם רשימה או תבנית אחת. זורק שגיאה בעברית */
export function layoutsInFile(text) {
  let data
  try {
    data = JSON.parse(String(text).replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('הקובץ אינו קובץ תבנית עימוד.')
  }
  const recs = data?.format === RECORD_KIND && Array.isArray(data.templates) ? data.templates : [data]
  return recs.slice(0, 60).map(checkRecord)
}

const isOne = (list, v) => list.some(([k]) => k === v)
/** המפריד וכותרות הצד שהתבנית קובעת (notelook.js markSettings): רק ערכים מוכרים, כי הם נכנסים לעיצוב הדף */
function cleanMarks(M) {
  const out = {},
    side = M?.sideHead
  if (isOne(TORANI_RULES, M?.toraniRule)) out.toraniRule = M.toraniRule
  if (side && typeof side === 'object') {
    const lists = { side: SIDE_PLACES, look: SIDE_LOOKS, align: SIDE_ALIGN, color: SIDE_COLORS }
    out.sideHead = {
      ...Object.fromEntries(Object.entries(lists).map(([k, list]) => [k, isOne(list, side[k]) ? side[k] : list[0][0]])),
      bold: !!side.bold,
      mirror: !!side.mirror,
      font: typeof side.font === 'string' ? side.font.slice(0, 80) : '',
      size: isNum(side.size) && side.size >= 5 && side.size <= 40 ? side.size : 0,
      at: side.at === 'top' ? 'top' : 'line'
    }
    for (const k of ['sideHeadOdd', 'sideHeadEven'])
      if (M[k] && typeof M[k] === 'object')
        out[k] = Object.fromEntries(
          Object.entries(M[k]).filter(([f, v]) => Object.hasOwn(lists, f) && isOne(lists[f], v))
        )
  }
  return Object.keys(out).length ? out : null
}

const isNum = v => typeof v === 'number' && Number.isFinite(v)
/** בדיקת תבנית מקובץ או מהאחסון. מחזירה את התבנית (מנוקה) או זורקת שגיאה בעברית */
export function checkRecord(rec) {
  const bad = why => {
    throw new Error('קובץ התבנית אינו תקין: ' + why)
  }
  if (!rec || rec.kind !== RECORD_KIND || rec.v !== 1) bad('זו אינה תבנית עימוד של רושם')
  if (typeof rec.id !== 'string' || !/^[\w-]{1,40}$/.test(rec.id)) bad('מזהה')
  if (typeof rec.name !== 'string' || !rec.name.trim()) bad('שם')
  if (!TEMPLATES[rec.base]) bad('סוג העימוד')
  const L = rec.layout
  if (!L || typeof L !== 'object' || !L.page || !L.body || !Array.isArray(L.sections)) bad('הגדרות העימוד חסרות')
  for (const k of ['w', 'h', 'top', 'bottom', 'inner', 'outer'])
    if (!isNum(L.page[k]) || L.page[k] < 0 || L.page[k] > 1000) bad('מידות העמוד')
  if (L.page.w - L.page.inner - L.page.outer < 30 || L.page.h - L.page.top - L.page.bottom < 30)
    bad('השוליים גדולים מהעמוד')
  if (L.sections.length > 40) bad('יותר מדי מדורים')
  for (const s of L.sections) {
    if (!s || typeof s.id !== 'string' || !POSITIONS.has(s.position)) bad('מדור')
    if (!Array.isArray(s.roles) || s.roles.some(r => typeof r?.role !== 'string' || !Number.isInteger(r.n))) bad('מדור')
    if (s.columns != null && (!Number.isInteger(s.columns) || s.columns < 1 || s.columns > 4)) bad('טורים')
  }
  const out = clone(rec)
  out.name = out.name.trim().slice(0, 60)
  out.desc = typeof out.desc === 'string' ? out.desc.slice(0, 200) : ''
  cleanPageFields(out.layout)
  const marks = cleanMarks(L.marks)
  if (marks) out.layout.marks = marks
  else delete out.layout.marks
  const style = cleanStyle(rec.style),
    app = cleanApp(rec.app)
  if (style) out.style = style
  else if (rec.style !== null) delete out.style
  if (app) out.app = app
  else delete out.app
  if (typeof out.saved !== 'string') out.saved = new Date().toISOString()
  return out
}
