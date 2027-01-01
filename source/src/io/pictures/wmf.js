// @ts-check
// קובץ WMF (16 סיביות): הרשומות לפי הסדר. הציור עצמו ב־gdi.js
import { Gdi, bitmapCanvas, color } from './gdi.js'
import { headerSize, readDib } from './dib.js'
import { decodeText } from './gditext.js'
/** @typedef {import('./gdi.js').Point} Point */

const PLACEABLE = 0x9ac6cdd7
const headAt = v => (v.byteLength > 22 && v.getUint32(0, true) === PLACEABLE ? 22 : 0)
/** @param {DataView} v */
export function isWmf(v) {
  const at = headAt(v)
  return v.byteLength >= at + 18 && [1, 2].includes(v.getUint16(at, true)) && v.getUint16(at + 2, true) === 9
}

/** הרשומות: סוג, תחילת הנתונים וסופם @param {DataView} v */
function* records(v) {
  for (let p = headAt(v) + 18; p + 6 <= v.byteLength;) {
    const size = v.getUint32(p, true) * 2,
      type = v.getUint16(p + 4, true)
    if (size < 6 || !type || p + size > v.byteLength) return
    yield { type, d: p + 6, end: p + size }
    p += size
  }
}

/** המסגרת ביחידות הרשומות, והגודל במילימטרים (0 – לא כתוב בקובץ) @param {DataView} v */
export function wmfFrame(v) {
  const i16 = at => v.getInt16(at, true)
  let x = 0,
    y = 0,
    w = 0,
    h = 0
  for (const { type, d } of records(v)) {
    if (type === 0x20b && !w) [y, x] = [i16(d), i16(d + 2)]
    if (type === 0x20c && !w) [h, w] = [i16(d), i16(d + 2)]
  }
  if (!headAt(v)) return { x, y, w, h, mm: [0, 0] }
  const [l, t, r, b, inch] = [6, 8, 10, 12, 14].map(i16),
    mm = [Math.abs(r - l), Math.abs(b - t)].map(n => (n / (inch || 1440)) * 25.4)
  return w && h ? { x, y, w, h, mm } : { x: l, y: t, w: r - l, h: b - t, mm }
}

// רשומות שלא מציירות: לוחות צבעים, יחידות מידה (נקבעות לפי המסגרת), הגדרות של הגדלה ומדפסת
const SILENT = new Set([0x35, 0x37, 0x103, 0x105, 0x107, 0x108, 0x139, 0x149, 0x20a, 0x220, 0x231, 0x234, 0x436, 0x626])

/** @param {Uint8Array} bytes @param {Gdi} gdi @param {(file: Uint8Array, type: string) => Promise<ImageBitmap | null>} decode */
export async function playWmf(bytes, gdi, decode) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
    i16 = at => v.getInt16(at, true),
    u16 = at => v.getUint16(at, true),
    u32 = at => v.getUint32(at, true),
    /** ברשומות של WMF הערכים כתובים מהסוף להתחלה @returns {number[]} */
    back = (at, count) => Array.from({ length: count }, (_, k) => i16(at + (count - 1 - k) * 2))
  /** @type {any[]} */
  const objects = []
  const add = o => {
    const free = objects.findIndex(x => !x)
    objects[free < 0 ? objects.length : free] = o
  }
  const canvasOf = async (at, end, indexed = false) => {
    if (at + 12 > end) return null
    const got = readDib(bytes.subarray(0, end), at, at + headerSize(v, at, indexed))
    if (!got) {
      gdi.skipped++
      return null
    }
    return 'file' in got ? decode(got.file, got.type) : bitmapCanvas(got)
  }
  /** @returns {Point[]} */
  const points = (at, count) => Array.from({ length: count }, (_, k) => [i16(at + k * 4), i16(at + k * 4 + 2)])

  for (const { type, d, end } of records(v)) {
    const { now } = gdi
    switch (type) {
      case 0x20b:
        ;[now.wx, now.wy] = back(d, 2)
        break
      case 0x20c:
        ;[now.ww, now.wh] = back(d, 2)
        break
      case 0x20f: // OFFSETWINDOWORG
        now.wx += i16(d + 2)
        now.wy += i16(d)
        break
      case 0x410: {
        // SCALEWINDOWEXT
        const [xn, xd, yn, yd] = back(d, 4)
        now.ww *= xn / (xd || 1)
        now.wh *= yn / (yd || 1)
        break
      }
      case 0x20d: // VIEWPORTORG, VIEWPORTEXT, OFFSETVIEWPORTORG, SCALEVIEWPORTEXT: המקום במסמך הוא של Word, לא של הקובץ
      case 0x20e:
      case 0x211:
      case 0x412:
        break
      case 0x102:
        now.opaque = u16(d) === 2
        break
      case 0x104:
        now.rop = u16(d)
        break
      case 0x12e:
        now.align = u16(d)
        break
      case 0x201:
        now.back = color(u32(d))
        break
      case 0x209:
        now.textColor = color(u32(d))
        break
      case 0x12c: // SELECTCLIPREGION: האזורים עצמם לא נקראים
        now.clips = []
        break
      case 0x12d: {
        const o = objects[u16(d)]
        if (o?.kind === 'pen') now.pen = o
        else if (o?.kind === 'brush') now.brush = o
        else if (o?.kind === 'font') now.font = o
        break
      }
      case 0x1f0:
        objects[u16(d)] = null
        break
      case 0x2fa:
        add({ kind: 'pen', style: u16(d), width: Math.abs(i16(d + 2)), color: color(u32(d + 6)) })
        break
      case 0x2fc: {
        const style = u16(d)
        add({
          kind: 'brush',
          ...(style === 1 ? {} : { color: color(u32(d + 2)) }),
          ...(style === 2 ? { hatch: u16(d + 6) % 6 } : {})
        })
        break
      }
      case 0x142: {
        // DIBCREATEPATTERNBRUSH
        const image = await canvasOf(d + 4, end, u16(d + 2) === 1)
        add(image ? { kind: 'brush', bitmap: image } : { kind: 'brush', color: '#808080' })
        break
      }
      case 0x1f9: // CREATEPATTERNBRUSH
        add({ kind: 'brush', color: '#808080' })
        gdi.skipped++
        break
      case 0xf7: // CREATEPALETTE, CREATEREGION תופסים מקום ברשימה
      case 0x6ff:
        add({ kind: 'other' })
        break
      case 0x2fb: {
        const name = bytes.subarray(d + 18, Math.min(end, d + 50)),
          zero = name.indexOf(0),
          charset = bytes[d + 13]
        const face = decodeText(zero < 0 ? name : name.subarray(0, zero), { charset, face: '' })
        add({
          ...{ kind: 'font', height: i16(d), width: i16(d + 2), angle: i16(d + 4), weight: i16(d + 8) },
          ...{ italic: !!bytes[d + 10], underline: !!bytes[d + 11], strike: !!bytes[d + 12], charset },
          face: face.replace(/^@/, '') || 'Arial'
        })
        break
      }
      case 0x106:
        now.rule = u16(d) === 2 ? 'nonzero' : 'evenodd'
        break
      case 0x1e:
        gdi.save()
        break
      case 0x127:
        gdi.restore(i16(d))
        break
      case 0x214:
        gdi.moveTo(i16(d + 2), i16(d))
        break
      case 0x213:
        gdi.lineTo([[i16(d + 2), i16(d)]])
        break
      case 0x324:
        gdi.lines([points(d + 2, u16(d))], true)
        break
      case 0x325:
        gdi.lines([points(d + 2, u16(d))], false)
        break
      case 0x538: {
        // POLYPOLYGON
        const count = u16(d)
        let at = d + 2 + count * 2
        gdi.lines(
          Array.from({ length: count }, (_, k) => {
            const n = u16(d + 2 + k * 2),
              from = at
            at += n * 4
            return points(from, n)
          }),
          true
        )
        break
      }
      case 0x41b:
        gdi.put(gdi.rect(back(d, 4)), true)
        break
      case 0x418:
        gdi.put(gdi.ellipse(back(d, 4)), true)
        break
      case 0x61c: {
        const [l, t, r, b, w, h] = back(d, 6)
        gdi.put(gdi.rect([l, t, r, b], w, h), true)
        break
      }
      case 0x817: // ARC, PIE, CHORD
      case 0x81a:
      case 0x830: {
        const [l, t, r, b, x1, y1, x2, y2] = back(d, 8)
        gdi.arc([l, t, r, b], [x1, y1], [x2, y2], type === 0x817 ? 'arc' : type === 0x81a ? 'pie' : 'chord')
        break
      }
      case 0x415:
        gdi.exclude(gdi.rect(back(d, 4)))
        break
      case 0x416:
        gdi.clip(gdi.rect(back(d, 4)))
        break
      case 0x41f: {
        // SETPIXEL
        const [x, y] = back(d + 4, 2)
        gdi.fill(gdi.rect([x, y, x + 1, y + 1]), { kind: 'brush', color: color(u32(d)) })
        break
      }
      case 0x521: {
        // TEXTOUT
        const n = u16(d),
          at = d + 2 + n + (n & 1)
        gdi.text(decodeText(bytes.subarray(d + 2, d + 2 + n), now.font), i16(at + 2), i16(at))
        break
      }
      case 0xa32: {
        // EXTTEXTOUT
        const [y, x, n, flags] = [i16(d), i16(d + 2), u16(d + 4), u16(d + 6)],
          boxed = flags & 6,
          from = d + 8 + (boxed ? 8 : 0),
          spaces = from + n + (n & 1)
        if (flags & 0x10 && n) {
          gdi.skipped++
          break
        }
        gdi.text(decodeText(bytes.subarray(from, from + n), now.font), x, y, {
          dx: n && spaces + n * 2 <= end ? Array.from({ length: n }, (_, k) => i16(spaces + k * 2)) : null,
          box: boxed ? [0, 2, 4, 6].map(k => i16(d + 8 + k)) : null,
          ...{ opaque: !!(flags & 2), clipped: !!(flags & 4) },
          ...{ rtl: !!(flags & 0x80 || now.align & 0x100), visual: !!(flags & 0x1000) }
        })
        break
      }
      case 0x940: // DIBBITBLT
      case 0xb41: {
        // DIBSTRETCHBLT. בלי תמונה יש בסוף עוד ערך ריק
        const stretch = type === 0xb41,
          n = stretch ? 8 : 6,
          has = end - (d + 4 + n * 2) > 4,
          list = back(d + 4, has ? n : n + 1),
          rop = u32(d) & 0xffffff
        if (!has) {
          const [x, y, w, h] = list
          gdi.picture(null, { to: [x, y, w, h], rop })
          break
        }
        const image = await canvasOf(d + 4 + n * 2, end),
          [x, y, w, h, sx, sy, sw = w, sh = h] = list
        gdi.picture(image, { to: [x, y, w, h], from: [sx, sy, sw, sh], rop })
        break
      }
      case 0xf43: {
        // STRETCHDIB
        const [x, y, w, h, sx, sy, sw, sh] = back(d + 6, 8),
          image = await canvasOf(d + 22, end, u16(d + 4) === 1)
        gdi.picture(image, {
          to: [x, y, w, h],
          from: image ? [sx, image.height - sy - (sh > 0 ? sh : 0), sw, sh] : undefined,
          rop: u32(d) & 0xffffff
        })
        break
      }
      case 0xd33: {
        // SETDIBTODEV
        const [x, y, w, h, sx, sy] = back(d + 6, 6),
          image = await canvasOf(d + 18, end, u16(d) === 1)
        if (image) gdi.picture(image, { to: [x, y, w, h], from: [sx, image.height - sy - h, w, h] })
        break
      }
      case 0x61d: {
        // PATBLT
        const [x, y, w, h] = back(d + 4, 4)
        gdi.picture(null, { to: [x, y, w, h], rop: u32(d) & 0xffffff })
        break
      }
      default:
        if (!SILENT.has(type)) gdi.skipped++
    }
  }
}
