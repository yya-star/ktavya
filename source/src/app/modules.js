// מודולים עם מתג הפעלה. מודול כבוי = אין כפתורים, פקודות (F2), קיצורים, שורות הגדרה או סוג במסמך חדש.
// מסמך קיים מהסוג של מודול כבוי עדיין נפתח ונערך (לא מאבדים עבודה), רק היצירה של חדש מוסתרת.
// הבחירה נשמרת ב־prefs.modules[id] (true/false); בלי בחירה – ברירת המחדל שכאן.
import { docState } from '../ctx/doc.js'
import { userPrefs } from '../ctx/prefs.js'
import { events } from '../ctx/events.js'

export const MODULES = [
  {
    id: 'leaflet',
    name: 'עלונים ומודעות (עימוד חופשי)',
    def: false,
    desc: 'מסגרות חופשיות, טקסט מקושר, תמונות וצורות. בגרסת הבודקים הראשונה כבוי כדי להתמקד בספר התורני.',
    cmdGroups: ['עלון'],
    newDocCats: ['leaflet', 'ad'],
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

// האם להסתיר פקודה עכשיו. פקודות עבודה במסמך מהסוג של המודול נשארות זמינות בתוך מסמך כזה.
export function commandHidden(c) {
  const id = moduleOfCommand(c)
  if (!id || moduleOn(id)) return false
  const m = byId.get(id)
  if (m.docFlag && docState.meta?.[m.docFlag] && !m.creates?.includes(c.id)) return false
  return true
}

export function newDocCategoryHidden(cat) {
  return MODULES.some(m => m.newDocCats?.includes(cat) && !moduleOn(m.id))
}
