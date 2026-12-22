// תוספים שהותקנו במתקין משלהם (תיקיית plugins של רושם – רק כשהמפעיל פועל).
// בפתיחה: תוסף חדש או מעודכן – המשתמש רואה את ההרשאות ומאשר; תוסף שהמשתמש דחה או הסיר לא נשאל שוב
// באותה גרסה; תוסף שהוסר מהתיקייה (הסרת ההתקנה) – יורד מהרשימה.
import { disk, diskApi, ls } from '../io/disk.js'
import { services } from '../ctx/services.js'
import { installedPlugins, installPlugin, removePlugin, packageOf } from './store.js'

const DECLINED = 'ky-plugins-declined'
const declined = () => {
  try {
    return JSON.parse(ls.getItem(DECLINED) || '{}') || {}
  } catch {
    return {}
  }
}
/** לא לשאול שוב על הגרסה הזאת של התוסף (המשתמש דחה או הסיר) */
export function declineFolderPlugin(id, version) {
  ls.setItem(DECLINED, JSON.stringify({ ...declined(), [id]: version }))
}

const same = (a, b) => JSON.stringify(a.files) === JSON.stringify(b.files)

/** confirm(manifest, update) → Promise<boolean> */
export async function syncFolderPlugins(confirm) {
  if (!disk.on) return
  let list
  try {
    list = (await diskApi('/api/plugins/list', {})).plugins || []
  } catch {
    return // מפעיל ישן בלי תיקיית תוספים
  }
  const present = new Set(list.map(x => x.id))
  for (const p of installedPlugins()) if (p.folder && !present.has(p.manifest.id)) removePlugin(p.manifest.id)
  for (const item of list) {
    if (!item.files) continue
    let pkg
    try {
      pkg = packageOf(item.files)
      if (pkg.manifest.id !== item.id) throw Error('המזהה בקובץ התיאור שונה משם התיקייה')
    } catch (e) {
      services.toast('תוסף בתיקיית התוספים לא נטען (' + item.id + '): ' + e.message)
      continue
    }
    const old = installedPlugins().find(p => p.manifest.id === item.id)
    if (old?.folder && same(old, pkg)) continue
    if (!old && declined()[item.id] === pkg.manifest.version) continue
    const update = !!old
    if (!(await confirm(pkg.manifest, update))) {
      if (!update) declineFolderPlugin(item.id, pkg.manifest.version)
      continue
    }
    const keep = old ? old.granted.filter(g => pkg.manifest.permissions.includes(g)) : []
    installPlugin(pkg, [...new Set([...keep, ...pkg.manifest.permissions])], false, true)
  }
}
