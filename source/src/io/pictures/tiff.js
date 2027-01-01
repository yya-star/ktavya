// @ts-check
// קובץ TIFF: העמוד הראשון. שחור־לבן, אפור, לוח צבעים, RGB ו־CMYK; בלי דחיסה, PackBits, ‏LZW, ‏Deflate, פקס ו־JPEG
import { unfax } from './fax.js'
/** @typedef {import('./dib.js').Bitmap} Bitmap */

const LIMIT = 1 << 27
/** @param {DataView} v */
export const isTiff = v => v.byteLength > 8 && [0x49492a00, 0x4d4d002a].includes(v.getUint32(0))

/** @param {Uint8Array} src @param {number} size */
function packBits(src, size) {
  const out = new Uint8Array(size)
  for (let i = 0, o = 0; i < src.length && o < size;) {
    const n = (src[i++] << 24) >> 24
    if (n >= 0) {
      out.set(src.subarray(i, i + Math.min(n + 1, size - o)), o)
      i += n + 1
      o += n + 1
    } else if (n !== -128) {
      out.fill(src[i++], o, o + 1 - n)
      o += 1 - n
    }
  }
  return out
}

/** @param {Uint8Array} src @param {number} size */
function lzw(src, size) {
  const out = new Uint8Array(size),
    from = new Uint32Array(4097), // תחילת המחרוזת של כל קוד בתוך הפלט
    length = new Uint16Array(4097)
  let bits = 9,
    next = 258,
    at = 0,
    o = 0,
    last = -1
  while (o < size && at + bits <= src.length * 8) {
    const byte = at >> 3,
      word = ((src[byte] << 16) | ((src[byte + 1] || 0) << 8) | (src[byte + 2] || 0)) >>> 0,
      code = (word >> (24 - bits - (at & 7))) & ((1 << bits) - 1)
    at += bits
    if (code === 257) break
    if (code === 256) {
      bits = 9
      next = 258
      last = -1
      continue
    }
    const begin = o
    if (code < 256) out[o++] = code
    else if (code < next) for (let k = 0; k < length[code] && o < size; k++) out[o++] = out[from[code] + k]
    else if (last >= 0) {
      // קוד שעוד לא נרשם: המחרוזת הקודמת והאות הראשונה שלה
      for (let k = last; k < begin && o < size; k++) out[o++] = out[k]
      if (o < size) out[o++] = out[last]
    } else break
    if (last >= 0 && next < 4096) {
      from[next] = last
      length[next++] = begin - last + 1
    }
    last = begin
    if (next + 1 >= 1 << bits && bits < 12) bits++
  }
  return out
}

/** @param {Uint8Array} src @param {number} size */
async function inflate(src, size) {
  const reader = new Blob([/** @type {any} */ (src)])
      .stream()
      .pipeThrough(new DecompressionStream('deflate'))
      .getReader(),
    out = new Uint8Array(size)
  let o = 0
  try {
    while (o < size) {
      const { value, done } = await reader.read()
      if (done) break
      out.set(value.subarray(0, size - o), o)
      o += value.length
    }
  } catch (e) {
    if (!o) throw e // קובץ קטוע: מה שנקרא עד כה
  }
  await reader.cancel().catch(() => {})
  return out
}

const REVERSED = Uint8Array.from({ length: 256 }, (_, b) => {
  let r = 0
  for (let i = 0; i < 8; i++) r |= ((b >> i) & 1) << (7 - i)
  return r
})

/** @param {Uint8Array} bytes @param {(file: Uint8Array, type: string) => Promise<ImageBitmap | null>} decode
 * @returns {Promise<(Bitmap & { perInch?: number }) | null>} null – סוג שאין לו תמיכה */
export async function readTiff(bytes, decode) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
    le = v.getUint16(0) === 0x4949,
    u16 = at => v.getUint16(at, le),
    u32 = at => v.getUint32(at, le),
    dir = u32(4)
  /** @type {Map<number, number[]>} */
  const tags = new Map()
  for (let i = 0, n = u16(dir); i < n; i++) {
    const at = dir + 2 + i * 12,
      type = u16(at + 2),
      count = u32(at + 4),
      size = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1 }[type]
    if (!size || count > 1 << 22) continue
    const from = size * count > 4 ? u32(at + 8) : at + 8
    if (from + size * count > bytes.length) continue
    tags.set(
      u16(at),
      Array.from({ length: count }, (_, k) => {
        const p = from + k * size
        return size === 1 ? bytes[p] : size === 2 ? u16(p) : size === 4 ? u32(p) : u32(p) / (u32(p + 4) || 1)
      })
    )
  }
  const tag = (id, otherwise) => tags.get(id)?.[0] ?? otherwise
  const w = tag(256, 0),
    h = tag(257, 0),
    depth = tag(258, 1),
    packing = tag(259, 1),
    color = tag(262, 1),
    samples = tag(277, 1),
    planar = tag(284, 1) === 2,
    predictor = tag(317, 1),
    fax = [2, 3, 4].includes(packing)
  const known = [1, 2, 3, 4, 5, 6, 7, 8, 32773, 32946].includes(packing) && [0, 1, 2, 3, 5, 6].includes(color)
  if (!w || !h || w * h > LIMIT || !known || ![1, 2, 4, 8, 16].includes(depth) || tag(339, 1) > 2) return null
  // JPEG בתוך TIFF: הדפדפן מפענח אותו, ולכן רק צבעים רגילים
  const jpeg = packing === 7 || packing === 6
  if ((jpeg && (planar || color === 5 || depth !== 8)) || (color === 6 && !jpeg) || (fax && samples !== 1)) return null

  const tiled = tags.has(324),
    bw = tiled ? tag(322, w) : w,
    bh = tiled ? tag(323, h) : Math.min(h, tag(278, h)),
    offsets = tags.get(tiled ? 324 : 273) || [],
    lengths = tags.get(tiled ? 325 : 279) || [],
    across = Math.ceil(w / bw),
    down = Math.ceil(h / bh),
    each = planar ? 1 : samples,
    stride = Math.ceil((bw * each * depth) / 8),
    data = new Uint8ClampedArray(w * h * 4)
  /** הערכים של כל פיקסל, 0–255 (בלוח צבעים: המספר עצמו) */
  const values = jpeg ? null : new Uint8Array(w * h * samples)
  if (offsets.length < across * down * (planar ? samples : 1) && packing !== 6) return null

  for (let b = 0; b < offsets.length; b++) {
    const plane = planar ? Math.floor(b / (across * down)) : 0,
      n = b % (across * down),
      x0 = (n % across) * bw,
      y0 = Math.floor(n / across) * bh,
      rows = tiled ? bh : Math.min(bh, h - y0)
    let raw = bytes.subarray(offsets[b], offsets[b] + (lengths[b] ?? bytes.length))
    if (plane >= samples || rows <= 0) break
    if (jpeg) {
      const picture = await decode(joinJpeg(raw, tags, bytes), 'image/jpeg')
      if (!picture) return null
      const c = document.createElement('canvas')
      c.width = picture.width
      c.height = picture.height
      const ctx = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'))
      ctx.drawImage(picture, 0, 0)
      const got = ctx.getImageData(0, 0, c.width, c.height)
      for (let y = 0; y < Math.min(rows, c.height, h - y0); y++) {
        const line = got.data.subarray(y * c.width * 4, (y * c.width + Math.min(c.width, w - x0)) * 4)
        data.set(line, ((y0 + y) * w + x0) * 4)
      }
      continue
    }
    if (tag(266, 1) === 2) raw = raw.map(x => REVERSED[x])
    const size = stride * rows
    let block = raw
    if (fax) {
      const options = tag(292, 0)
      block = unfax(raw, bw, rows, {
        group4: packing === 4,
        twoD: packing === 3 && !!(options & 1),
        aligned: packing === 2
      })
    } else if (packing === 32773) block = packBits(raw, size)
    else if (packing === 5) block = lzw(raw, size)
    else if (packing === 8 || packing === 32946) block = await inflate(raw, size)
    if (!fax && predictor === 2 && depth >= 8) undoDifferences(block, { bw, rows, each, stride, depth, le })
    for (let y = 0; y < Math.min(rows, h - y0); y++)
      for (let x = 0; x < Math.min(bw, w - x0); x++)
        for (let s = 0; s < each; s++) {
          const i = x * each + s
          let value
          if (fax) value = block[y * bw + x]
          else if (depth === 8) value = block[y * stride + i]
          else if (depth === 16) value = block[y * stride + i * 2 + (le ? 1 : 0)]
          else {
            value = (block[y * stride + ((i * depth) >> 3)] >> (8 - depth - ((i * depth) & 7))) & ((1 << depth) - 1)
            if (color !== 3) value *= 255 / ((1 << depth) - 1)
          }
          ;/** @type {Uint8Array} */ (values)[((y0 + y) * w + x0 + x) * samples + plane + s] = value
        }
  }
  if (values) toRgb(values, data, { w, h, samples, color, fax, palette: tags.get(320), extra: tag(338, 0), depth })
  const unit = tag(296, 2) === 3 ? 2.54 : 1,
    perInch = tag(282, 0) * unit
  return { w, h, data, ...(perInch > 20 && perInch < 5000 ? { perInch } : {}) }
}

/** ערכים שנשמרו כהפרש מהפיקסל שלפניהם */
function undoDifferences(block, { bw, rows, each, stride, depth, le }) {
  const v = new DataView(block.buffer, block.byteOffset, block.byteLength)
  for (let y = 0; y < rows; y++)
    for (let i = each; i < bw * each; i++) {
      const at = y * stride + (i * depth) / 8
      if (depth === 8) block[at] += block[at - each]
      else v.setUint16(at, v.getUint16(at, le) + v.getUint16(at - each * 2, le), le)
    }
}

function toRgb(values, data, { w, h, samples, color, fax, palette, extra, depth }) {
  const colors = color === 2 ? 3 : color === 5 ? 4 : 1,
    alpha = samples > colors && (extra === 1 || extra === 2) ? colors : 0,
    third = palette ? palette.length / 3 : 0,
    // לוח צבעים של תוכנות ישנות כתוב ב־0–255 ולא ב־0–65535
    wide = palette?.some(c => c > 255) ? 257 : 1
  for (let i = 0, p = 0, q = 0; i < w * h; i++, p += samples, q += 4) {
    let r, g, b
    if (color === 2) [r, g, b] = [values[p], values[p + 1], values[p + 2]]
    else if (color === 5) {
      const k = 255 - values[p + 3]
      ;[r, g, b] = [0, 1, 2].map(c => ((255 - values[p + c]) * k) / 255)
    } else if (color === 3 && palette && depth <= 8)
      [r, g, b] = [0, 1, 2].map(c => palette[c * third + values[p]] / wide)
    else {
      // בפקס 1 הוא שחור כשהלבן הוא 0
      const level = fax ? values[p] * 255 : values[p]
      r = g = b = color === 0 ? 255 - level : level
    }
    const a = alpha ? values[p + alpha] : 255
    // extra=1: הצבעים כבר מוכפלים בשקיפות
    const k = alpha && extra === 1 && a ? 255 / a : 1
    data[q] = r * k
    data[q + 1] = g * k
    data[q + 2] = b * k
    data[q + 3] = a
  }
}

/** הטבלאות של JPEG שנשמרו פעם אחת לכל הקובץ נכנסות לתחילת כל חלק @param {Uint8Array} part @param {Map<number, number[]>} tags @param {Uint8Array} bytes */
function joinJpeg(part, tags, bytes) {
  const whole = tags.get(513)?.[0]
  // JPEG בשיטה הישנה: הקובץ שלם, והמקום שלו רשום בנפרד
  if (whole && bytes[whole] === 0xff && bytes[whole + 1] === 0xd8)
    return bytes.subarray(whole, whole + (tags.get(514)?.[0] || bytes.length))
  const tables = tags.get(347)
  if (!tables || part[0] !== 0xff || part[1] !== 0xd8) return part
  const out = new Uint8Array(tables.length - 2 + part.length - 2)
  out.set(tables.slice(0, -2))
  out.set(part.subarray(2), tables.length - 2)
  return out
}
