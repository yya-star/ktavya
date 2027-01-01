// @ts-check
// התמונות והצורות של הקובץ הישן (Office Art): תמונה בתוך השורה שמורה בזרם הנתונים, ותמונה צפה – במאגר של המסמך
import { unzlibSync } from 'fflate'
import { Bytes } from './bytes.js'
import { TABLES } from './file.js'

const BOX = new Set([0xf000, 0xf001, 0xf002, 0xf003, 0xf004]) // רשומות שבתוכן רשומות

/** הרשומות שבקטע, וגם מה שבתוך מכלים @param {Bytes} b @returns {Generator<{ type: number, inst: number, at: number, size: number, group: number }>} */
function* records(b, from = 0, to = b.length, group = 0) {
  for (let at = from; at + 8 <= to;) {
    const type = b.u16(at + 2),
      size = Math.min(b.u32(at + 4), to - at - 8)
    if (type < 0xf000) return
    yield { type, inst: b.u16(at) >> 4, at: at + 8, size, group }
    if (BOX.has(type)) yield* records(b, at + 8, at + 8 + size, type === 0xf003 ? group || at + 1 : group)
    at += 8 + size
  }
}

/** @typedef {{ ext: string, data: Uint8Array }} Picture */

/** @param {Bytes} b @param {{ type: number, inst: number, at: number, size: number }} r @returns {Picture | null} */
function blip(b, { type, inst, at, size }) {
  let skip = inst & 1 ? 32 : 16
  if ([0xf01a, 0xf01b, 0xf01c].includes(type)) {
    const head = b.slice(at + skip, 34),
      packed = b.slice(at + skip + 34, Math.min(head.u32(28), size - skip - 34)).data
    let data = packed
    if (head.u8(32) === 0)
      try {
        data = unzlibSync(packed)
      } catch {
        return null
      }
    if (type === 0xf01a) return { ext: 'emf', data }
    return type === 0xf01b ? { ext: 'wmf', data: placeable(data, head) } : null
  }
  skip += 1
  const data = b.slice(at + skip, size - skip).data
  if (type === 0xf01d || type === 0xf02a) return { ext: 'jpeg', data }
  if (type === 0xf01e) return { ext: 'png', data }
  if (type === 0xf029) return { ext: 'tiff', data }
  return type === 0xf01f ? { ext: 'bmp', data: bitmap(data) } : null
}

// ב־WMF שבתוך קובץ חסר הראש שאומר מה גודל התמונה
function placeable(data, head) {
  const out = new Uint8Array(22 + data.length),
    v = new DataView(out.buffer),
    twips = emu => Math.max(1, Math.min(32000, Math.round(emu / 635)))
  v.setUint32(0, 0x9ac6cdd7, true)
  v.setInt16(10, twips(head.u32(20)), true)
  v.setInt16(12, twips(head.u32(24)), true)
  v.setUint16(14, 1440, true)
  let sum = 0
  for (let i = 0; i < 20; i += 2) sum ^= v.getUint16(i, true)
  v.setUint16(20, sum, true)
  out.set(data, 22)
  return out
}

function bitmap(data) {
  const b = new Bytes(data),
    bits = b.u16(14),
    colors = b.u32(32) || (bits <= 8 ? 1 << bits : 0),
    out = new Uint8Array(14 + data.length),
    v = new DataView(out.buffer)
  v.setUint16(0, 0x4d42, true)
  v.setUint32(2, out.length, true)
  v.setUint32(10, 14 + b.u32(0) + colors * 4 + (b.u32(16) === 3 && b.u32(0) === 40 ? 12 : 0), true)
  out.set(data, 14)
  return out
}

/** התמונה של רשומת מאגר: בתוכה, או במקום אחר בקובץ @param {Bytes} b @param {any} r @param {Bytes} [far] */
function stored(b, r, far) {
  const inner = r.at + 36 + b.u8(r.at + 33)
  for (const x of records(b, inner, r.at + r.size)) return blip(b, x)
  const at = b.u32(r.at + 28)
  if (far && at !== 0xffffffff && far.has(at, 8))
    return blip(far, { type: far.u16(at + 2), inst: far.u16(at) >> 4, at: at + 8, size: far.u32(at + 4) })
  return null
}

const isBlip = type => type >= 0xf01a && type <= 0xf02a

/** מאפייני הצורה שנחוצים כאן @param {Bytes} b @param {any} r */
function options(b, r) {
  /** @type {Record<number, number>} */
  const out = {}
  for (let i = 0; i < r.inst && i * 6 < r.size; i++) out[b.u16(r.at + i * 6) & 0x3fff] = b.i32(r.at + i * 6 + 2)
  return out
}
// החיתוך של התמונה, כחלק מהגודל שלה: למעלה, למטה, משמאל, מימין
const cropOf = o => [0x100, 0x101, 0x102, 0x103].map(k => Math.max(-1, Math.min(0.99, (o[k] || 0) / 65536)))

/** תמונה בתוך השורה @param {import('./file.js').DocFile} file @param {number} at
 * @returns {{ picture: Picture, width: number, height: number, crop: number[] } | null} המידות ב־twips */
export function inlinePicture({ data }, at) {
  const size = data.u32(at),
    head = data.u16(at + 4)
  if (head < 46 || size <= head || !data.has(at, head)) return null
  const body = at + head + (data.u16(at + 6) === 0x66 ? 1 + data.u8(at + head) : 0)
  let picture = null,
    crop = [0, 0, 0, 0]
  for (const r of records(data, body, Math.min(data.length, at + size))) {
    if (r.type === 0xf00b) crop = cropOf(options(data, r))
    else if (r.type === 0xf007) picture ||= stored(data, r)
    else if (isBlip(r.type)) picture ||= blip(data, r)
  }
  if (!picture?.data.length) return null
  const part = (goal, scale, a, b) => Math.max(20, Math.round(((goal * (scale || 1000)) / 1000) * (1 - a - b)))
  return {
    picture,
    width: part(data.u16(at + 28), data.u16(at + 32), crop[2], crop[3]),
    height: part(data.u16(at + 30), data.u16(at + 34), crop[0], crop[1]),
    crop
  }
}

/** הצורות הצפות לפי המספר שלהן: התמונה ומספר הטקסט שבתוכן. צורה של קבוצה כוללת את מה שבקבוצה
 * @param {import('./file.js').DocFile} file @returns {Map<number, { pictures: { picture: Picture, crop: number[] }[], texts: number[] }>} */
export function floatingShapes(file) {
  const b = file.part(TABLES.drawings),
    store = [],
    shapes = new Map(),
    groups = new Map()
  const read = (from, to) => {
    let shape = null
    for (const r of records(b, from, to)) {
      if (r.type === 0xf007) store.push(r)
      else if (r.type === 0xf00a) {
        // הצורה הראשונה בקבוצה היא הקבוצה עצמה, ורק אליה מפנה הטקסט
        const lead = r.group && groups.get(r.group)
        shape = lead || { pictures: [], texts: [] }
        if (r.group && !lead) groups.set(r.group, shape)
        shapes.set(b.u32(r.at), shape)
      } else if (r.type === 0xf00b && shape) {
        const o = options(b, r),
          kept = o[0x104] > 0 && store[o[0x104] - 1]
        const picture = kept && stored(b, kept, file.main)
        if (picture) shape.pictures.push({ picture, crop: cropOf(o) })
        if (o[0x80]) shape.texts.push(o[0x80] >>> 16)
      }
    }
  }
  if (b.length < 8) return shapes
  // אחרי המאגר באים הציורים של הגוף ושל הכותרות, ולפני כל אחד מהם בית אחד
  let at = 8 + b.u32(4)
  read(0, at)
  while (at + 9 <= b.length) {
    const end = at + 9 + b.u32(at + 5)
    read(at + 1, Math.min(end, b.length))
    at = end
  }
  return shapes
}
