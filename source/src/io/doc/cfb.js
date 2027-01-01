// @ts-check
// הקובץ המורכב (Compound File) שבתוכו שמור מסמך Word ישן: קובץ שמחולק לזרמים בעלי שם, לפי התיעוד [MS-CFB] של Microsoft

/** הקובץ לא ניתן לקריאה כאן. kind – איזה הסבר להציג (io/fileops/foreign.js) */
export class DocError extends Error {
  /** @param {string} message @param {'damaged' | 'locked' | 'ancient'} [kind] */
  constructor(message, kind = 'damaged') {
    super(message)
    this.kind = kind
  }
}

const END = 0xfffffffa // מכאן והלאה הערכים אינם מספרי מגזרים
const utf16 = new TextDecoder('utf-16le')

/** @param {Uint8Array} bytes @returns {(name: string) => Uint8Array | null} הזרם לפי שמו */
export function compoundFile(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  // Word שלפני 6: הקובץ מתחיל ישר בראש של המסמך
  if ([0xa5db, 0xa5dc, 0xa59b].includes(bytes.length > 2 ? view.getUint16(0, true) : 0))
    throw new DocError('הקובץ נשמר בגרסת Word שקדמה ל־Word 97.', 'ancient')
  if (bytes.length < 512 || view.getUint32(0, true) !== 0xe011cfd0) throw new DocError('מבנה הקובץ אינו תקין.')
  const size = 1 << view.getUint16(30, true),
    smallSize = 1 << view.getUint16(32, true),
    smallLimit = view.getUint32(56, true)
  if (size < 512 || size > 65536 || smallSize > size) throw new DocError('מבנה הקובץ אינו תקין.')
  const count = Math.ceil(bytes.length / size)
  const at = sector => (sector + 1) * size
  const sectorView = sector => {
    const from = at(sector),
      words = Math.max(0, Math.min(size, bytes.length - from)) >> 2
    return Array.from({ length: words }, (_, i) => view.getUint32(from + i * 4, true))
  }
  // טבלת המגזרים: 109 הראשונים בראש הקובץ, והשאר בשרשרת משלהם
  const fatSectors = Array.from({ length: 109 }, (_, i) => view.getUint32(76 + i * 4, true))
  for (let next = view.getUint32(68, true), n = 0; next < END && next < count && n < count; n++) {
    const list = sectorView(next)
    next = list.pop() ?? END
    fatSectors.push(...list)
  }
  /** @type {number[]} */
  const fat = []
  for (const sector of fatSectors) {
    if (sector >= END) continue
    const list = sectorView(sector)
    for (let i = 0; i < size / 4; i++) fat.push(list[i] ?? END)
  }
  /** @param {number[]} table @param {number} start @param {number} most */
  const chain = (table, start, most) => {
    const list = []
    for (let s = start; s < END && s < table.length && list.length < most; s = table[s]) list.push(s)
    return list
  }
  /** @param {number[]} sectors @param {number} each @param {(s: number) => number} from @param {Uint8Array} source */
  const join = (sectors, each, from, source, length = sectors.length * each) => {
    const out = new Uint8Array(Math.max(0, Math.min(length, sectors.length * each)))
    sectors.forEach((s, i) => {
      const part = source.subarray(from(s), Math.min(from(s) + each, from(s) + out.length - i * each))
      if (i * each < out.length) out.set(part, i * each)
    })
    return out
  }
  const big = (start, length) => join(chain(fat, start, count), size, at, bytes, length)
  const directory = big(view.getUint32(48, true))
  const entries = []
  const dir = new DataView(directory.buffer)
  for (let p = 0; p + 128 <= directory.length; p += 128) {
    const nameBytes = Math.min(64, dir.getUint16(p + 64, true)),
      type = directory[p + 66]
    if (!type || nameBytes < 2) continue
    entries.push({
      name: utf16.decode(directory.subarray(p, p + nameBytes - 2)),
      type,
      start: dir.getUint32(p + 116, true),
      size: dir.getUint32(p + 120, true)
    })
  }
  const root = entries.find(e => e.type === 5)
  /** @type {number[] | null} */
  let smallFat = null
  let small = new Uint8Array(0)
  return name => {
    const entry = entries.find(e => e.type === 2 && e.name.toLowerCase() === name.toLowerCase())
    if (!entry) return null
    if (entry.size >= smallLimit || !root) return big(entry.start, entry.size)
    if (!smallFat) {
      const raw = big(view.getUint32(60, true)),
        table = new DataView(raw.buffer)
      smallFat = Array.from({ length: raw.length >> 2 }, (_, i) => table.getUint32(i * 4, true))
      small = big(root.start, root.size)
    }
    return join(chain(smallFat, entry.start, smallFat.length), smallSize, s => s * smallSize, small, entry.size)
  }
}
