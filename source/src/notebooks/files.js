// @ts-check
// הגישה של המחברות לקבצים: כל בקשה למפעיל (windows-exe-go/notebooks.go) יוצאת מכאן, ורק מכאן.
import { disk, diskApi } from '../io/disk.js'

/** @typedef {{ path: string, name: string, mtime: number, size: number }} Place */
/** @typedef {{ path: string, name: string, dir: string, mtime: number, size: number, skip?: string }} NotebookFile */
/** @typedef {{ root: string, name: string, sections: { name: string }[], files: NotebookFile[], more: boolean, meta: string, stamp: string }} NotebookView */

const ask = (what, body = {}) => diskApi('/api/notebooks/' + what, body)

export const available = () => disk.on

/** @returns {Promise<{ root: string, name: string, missing: boolean }[]>} */
export const notebooks = async () => (await ask('list')).notebooks
/** @returns {Promise<NotebookView>} */
export const read = root => ask('read', { root })
/** @returns {Promise<{ root?: string, cancelled?: boolean }>} */
export const pickFolder = () => ask('pick')
/** @returns {Promise<{ root: string }>} */
export const createNotebook = name => ask('create', { name })
export const forget = root => ask('forget', { root })
/** @returns {Promise<string>} החתימה של מה שנכתב */
export const writeMeta = async (root, text, stamp) => (await ask('meta', { root, text, stamp })).stamp
export const createSection = (root, name) => ask('section', { root, name })
/** @param {string} root @param {string} section @param {string} name @param {Uint8Array} bytes @returns {Promise<Place>} */
export const createPage = (root, section, name, bytes) => {
  let text = ''
  for (const byte of bytes) text += String.fromCharCode(byte)
  return ask('page', { root, section, name, b64: btoa(text) })
}
/** מקטע ריק – המחברת עצמה @param {string} root @param {string} section @param {string} name
 * @returns {Promise<{ from: string, to: string }>} */
export const renameFolder = (root, section, name) => ask('rename', { root, section, name })
/** @param {string} path @param {string} root @param {string} section @param {string} [name]
 * @returns {Promise<Place & { token: string }>} token – לביטול */
export const move = (path, root, section, name = '') => ask('move', { path, root, section, name })
/** @param {string} token @returns {Promise<Place>} */
export const moveBack = token => ask('move-back', { token })
/** לסל המיחזור @param {string} path @returns {Promise<string>} מזהה לביטול */
export const trash = async path => (await ask('trash', { path })).token
/** @param {string} token @returns {Promise<Place>} */
export const restore = token => ask('restore', { token })
/** מאשר את הקובץ לפתיחה ולשמירה @returns {Promise<Place>} */
export const open = path => ask('open', { path })
/** @returns {Promise<Place & { cancelled?: boolean }>} */
export const pickFile = () => ask('pick-file')
/** @param {string[]} paths @returns {Promise<('' | 'missing' | 'denied')[]>} */
export const linkStates = async paths =>
  paths.length ? (await ask('links', { text: JSON.stringify(paths) })).state : []
/** @param {string} path @returns {Promise<Uint8Array>} */
export async function peek(path) {
  const { b64 } = await ask('peek', { path })
  return Uint8Array.from(atob(b64), c => c.charCodeAt(0))
}

/** @param {any} e */
export function problem(e) {
  if (e?.status === 423) return 'הקובץ פתוח בתוכנה אחרת (למשל Word). סגרו אותו שם ונסו שוב.'
  if (e?.status === 404) return 'הקובץ או התיקייה כבר לא נמצאים במקומם.'
  if (e?.status === 409) return 'יש כבר קובץ או תיקייה בשם הזה.'
  if (e?.status === 400) return 'אי אפשר להשתמש בשם או בקובץ הזה.'
  if (e?.status === 403) return 'אין לרושם גישה למקום הזה.'
  if (e?.status === 422)
    return /no-bin/.test(e.message)
      ? 'בכונן הזה אין סל מיחזור, ולכן רושם לא מוחק ממנו. אפשר למחוק דרך סייר הקבצים.'
      : 'הקובץ לא נמחק, והוא נשאר במקומו.'
  return 'הפעולה לא הצליחה: ' + (e?.message || e)
}
