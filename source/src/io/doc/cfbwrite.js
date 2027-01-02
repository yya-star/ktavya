// @ts-check
// כתיבה של קובץ מורכב (Compound File) לפי התיעוד [MS-CFB] של Microsoft: זרמים ותיקיות בתוך קובץ אחד. הקריאה – cfb.js

const SECTOR = 512
const SMALL = 64
const SMALL_LIMIT = 4096 // זרם קצר מזה נשמר בזרם המשותף של הקצרים
const IN_HEAD = 109 // מגזרי הטבלה שרשומים בראש הקובץ עצמו
const PER_SECTOR = SECTOR / 4
const FREE = 0xffffffff
const END = 0xfffffffe
const TABLE = 0xfffffffd
const TABLE_LIST = 0xfffffffc

/** תיקייה: השמות שבה, וכל אחד זרם או תיקייה @typedef {{ [name: string]: Uint8Array | Tree }} Tree */
/** @typedef {{ name: string, type: 1 | 2 | 5, data: Uint8Array, left: number, right: number, child: number, black: boolean, start: number }} Entry */

/** הסדר שבו Word מחפש שם בתיקייה: קודם האורך ואחר כך האותיות @param {string} a @param {string} b */
const order = (a, b) => a.length - b.length || (a.toUpperCase() < b.toUpperCase() ? -1 : 1)

/** הרשומות של כל התיקיות, וכל תיקייה היא עץ מאוזן @param {Tree} tree */
function entriesOf(tree) {
  /** @type {Entry[]} */
  const list = []
  /** @param {string} name @param {1 | 2 | 5} type */
  const add = (name, type, /** @type {Uint8Array} */ data = new Uint8Array(0)) =>
    list.push({ name, type, data, left: FREE, right: FREE, child: FREE, black: true, start: 0 }) - 1
  /** @param {Tree} folder */
  const fill = folder => {
    const names = Object.keys(folder).sort(order),
      levels = Math.floor(Math.log2(names.length + 1)) // השורות המלאות. השורה שאחריהן אדומה, וכך העץ תקין
    /** @returns {number} */
    const branch = (from, to, depth) => {
      if (from >= to) return FREE
      const middle = (from + to) >> 1,
        name = names[middle],
        item = folder[name],
        at = item instanceof Uint8Array ? add(name, 2, item) : add(name, 1)
      list[at].black = depth < levels
      list[at].left = branch(from, middle, depth + 1)
      list[at].right = branch(middle + 1, to, depth + 1)
      if (!(item instanceof Uint8Array)) list[at].child = fill(item)
      return at
    }
    return branch(0, names.length, 0)
  }
  add('Root Entry', 5)
  list[0].child = fill(tree)
  return list
}

/** @param {Tree} tree @returns {Uint8Array<ArrayBuffer>} */
export function writeCompound(tree) {
  const entries = entriesOf(tree)
  // הזרמים הקצרים, זה אחרי זה, וטבלת ההמשכים שלהם
  /** @type {number[]} */
  const smallTable = []
  const small = entries.filter(e => e.type === 2 && e.data.length < SMALL_LIMIT)
  let smallSize = 0
  for (const entry of small) {
    const count = Math.ceil(entry.data.length / SMALL)
    entry.start = count ? smallSize / SMALL : END
    for (let i = 0; i < count; i++) smallTable.push(i + 1 < count ? entry.start + i + 1 : END)
    smallSize += count * SMALL
  }
  const shared = new Uint8Array(smallSize)
  for (const entry of small) if (entry.data.length) shared.set(entry.data, entry.start * SMALL)
  entries[0].data = shared

  const sectors = bytes => Math.ceil(bytes / SECTOR)
  while (entries.length % 4) entries.push({ ...entries[0], name: '', data: new Uint8Array(0) })
  const parts = [
    ...entries.filter(e => e.type === 5 && e.name).map(e => ({ size: e.data.length, entry: e })),
    ...entries.filter(e => e.type === 2 && e.data.length >= SMALL_LIMIT).map(e => ({ size: e.data.length, entry: e }))
  ]
  const content = parts.reduce((sum, p) => sum + sectors(p.size), 0),
    folders = sectors(entries.length * 128),
    smallTables = sectors(smallTable.length * 4)
  // הטבלה מתארת גם את המגזרים של עצמה ושל הרשימה שלה
  let tables = 0,
    lists = 0
  for (;;) {
    const all = content + folders + smallTables + tables + lists,
      need = Math.ceil(all / PER_SECTOR),
      needLists = Math.ceil(Math.max(0, need - IN_HEAD) / (PER_SECTOR - 1))
    if (need === tables && needLists === lists) break
    tables = need
    lists = needLists
  }
  const out = new Uint8Array((1 + content + folders + smallTables + tables + lists) * SECTOR),
    view = new DataView(out.buffer)
  /** @type {(at: number, value: number) => void} */
  const u16 = (at, value) => view.setUint16(at, value, true)
  /** @type {(at: number, value: number) => void} */
  const u32 = (at, value) => view.setUint32(at, value, true)
  const place = sector => (sector + 1) * SECTOR
  const tableAt = 0,
    listAt = tables,
    folderAt = listAt + lists,
    smallAt = folderAt + folders
  let next = smallAt + smallTables
  /** @param {number} sector @param {number} value */
  const link = (sector, value) => u32(place(tableAt) + sector * 4, value)
  const chain = (from, count) => {
    for (let i = 0; i < count; i++) link(from + i, i + 1 < count ? from + i + 1 : END)
  }
  out.fill(0xff, place(tableAt), place(folderAt))
  for (let i = 0; i < tables; i++) link(tableAt + i, TABLE)
  for (let i = 0; i < lists; i++) link(listAt + i, TABLE_LIST)
  chain(folderAt, folders)
  chain(smallAt, smallTables)
  for (const { size, entry } of parts) {
    entry.start = size ? next : END
    out.set(entry.data, place(next))
    chain(next, sectors(size))
    next += sectors(size)
  }
  out.fill(0xff, place(smallAt), place(smallAt + smallTables))
  smallTable.forEach((value, i) => u32(place(smallAt) + i * 4, value))

  out.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
  u16(24, 0x3e)
  u16(26, 3)
  u16(28, 0xfffe)
  u16(30, 9)
  u16(32, 6)
  u32(44, tables)
  u32(48, folderAt)
  u32(56, SMALL_LIMIT)
  u32(60, smallTables ? smallAt : END)
  u32(64, smallTables)
  u32(68, lists ? listAt : END)
  u32(72, lists)
  for (let i = 0; i < IN_HEAD; i++) u32(76 + i * 4, i < tables ? tableAt + i : FREE)
  for (let i = IN_HEAD; i < tables; i++) {
    const n = i - IN_HEAD,
      each = PER_SECTOR - 1
    u32(place(listAt + Math.floor(n / each)) + (n % each) * 4, tableAt + i)
  }
  for (let i = 0; i < lists; i++) u32(place(listAt + i) + SECTOR - 4, i + 1 < lists ? listAt + i + 1 : END)

  entries.forEach((entry, i) => {
    const at = place(folderAt) + i * 128
    u32(at + 68, FREE)
    u32(at + 72, FREE)
    u32(at + 76, FREE)
    if (!entry.name) return
    for (let c = 0; c < entry.name.length; c++) u16(at + c * 2, entry.name.charCodeAt(c))
    u16(at + 64, entry.name.length * 2 + 2)
    out[at + 66] = entry.type
    out[at + 67] = +entry.black
    u32(at + 68, entry.left)
    u32(at + 72, entry.right)
    u32(at + 76, entry.child)
    if (entry.type === 1) return
    u32(at + 116, entry.start)
    u32(at + 120, entry.data.length)
  })
  return out
}
