// @ts-check
// החיפושים השמורים ורשימות ההחלפה: בתיקייה שמשותפת לתוכנות של רושם במחשב (windows-exe-go/useritems.go),
// ובלי המפעיל – באחסון של הדפדפן, באותו מבנה. שינוי שנעשה בינתיים בתוכנה אחרת לא נדרס: השינוי שלנו נשמר כעותק.
import { newId } from '../util.js'
import { disk, diskApi, ls } from './disk.js'
import { readItem, writeItem } from '../shared/useritems.js'

/** @typedef {import('../shared/useritems.js').Item} Item */
/** @typedef {{ state: 'ok' | 'newer', item: Item, file: string, stamp: string }} Entry */
/** @typedef {{ file: string, text: string, stamp: string }} ItemFile */

const KEY = 'ktav-user-items'
const changed = () => Object.assign(new Error('changed'), { status: 409 })

// באחסון של הדפדפן התוכן עצמו הוא הטביעה
const local = {
  /** @returns {Record<string, string>} */
  all() {
    try {
      const all = JSON.parse(ls.getItem(KEY) || '{}')
      return all && typeof all === 'object' ? all : {}
    } catch {
      return {}
    }
  },
  async list(kind) {
    const mine = Object.entries(this.all()).filter(([file]) => file.startsWith(kind + '/'))
    return { items: mine.map(([file, text]) => ({ file, text, stamp: text })), unread: 0 }
  },
  async save({ kind, file, stamp, text }) {
    const all = this.all(),
      to = file || kind + '/' + JSON.parse(text).id
    if (file ? all[file] !== stamp : to in all) throw changed()
    ls.setItem(KEY, JSON.stringify({ ...all, [to]: text }))
    return { file: to, stamp: text }
  },
  async delete({ file, stamp }) {
    const all = this.all()
    if (all[file] !== stamp) throw changed()
    delete all[file]
    ls.setItem(KEY, JSON.stringify(all))
  }
}
/** @param {'list' | 'save' | 'delete'} what @param {any} body */
const ask = (what, body) =>
  disk.on ? diskApi('/api/items/' + what, body) : what === 'list' ? local.list(body.kind) : local[what](body)

/** @param {string} kind @returns {Promise<{ entries: Entry[], unread: number }>} לפי השם. unread – קבצים שלא הוצגו */
export async function listItems(kind) {
  const { items, unread } = await ask('list', { kind })
  /** @type {Entry[]} */
  const entries = []
  for (const { file, text, stamp } of /** @type {ItemFile[]} */ (items)) {
    const read = readItem(text)
    if (read.state !== 'skip' && read.item.kind === kind) entries.push({ ...read, file, stamp })
  }
  return { entries: entries.sort((a, b) => a.item.name.localeCompare(b.item.name, 'he')), unread }
}

/** @param {Entry | null} entry הפריט שהשתנה, או null לפריט חדש @param {Item} item
 * @returns {Promise<Entry & { copied: boolean }>} copied – הקובץ השתנה בינתיים, והשינוי שלנו נשמר לצידו */
export async function saveItem(entry, item) {
  const put = async (it, file = '', stamp = '') => ({
    state: /** @type {'ok'} */ ('ok'),
    item: it,
    ...(await ask('save', { kind: it.kind, file, stamp, text: writeItem(it) }))
  })
  try {
    return { ...(await put(item, entry?.file, entry?.stamp)), copied: false }
  } catch (e) {
    if (e.status !== 409) throw e
    return { ...(await put({ ...item, id: newId('u'), name: item.name + ' (עותק)' })), copied: true }
  }
}

/** @param {Entry} entry @returns {Promise<boolean>} false – הקובץ השתנה בינתיים, ולכן לא נמחק */
export async function removeItem(entry) {
  try {
    await ask('delete', { kind: entry.item.kind, file: entry.file, stamp: entry.stamp })
    return true
  } catch (e) {
    if (e.status !== 409) throw e
    return false
  }
}
