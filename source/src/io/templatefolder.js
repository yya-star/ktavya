// תיקיית התבניות המשותפת לתוכנות של רושם במחשב הזה (‎%LOCALAPPDATA%\Roshem\templates, קובץ לכל תבנית), דרך השרת
// המקומי של המפעיל. כל תוכנה עובדת גם לבדה: בלי מפעיל, או כשהתיקייה לא נגישה, התבניות נשארות באחסון של רושם.
import { checkRecord } from '../doc/mylayout.js'
import { disk, diskApi, ls } from './disk.js'

// המזהים שכבר היו בתיקייה: תבנית מוכרת שנעלמה ממנה נמחקה בתוכנה אחרת, ותבנית שלא הייתה בה עוד צריכה להיכתב
const KNOWN = 'ktav-layout-shared'
const known = () => {
  try {
    return new Set(JSON.parse(ls.getItem(KNOWN) || '[]'))
  } catch {
    return new Set()
  }
}
const remember = ids => ls.setItem(KNOWN, JSON.stringify([...ids]))

export async function writeShared(rec) {
  if (!disk.on) return
  await diskApi('/api/templates/save', { id: rec.id, name: rec.name, text: JSON.stringify(rec, null, 1) })
  remember(known().add(rec.id))
}
export async function removeShared(id) {
  if (!disk.on) return
  await diskApi('/api/templates/delete', { id })
  const ids = known()
  ids.delete(id)
  remember(ids)
}

/** התאמה בין התבניות של רושם לתיקייה: הגרסה החדשה יותר גוברת.
 * @param {any[]} own @returns {Promise<any[] | null>} הרשימה המעודכנת, או null כשאין מה לשנות */
export async function syncShared(own) {
  if (!disk.on) return null
  let answer
  try {
    answer = await diskApi('/api/templates/list', {})
  } catch {
    return null // מפעיל ישן, או תיקייה שלא נגישה
  }
  const files = new Map()
  let unread = answer.unread || 0
  for (const text of answer.templates || [])
    try {
      const rec = checkRecord(JSON.parse(text))
      files.set(rec.id, rec)
    } catch {
      unread++
    }
  const before = known(),
    out = []
  let changed = false
  for (const rec of own) {
    const file = files.get(rec.id)
    if (file && file.saved > rec.saved) {
      out.push(file)
      changed = true
      continue
    }
    // קובץ שלא נקרא יכול להיות התבנית החסרה, ולכן בלי ודאות לא מוחקים
    if (!file && before.has(rec.id) && answer.exists && !unread) {
      changed = true
      continue
    }
    out.push(rec)
    if (!file || file.saved < rec.saved) await writeShared(rec).catch(() => {})
  }
  const have = new Set(own.map(r => r.id))
  for (const [id, rec] of files)
    if (!have.has(id)) {
      out.push(rec)
      changed = true
    }
  remember(new Set([...known(), ...files.keys()].filter(id => out.some(r => r.id === id))))
  return changed ? out : null
}
