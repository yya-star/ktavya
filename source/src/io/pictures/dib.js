// @ts-check
// תמונת סיביות של Windows (DIB) כפי שהיא שמורה בתוך EMF ו־WMF: כותרת, לוח צבעים ושורות פיקסלים

/** @typedef {{ w: number, h: number, data: Uint8ClampedArray }} Bitmap */

const LIMIT = 1 << 26 // פיקסלים; יותר מזה הוא קובץ פגום

/** המקום של צבע בתוך פיקסל, לפי המסכה שלו @param {number} mask */
function channel(mask) {
  if (!mask) return () => 0
  const shift = 31 - Math.clz32(mask & -mask),
    top = (mask >>> shift) >>> 0
  return pixel => (((pixel & mask) >>> shift) * 255) / top
}

/** RLE4 ו־RLE8 לפיקסל בבית @param {Uint8Array} src @param {number} w @param {number} h @param {boolean} half */
function unpackRuns(src, w, h, half) {
  const out = new Uint8Array(w * h)
  let x = 0,
    y = 0
  const put = v => {
    if (x < w && y < h) out[y * w + x] = v
    x++
  }
  for (let i = 0; i + 1 < src.length;) {
    const count = src[i++],
      value = src[i++]
    if (count) {
      for (let k = 0; k < count; k++) put(half ? (k & 1 ? value & 15 : value >> 4) : value)
    } else if (value === 0) {
      x = 0
      y++
    } else if (value === 1) break
    else if (value === 2) {
      x += src[i++]
      y += src[i++]
    } else {
      for (let k = 0; k < value; k++) put(half ? (k & 1 ? src[i + (k >> 1)] & 15 : src[i + (k >> 1)] >> 4) : src[i + k])
      const size = half ? (value + 1) >> 1 : value
      i += size + (size & 1)
    }
  }
  return out
}

/** הכותרת של התמונה ומקום לוח הצבעים @param {DataView} v @param {number} at */
function readHeader(v, at) {
  const size = v.getUint32(at, true)
  if (size === 12)
    return {
      ...{ size, w: v.getUint16(at + 4, true), h: v.getUint16(at + 6, true) },
      ...{ bits: v.getUint16(at + 10, true), packing: 0, used: 0, entry: 3 }
    }
  return {
    ...{ size, w: v.getInt32(at + 4, true), h: v.getInt32(at + 8, true) },
    ...{ bits: v.getUint16(at + 14, true), packing: v.getUint32(at + 16, true) },
    ...{ used: v.getUint32(at + 32, true), entry: 4 }
  }
}

/** הכותרת, המסכות ולוח הצבעים יחד, בבתים: שם מתחילים הפיקסלים כשהם באים מיד אחריהם
 * @param {DataView} v @param {number} at @param {boolean} [indexed] הלוח הוא מספרים בלוח של הקובץ, ולא צבעים */
export function headerSize(v, at, indexed = false) {
  const { size, bits, packing, used, entry } = readHeader(v, at),
    colors = bits <= 8 ? used || 1 << bits : used
  return size + (packing === 3 && size === 40 ? 12 : 0) + colors * (indexed ? 2 : entry)
}

/**
 * @param {Uint8Array} bytes @param {number} head תחילת הכותרת @param {number} body תחילת הפיקסלים
 * @param {{ alpha?: boolean }} [how] alpha – ב־32 סיביות הבית הרביעי הוא שקיפות (AlphaBlend), והצבעים כבר מוכפלים בה
 * @returns {Bitmap | { file: Uint8Array, type: string } | null} file – תמונת JPEG או PNG שלמה בתוך ה־DIB
 */
export function readDib(bytes, head, body, { alpha = false } = {}) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
    { size, w, h: high, bits, packing, entry } = readHeader(v, head),
    h = Math.abs(high)
  if (packing === 4 || packing === 5) {
    const length = v.getUint32(head + 20, true)
    return { file: bytes.subarray(body, body + length), type: packing === 4 ? 'image/jpeg' : 'image/png' }
  }
  if (!(w > 0 && h > 0) || w * h > LIMIT || ![1, 4, 8, 16, 24, 32].includes(bits)) return null
  const stride = ((w * bits + 31) >> 5) * 4,
    pixels = bytes.subarray(body),
    data = new Uint8ClampedArray(w * h * 4),
    runs = packing === 1 || packing === 2 ? unpackRuns(pixels, w, h, packing === 2) : null
  if (!runs && pixels.length < stride * (h - 1) + Math.ceil((w * bits) / 8)) return null
  const masks =
    packing === 3
      ? [0, 4, 8].map(i => v.getUint32(head + 40 + i, true))
      : bits === 16
        ? [0x7c00, 0x3e0, 0x1f]
        : [0xff0000, 0xff00, 0xff]
  const [red, green, blue] = masks.map(channel),
    palette = head + size,
    row = new DataView(pixels.buffer, pixels.byteOffset, pixels.byteLength)
  for (let y = 0; y < h; y++) {
    // השורה הראשונה בקובץ היא התחתונה, אלא אם הגובה שלילי
    const from = runs ? y * w : y * stride,
      to = (high > 0 ? h - 1 - y : y) * w
    for (let x = 0; x < w; x++) {
      const at = (to + x) * 4
      data[at + 3] = 255
      if (bits <= 8) {
        const index = runs
          ? runs[from + x]
          : (pixels[from + ((x * bits) >> 3)] >> (8 - bits - ((x * bits) & 7))) & ((1 << bits) - 1)
        const c = palette + index * entry
        data[at] = bytes[c + 2]
        data[at + 1] = bytes[c + 1]
        data[at + 2] = bytes[c]
      } else if (bits === 24) {
        const p = from + x * 3
        data[at] = pixels[p + 2]
        data[at + 1] = pixels[p + 1]
        data[at + 2] = pixels[p]
      } else {
        const p = bits === 16 ? row.getUint16(from + x * 2, true) : row.getUint32(from + x * 4, true)
        data[at] = red(p)
        data[at + 1] = green(p)
        data[at + 2] = blue(p)
        if (alpha && bits === 32) {
          const a = p >>> 24
          data[at + 3] = a
          if (a) for (let i = 0; i < 3; i++) data[at + i] = (data[at + i] * 255) / a
        }
      }
    }
  }
  return { w, h, data }
}
