// התוספים המותקנים: קובץ התיאור והקבצים של כל תוסף, מצב (פעיל/כבוי) וההרשאות שהמשתמש אישר.
// נשמרים באחסון המקומי של רושם (בדיסק כשהמפעיל פועל). התקנה – מקובץ ‎.ktplugin (zip) או מתיקייה (למפתחים).
import { layoutsInFile } from '../doc/mylayout.js'
import { ls } from '../io/disk.js'
import { zipParts } from '../io/docx/parts.js'
import { readManifest } from './manifest.js'

const KEY = 'ky-plugins'
const MAX_BYTES = 8 * 1024 * 1024
const TEXT_EXT = /\.(html?|js|mjs|css|json|txt|md|svg|ktlayout)$/i
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' }
const listeners = new Set()

/** @returns {{ manifest: any, files: Record<string,string>, enabled: boolean, granted: string[], dev?: boolean, folder?: boolean, revision?: number }[]} */
export function installedPlugins() {
  try {
    const list = JSON.parse(ls.getItem(KEY) || '[]')
    return Array.isArray(list) ? list.filter(p => p?.manifest?.id && p.files) : []
  } catch {
    return []
  }
}

function save(list) {
  ls.setItem(KEY, JSON.stringify(list))
  for (const fn of listeners) fn()
}

export function onPluginsChanged(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** תוסף פעיל לפי מזהה */
export const pluginById = id => installedPlugins().find(p => p.manifest.id === id && p.enabled) || null

const base64 = bytes => {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

/** קבצים (נתיב → בתים) → נתיב → טקסט, או כתובת data לתמונה */
function packFiles(entries) {
  const files = {}
  let total = 0
  for (const [path, bytes] of entries) {
    if (!path || path.endsWith('/') || path.includes('..')) continue
    total += bytes.length
    if (total > MAX_BYTES) throw Error('התוסף גדול מדי (עד 8MB)')
    if (TEXT_EXT.test(path)) files[path] = new TextDecoder().decode(bytes)
    else {
      const mime = MIME[path.split('.').pop().toLowerCase()]
      if (mime) files[path] = 'data:' + mime + ';base64,' + base64(bytes)
    }
  }
  const pkg = packageOf(files)
  if (pkg.manifest.helper) throw Error('תוסף עם חלק מקומי מותקן רק במתקין שלו')
  return pkg
}

/** קבצי תוסף (נתיב → טקסט או כתובת data) → { manifest, files } אחרי בדיקה */
export function packageOf(files) {
  if (!files['plugin.json']) throw Error('בתוסף אין קובץ plugin.json')
  let manifest
  try {
    manifest = JSON.parse(files['plugin.json'])
  } catch {
    throw Error('קובץ plugin.json פגום')
  }
  manifest = readManifest(manifest)
  if (!files[manifest.main]) throw Error('קובץ הפתיחה של התוסף (' + manifest.main + ') חסר')
  for (const f of manifest.layouts || []) {
    if (!files[f]) throw Error('קובץ תבנית העימוד ' + f + ' חסר בתוסף')
    try {
      layoutsInFile(files[f])
    } catch (e) {
      throw Error(f + ': ' + e.message)
    }
  }
  return { manifest, files }
}

/** קריאת קובץ ‎.ktplugin (zip) */
export async function readPluginZip(buffer) {
  let read
  try {
    read = zipParts(buffer)
  } catch {
    throw Error('קובץ התוסף אינו קובץ zip תקין')
  }
  const names = read.names()
  // zip שנארז עם תיקייה עליונה אחת – הקבצים יחסית אליה
  const top = names.every(n => n.includes('/')) && new Set(names.map(n => n.split('/')[0])).size === 1
  const entries = []
  for (const name of names) {
    if (name.endsWith('/')) continue
    entries.push([top ? name.slice(name.indexOf('/') + 1) : name, await read(name, true)])
  }
  return packFiles(entries)
}

/** קריאת תיקייה שנבחרה (input webkitdirectory) – לפיתוח תוספים */
export async function readPluginFolder(fileList) {
  const entries = []
  for (const f of fileList) {
    const rel = (f.webkitRelativePath || f.name).split('/').slice(1).join('/') || f.name
    entries.push([rel, new Uint8Array(await f.arrayBuffer())])
  }
  return packFiles(entries)
}

/** התקנה או עדכון; granted – ההרשאות שהמשתמש אישר; folder – מתיקיית התוספים (הותקן במתקין משלו) */
export function installPlugin({ manifest, files }, granted, dev = false, folder = false) {
  const old = installedPlugins().find(p => p.manifest.id === manifest.id)
  const list = installedPlugins().filter(p => p.manifest.id !== manifest.id)
  const entry = {
    manifest,
    files,
    revision: (old?.revision || 0) + 1,
    enabled: old ? old.enabled : true,
    granted: [...granted],
    dev
  }
  if (folder) entry.folder = true
  list.push(entry)
  save(list)
}

/** הרשאות שהתוסף מבקש ועוד לא אושרו (התקנה ראשונה – כולן; עדכון – רק החדשות) */
export function newPermissions(manifest) {
  const old = installedPlugins().find(p => p.manifest.id === manifest.id)
  return manifest.permissions.filter(p => !old?.granted.includes(p))
}

export function removePlugin(id) {
  save(installedPlugins().filter(p => p.manifest.id !== id))
}

export function setPluginEnabled(id, on) {
  save(installedPlugins().map(p => (p.manifest.id === id ? { ...p, enabled: !!on } : p)))
}
