// מודולים עם מתג הפעלה. הכלים של מודול מופיעים רק במסמך מהסוג שלו, בלי תלות במתג (לא מאבדים עבודה).
// המתג קובע אם פקודות היצירה מוצעות גם בכל מסמך אחר (F2, קיצורים). בחלון "מסמך חדש" הסוג מוצע תמיד.
// הבחירה נשמרת ב־prefs.modules[id] (true/false); בלי בחירה – ברירת המחדל שכאן.
import { docState } from '../ctx/doc.js'
import { userPrefs } from '../ctx/prefs.js'
import { events } from '../ctx/events.js'

export const MODULES = [
  {
    id: 'leaflet',
    name: 'עלונים ומודעות (ניסיוני)',
    def: true,
    desc: 'עימוד חופשי: מסגרות, טקסט מקושר, תמונות וצורות. ב־Word עובר רק הטקסט הרציף, בלי המסגרות. עלון חדש נפתח מ"קובץ › מסמך חדש", ושם הוא מופיע גם כשהמתג כבוי.',
    cmdGroups: ['עלון'],
    creates: ['new_leaflet', 'new_ad'],
    docFlag: 'leaflet'
  }
]
const byId = new Map(MODULES.map(m => [m.id, m]))

export function moduleOn(id) {
  const m = byId.get(id)
  if (!m) return true
  const v = userPrefs.prefs?.modules?.[id]
  return typeof v === 'boolean' ? v : m.def
}

export function setModule(id, on) {
  if (!byId.has(id)) return
  userPrefs.prefs.modules = { ...(userPrefs.prefs.modules || {}), [id]: !!on }
  userPrefs.savePrefs()
  events.emit('modules', { id, on: !!on })
  events.emit('ribbon')
}

// לאיזה מודול שייכת פקודה (לפי הקבוצה שלה או סימון מפורש)
export function moduleOfCommand(c) {
  if (!c) return null
  if (c.module) return c.module
  for (const m of MODULES) if (m.cmdGroups?.includes(c.group)) return m.id
  return null
}

// האם להסתיר פקודה עכשיו: פקודות עבודה זמינות רק במסמך מהסוג של המודול, ופקודות יצירה לפי המתג.
export function commandHidden(c) {
  const id = moduleOfCommand(c)
  const m = byId.get(id)
  if (!m) return false
  if (m.docFlag && !m.creates?.includes(c.id)) return !docState.meta?.[m.docFlag]
  return !moduleOn(id)
}
