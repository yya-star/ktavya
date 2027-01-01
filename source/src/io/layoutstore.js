// מאגר תבניות העימוד האישיות (doc/mylayout.js): במפתח אחסון משלו, כמו "התבניות שלי" של החיבור השלם.
// קובץ תבנית לשיתוף: ‎.ktlayout – JSON עם תבנית אחת או יותר.
import { disk, ls } from './disk.js'
import { services } from '../ctx/services.js'
import { TEMPLATES } from '../doc/model.js'
import { checkRecord, layoutsInFile, newRecordId, RECORD_KIND } from '../doc/mylayout.js'
import { missingInStyle } from '../doc/layoutstyle.js'
import { missingInLayout } from '../doc/pagefields.js'
import { installedPlugins, onPluginsChanged } from '../plugins/store.js'
import { downloadText, pickFileInput } from './storage.js'
import { removeShared, syncShared, writeShared } from './templatefolder.js'

const KEY = 'ktav-layout-templates'
const MAX_COUNT = 60, // באחסון של הדפדפן
  MAX_SHARED = 300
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

const folderFailed = e => {
  console.error('shared templates', e)
  services.toast('התבנית נשמרה ברושם, אבל לא בתיקייה שמשותפת לשאר התוכנות. ננסה שוב בפתיחה הבאה.')
}
/** קריאה מחדש של התיקייה המשותפת (io/templatefolder.js) */
export async function refreshShared() {
  const own = ownLayouts(),
    list = await syncShared(own)
  // תבנית שנשמרה או נמחקה כאן בזמן הקריאה קודמת לה
  if (list && own === cache) write(list)
}

/** שמירה (או עדכון לפי מזהה). מחזיר את התבנית שנשמרה */
export function saveMyLayout(rec) {
  const clean = checkRecord(rec),
    old = ownLayouts().find(r => r.id === clean.id)
  delete clean.plugin
  // בלי מראה בשמירה – נשאר זה שהיה בתבנית; null – התבנית נשמרת בלי מראה
  if (!('style' in clean) && old?.style) {
    clean.style = old.style
    const mine = old.app?.roshem
    if (mine) clean.app = { ...clean.app, roshem: mine.saved === old.saved ? { ...mine, saved: clean.saved } : mine }
  }
  if (clean.style === null) delete clean.style
  // ההגדרות ששמרו תוכנות אחרות באותה תבנית
  if (old?.app) clean.app = { ...old.app, ...clean.app }
  const list = ownLayouts().filter(r => r.id !== clean.id)
  if (list.length >= (disk.on ? MAX_SHARED : MAX_COUNT))
    throw new Error('אפשר לשמור עד ' + (disk.on ? MAX_SHARED : MAX_COUNT) + ' תבניות עימוד. מחקו תבנית ישנה ונסו שוב.')
  list.push(clean)
  write(list)
  writeShared(clean).catch(folderFailed)
  return clean
}
export function deleteMyLayout(id) {
  write(ownLayouts().filter(r => r.id !== id))
  removeShared(id).catch(e => console.error('shared templates', e))
}
const taken = name => ownLayouts().some(r => r.name === name) || Object.values(TEMPLATES).some(t => t.name === name)
/** השם לתבנית חדשה. תבנית שמורה ותבנית קבועה לא מוחלפות, ולכן שם תפוס מקבל מספר @param {string} name */
export function freeName(name) {
  const base = name.trim()
  let out = base
  for (let i = 2; taken(out); i++) out = base + ' (' + i + ')'
  return out
}

export function exportMyLayout(id) {
  const rec = myLayoutById(id)
  if (!rec) return
  const text = JSON.stringify({ format: RECORD_KIND, version: 1, templates: [rec] }, null, 1)
  downloadText(rec.name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_') + FILE_EXT, text)
}

/** קריאת קובץ תבנית. missing – מה שהתבנית מבקשת ואין ברושם. שם שכבר קיים מקבל מספר */
export function importLayoutsText(text) {
  const added = [],
    raw = JSON.parse(String(text).replace(/^\uFEFF/, '')),
    given = Array.isArray(raw?.templates) ? raw.templates : [raw]
  for (const [k, rec] of layoutsInFile(text).entries()) {
    // תבנית שכבר שמורה לא מוחלפת: אותו קובץ פעם שנייה לא מוסיף דבר, וגרסה אחרת שלה נוספת לידה
    const old = ownLayouts().find(r => r.id === rec.id)
    if (old && old.saved === rec.saved) {
      added.push({ ...old, missing: [] })
      continue
    }
    if (old) rec.id = newRecordId()
    rec.name = freeName(rec.name)
    added.push({
      ...saveMyLayout(rec),
      missing: [...missingInStyle(given[k]?.style), ...missingInLayout(given[k]?.layout)]
    })
  }
  return added
}
export async function importLayoutFile() {
  const f = await pickFileInput(FILE_EXT + ',application/json,.json')
  if (!f) return []
  if (f.size > 2000000) throw new Error('הקובץ גדול מדי לתבנית עימוד.')
  return importLayoutsText(await f.text())
}
