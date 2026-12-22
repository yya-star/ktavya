// מאגר תבניות העימוד האישיות (doc/mylayout.js): במפתח אחסון משלו, כמו "התבניות שלי" של החיבור השלם.
// קובץ תבנית לשיתוף: ‎.ktlayout – JSON עם תבנית אחת או יותר.
import { ls } from './disk.js'
import { checkRecord, layoutsInFile, RECORD_KIND } from '../doc/mylayout.js'
import { installedPlugins, onPluginsChanged } from '../plugins/store.js'
import { downloadText, pickFileInput } from './storage.js'

const KEY = 'ktav-layout-templates'
const MAX_COUNT = 60
export const FILE_EXT = '.ktlayout'
let cache = null
const listeners = new Set()

// תבניות מתוספים מופעלים עם ההרשאה layout: לקריאה בלבד (עריכה שומרת עותק משלך)
let fromPlugins = null
function pluginLayouts() {
  if (fromPlugins) return fromPlugins
  fromPlugins = []
  for (const p of installedPlugins()) {
    if (!p.enabled || !p.granted.includes('layout')) continue
    for (const f of p.manifest.layouts || [])
      try {
        for (const r of layoutsInFile(p.files[f]))
          fromPlugins.push({ ...r, id: ('p-' + p.manifest.id + '-' + r.id).slice(0, 40), plugin: p.manifest.name })
      } catch {
        // קובץ פגום בתוסף – מדלגים עליו; הוא נבדק כבר בהתקנה
      }
  }
  return fromPlugins
}
onPluginsChanged(() => {
  fromPlugins = null
  for (const fn of listeners) fn()
})

/** כל התבניות: שלך ואחריהן מתוספים */
export const myLayouts = () => [...ownLayouts(), ...pluginLayouts()]
function ownLayouts() {
  if (cache) return cache
  let list = []
  try {
    list = JSON.parse(ls.getItem(KEY) || '[]')
  } catch {
    list = []
  }
  cache = (Array.isArray(list) ? list : []).flatMap(r => {
    try {
      return [checkRecord(r)]
    } catch {
      return []
    }
  })
  return cache
}
export const myLayoutById = id => myLayouts().find(r => r.id === id) || null
export function onMyLayoutsChanged(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

function write(list) {
  ls.setItem(KEY, JSON.stringify(list))
  cache = list
  for (const fn of listeners) fn()
}

/** שמירה (או עדכון לפי מזהה). מחזיר את התבנית שנשמרה */
export function saveMyLayout(rec) {
  const clean = checkRecord(rec)
  delete clean.plugin
  const list = ownLayouts().filter(r => r.id !== clean.id)
  if (list.length >= MAX_COUNT)
    throw new Error('אפשר לשמור עד ' + MAX_COUNT + ' תבניות עימוד. מחקו תבנית ישנה ונסו שוב.')
  list.push(clean)
  write(list)
  return clean
}
export function deleteMyLayout(id) {
  write(ownLayouts().filter(r => r.id !== id))
}
export const nameTaken = (name, exceptId) => ownLayouts().some(r => r.name === name.trim() && r.id !== exceptId)

export function exportMyLayout(id) {
  const rec = myLayoutById(id)
  if (!rec) return
  const text = JSON.stringify({ format: RECORD_KIND, version: 1, templates: [rec] }, null, 1)
  downloadText(rec.name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_') + FILE_EXT, text)
}

/** קריאת קובץ תבנית. תבנית עם מזהה שכבר קיים – מתעדכנת; עם שם קיים (ומזהה אחר) – מקבלת שם עם מספר */
export function importLayoutsText(text) {
  const added = []
  for (const rec of layoutsInFile(text)) {
    let name = rec.name,
      i = 2
    while (nameTaken(name, rec.id)) name = rec.name + ' (' + i++ + ')'
    rec.name = name
    added.push(saveMyLayout(rec))
  }
  return added
}
export async function importLayoutFile() {
  const f = await pickFileInput(FILE_EXT + ',application/json,.json')
  if (!f) return []
  if (f.size > 2000000) throw new Error('הקובץ גדול מדי לתבנית עימוד.')
  return importLayoutsText(await f.text())
}
