// סוגי ההערות בחיבור: השמות לפי תבנית העימוד, והוספת סוג – בתחתית הדף, בצד ימין או בצד שמאל.
// מערכת במצב spare לא מוצגת בין הכפתורים עד שמוסיפים אותה או שתבנית העימוד משתמשת בה.
import { noteSide, sideMarginKeys } from './notelook.js'
import {
  TEMPLATES,
  TORANI_TEMPLATES,
  defaultSystems,
  ensureSystemsAssigned,
  renameSystem,
  templateLayout
} from './model.js'

const SECTION_ROLES = ['main', 'ext', 'source']
const SIDE_COLORS = { right: '#1d5e8c', left: '#7a4b12' }
// השמות של שלושת הסוגים הראשונים בחיבורים מגרסאות קודמות
const FORMER_NAMES = ['מדור 1', 'מדור 2', 'מדור 3']

// בפריסת הדפסה העימוד הוא לפי דפי הכתיבה, ושמות התבנית לא חלים עליו
const byTemplate = meta => !meta.settings.printLayout || meta.settings.plPaginate === 'template'

/** המערכות שמציגים לבחירה */
export const shownSystems = meta => meta.systems.filter(s => !s.nestedOnly && !s.spare)

/** במסמך Word יש הערות שוליים, הערות סיום, וסוגי ההערות לפי הסגנונות שלו @param {any} meta @param {string} id */
export const usable = (meta, id) =>
  !meta.word || id === 's4' || id === 's5' || meta.systems.some(s => s.id === id && !!s.word)
/** המערכות שאפשר להוסיף בהן הערה במסמך הזה @param {any} meta */
export const usableSystems = meta => shownSystems(meta).filter(s => usable(meta, s.id))

/** חיבור חדש: הסוגים נקראים בשמות של תבנית העימוד, ובפריסת הדפסה הדף חלק כמו ב־Word */
export function newDocNotes(meta) {
  const torani = TORANI_TEMPLATES.has(meta.layout.template) && byTemplate(meta)
  if (!torani && meta.settings.printLayout) meta.layout.page.header = false
  ensureSystemsAssigned(meta)
  templateNames(meta)
  return meta
}

let known = null
// השמות שתבניות העימוד נותנות למדורים. שם אחר נתן המשתמש, והוא לא מוחלף
function templateTitles() {
  if (known) return known
  known = new Set(FORMER_NAMES)
  const systems = defaultSystems()
  for (const s of systems) if (SECTION_ROLES.includes(s.role)) known.add(s.name)
  for (const tpl of Object.keys(TEMPLATES))
    for (const sec of templateLayout(tpl, systems).sections)
      if (systems.some(s => SECTION_ROLES.includes(s.role) && sec.systems.includes(s.id))) known.add(sec.title)
  return known
}

// מדור שמוצג מעליו שם של תבנית, אף שהמשתמש נתן שם אחר לסוג ההערות שלו
function restoreTitles(meta) {
  for (const L of [meta.layout, ...Object.values(meta.layouts || {})])
    for (const sec of L?.sections || []) {
      const s = sec.systems?.length === 1 && meta.systems.find(x => x.id === sec.systems[0])
      if (s?.nameSet && !sec.titleSet && templateTitles().has(sec.title)) sec.title = s.name
    }
}

/** הכפתורים ודפי הכתיבה קוראים לכל מדור בשם שלו בתבנית העימוד */
export function templateNames(meta) {
  restoreTitles(meta)
  if (!byTemplate(meta)) return
  const torani = TORANI_TEMPLATES.has(meta.layout.template)
  for (const s of meta.systems) {
    if (!SECTION_ROLES.includes(s.role)) continue
    const sec = meta.layout.sections.find(x => x.systems?.length === 1 && x.systems[0] === s.id)
    if (sec?.title && !s.nameSet && templateTitles().has(s.name)) s.name = sec.title
    if (torani && s.spare) showSystem(meta, s)
  }
}

function freeKey(meta) {
  const used = new Set(meta.systems.map(s => s.key))
  for (let n = 1; n <= 9; n++) if (!used.has('Mod-' + n)) return 'Mod-' + n
  return ''
}

/** מערכת שהייתה שמורה בצד נכנסת לכפתורים */
export function showSystem(meta, s) {
  delete s.spare
  s.key ||= freeKey(meta)
  return s
}

/** סוג הערה חדש. place: 'bottom' | 'right' | 'left' */
export function addNoteType(meta, place, name) {
  // בתחתית – קודם מדור שהתבניות מכירות, כדי שיהיה לו מקום גם בתבנית שתיבחר בהמשך
  const ready = place === 'bottom' && meta.systems.find(s => s.spare && SECTION_ROLES.includes(s.role))
  if (ready) {
    renameSystem(meta, ready.id, name)
    return showSystem(meta, ready)
  }
  const id = 's' + Math.random().toString(36).slice(2, 8),
    foot = defaultSystems().find(s => s.role === 'foot'),
    s =
      place === 'bottom'
        ? { ...foot, id, name, role: 'other', key: '', color: '#555555' }
        : {
            ...defaultSystems().find(s => s.role === 'side'),
            id,
            name,
            side: place,
            key: '',
            markFmt: 'paren-heb',
            labelFmt: 'paren-heb',
            color: SIDE_COLORS[place]
          }
  s.nameSet = true
  s.key = freeKey(meta)
  const last = meta.systems.findLastIndex(x => !x.spare && !x.nestedOnly)
  meta.systems.splice(last + 1, 0, s)
  ensureSystemsAssigned(meta)
  return s
}

const ROOM = 42 // מ"מ: רוחב שוליים שהערה נוחה בו לקריאה בדף A4

/** מקום להערת צד: מרחיב את השוליים שלה אם הם צרים. מחזיר את הרוחב החדש במ"מ, או 0 כשלא היה צורך */
export function roomForSide(meta, sys) {
  const side = noteSide(sys)
  if (!side) return 0
  const P = meta.layout.page,
    need = Math.min(ROOM, Math.round(P.w * 0.2)),
    keys = sideMarginKeys(side, P.mirror).filter(k => P[k] < need)
  for (const k of keys) P[k] = need
  return keys.length ? need : 0
}
