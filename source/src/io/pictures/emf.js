// @ts-check
// קובץ EMF: הכותרת, והרשומות לפי הסדר. הציור עצמו ב־gdi.js
import { Gdi, STOCK, bitmapCanvas, color } from './gdi.js'
import { apply, multiply } from './matrix.js'
import { readDib } from './dib.js'
import { plainText } from './gditext.js'
/** @typedef {import('./gdi.js').Point} Point */

/** @param {DataView} v */
export const isEmf = v => v.byteLength > 88 && v.getUint32(0, true) === 1 && v.getUint32(40, true) === 0x464d4520

/** המידות: המסגרת של התמונה ביחידות ההתקן, וגודלה במילימטרים @param {DataView} v */
export function emfFrame(v) {
  const i = at => v.getInt32(at, true),
    perMm = { x: i(72) / (i(80) || 1) || 4, y: i(76) / (i(84) || 1) || 4 }
  let [l, t, r, b] = [24, 28, 32, 36].map(at => i(at) / 100)
  // יש תוכנות שלא כותבות מסגרת; אז הגבולות של מה שצויר
  if (!(r > l && b > t)) [l, t, r, b] = [i(8) / perMm.x, i(12) / perMm.y, (i(16) + 1) / perMm.x, (i(20) + 1) / perMm.y]
  return { perMm, x: l * perMm.x, y: t * perMm.y, w: r - l, h: b - t }
}

// רשומות שלא מציירות דבר ואין להן השפעה על המראה כאן: לוחות צבעים, ניהול צבע, הגדרות מדפסת
const SILENT = new Set([
  ...[13, 14, 16, 20, 21, 23, 48, 49, 50, 51, 52, 68, 70, 98, 99, 100, 101, 104, 105, 106, 109, 110, 111, 112, 113],
  ...[115, 119, 120, 121, 122]
])

/** @param {Uint8Array} bytes @param {Gdi} gdi @param {(file: Uint8Array, type: string) => Promise<ImageBitmap | null>} decode */
export async function playEmf(bytes, gdi, decode) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
    i32 = at => v.getInt32(at, true),
    u32 = at => v.getUint32(at, true),
    i16 = at => v.getInt16(at, true),
    f32 = at => v.getFloat32(at, true),
    box = at => [i32(at), i32(at + 4), i32(at + 8), i32(at + 12)],
    /** @returns {import('./matrix.js').Matrix} */
    /** @type {(at: number) => import('./matrix.js').Matrix} */
    xform = at => [f32(at), f32(at + 4), f32(at + 8), f32(at + 12), f32(at + 16), f32(at + 20)]
  /** @type {Record<number, any>} */
  const objects = {}
  const canvasOf = async (at, head, body, how) => {
    if (!body) return null
    const got = readDib(bytes, at + head, at + body, how)
    if (!got) {
      gdi.skipped++
      return null
    }
    return 'file' in got ? decode(got.file, got.type) : bitmapCanvas(got)
  }
  /** @returns {Point[]} */
  const points = (at, count, short) =>
    Array.from({ length: count }, (_, k) =>
      short ? [i16(at + k * 4), i16(at + k * 4 + 2)] : [i32(at + k * 8), i32(at + k * 8 + 4)]
    )
  /** אזור (RGNDATA): רשימת מלבנים @param {number} at @param {boolean} logical */
  const region = (at, logical) => {
    const path = new Path2D(),
      head = u32(at),
      count = u32(at + 8)
    for (let k = 0; k < count; k++) {
      const [l, t, r, b] = box(at + head + k * 16)
      if (logical) path.addPath(gdi.rect([l, t, r, b]))
      else {
        const [x, y] = apply(gdi.base, l, t),
          [X, Y] = apply(gdi.base, r, b)
        path.rect(x, y, X - x, Y - y)
      }
    }
    return path
  }
  /** @param {Path2D} path @param {number} mode RGN_AND, RGN_OR, RGN_XOR, RGN_DIFF, RGN_COPY */
  const clip = (path, mode) => {
    if (mode === 4) return gdi.exclude(path)
    if (mode === 2 || mode === 3) {
      const last = gdi.now.clips.at(-1)
      if (!last) return
      const both = new Path2D(last.path)
      both.addPath(path)
      gdi.now.clips = [...gdi.now.clips.slice(0, -1), { path: both, rule: mode === 3 ? 'evenodd' : 'nonzero' }]
      return
    }
    if (mode === 5) gdi.now.clips = []
    gdi.clip(path)
  }

  for (let p = 0; p + 8 <= bytes.length;) {
    const type = u32(p),
      size = u32(p + 4),
      d = p + 8,
      { now } = gdi
    if (size < 8 || p + size > bytes.length || type === 14) break
    switch (type) {
      case 1:
        break
      case 2: // POLYBEZIER
      case 85:
        gdi.bezier(points(d + 20, u32(d + 16), type === 85))
        break
      case 3: // POLYGON
      case 86:
        gdi.lines([points(d + 20, u32(d + 16), type === 86)], true)
        break
      case 4: // POLYLINE
      case 87:
        gdi.lines([points(d + 20, u32(d + 16), type === 87)], false)
        break
      case 5: // POLYBEZIERTO
      case 88:
        gdi.lineTo(points(d + 20, u32(d + 16), type === 88), true)
        break
      case 6: // POLYLINETO
      case 89:
        gdi.lineTo(points(d + 20, u32(d + 16), type === 89))
        break
      case 7: // POLYPOLYLINE
      case 8: // POLYPOLYGON
      case 90:
      case 91: {
        const count = u32(d + 16),
          short = type >= 90
        let at = d + 24 + count * 4
        gdi.lines(
          Array.from({ length: count }, (_, k) => {
            const n = u32(d + 24 + k * 4),
              from = at
            at += n * (short ? 4 : 8)
            return points(from, n, short)
          }),
          type === 8 || type === 91
        )
        break
      }
      case 9:
        ;[now.ww, now.wh] = [i32(d), i32(d + 4)]
        break
      case 10:
        ;[now.wx, now.wy] = [i32(d), i32(d + 4)]
        break
      case 11:
        ;[now.vw, now.vh] = [i32(d), i32(d + 4)]
        break
      case 12:
        ;[now.vx, now.vy] = [i32(d), i32(d + 4)]
        break
      case 15: // SETPIXELV
        gdi.fill(gdi.rect([i32(d), i32(d + 4), i32(d) + 1, i32(d + 4) + 1]), {
          kind: 'brush',
          color: color(u32(d + 8))
        })
        break
      case 17:
        now.mode = u32(d)
        break
      case 18:
        now.opaque = u32(d) === 2
        break
      case 19:
        now.rule = u32(d) === 2 ? 'nonzero' : 'evenodd'
        break
      case 22:
        now.align = u32(d)
        break
      case 24:
        now.textColor = color(u32(d))
        break
      case 25:
        now.back = color(u32(d))
        break
      case 26: // OFFSETCLIPRGN
        break
      case 27:
        gdi.moveTo(i32(d), i32(d + 4))
        break
      case 29: // EXCLUDECLIPRECT
        gdi.exclude(gdi.rect(box(d)))
        break
      case 30: // INTERSECTCLIPRECT
        gdi.clip(gdi.rect(box(d)))
        break
      case 31: // SCALEVIEWPORTEXTEX
        now.vw *= i32(d) / (i32(d + 4) || 1)
        now.vh *= i32(d + 8) / (i32(d + 12) || 1)
        break
      case 32: // SCALEWINDOWEXTEX
        now.ww *= i32(d) / (i32(d + 4) || 1)
        now.wh *= i32(d + 8) / (i32(d + 12) || 1)
        break
      case 33:
        gdi.save()
        break
      case 34:
        gdi.restore(i32(d))
        break
      case 35:
        now.world = xform(d)
        break
      case 36: {
        // MODIFYWORLDTRANSFORM: איפוס, הכפלה משמאל, הכפלה מימין או החלפה
        const mode = u32(d + 24)
        now.world =
          mode === 1
            ? [1, 0, 0, 1, 0, 0]
            : mode === 2
              ? multiply(xform(d), now.world)
              : mode === 3
                ? multiply(now.world, xform(d))
                : xform(d)
        break
      }
      case 37: {
        // SELECTOBJECT
        const id = u32(d),
          o = id & 0x80000000 ? STOCK[id & 0xff] : objects[id]
        if (o?.kind === 'pen') now.pen = o
        else if (o?.kind === 'brush') now.brush = o
        else if (o?.kind === 'font') now.font = o
        break
      }
      case 38:
        objects[u32(d)] = {
          ...{ kind: 'pen', style: u32(d + 4), width: Math.abs(i32(d + 8)), color: color(u32(d + 16)) }
        }
        break
      case 39: {
        // CREATEBRUSHINDIRECT: 0 – צבע, 1 – ריק, 2 – קווקוו
        const style = u32(d + 4)
        objects[u32(d)] = {
          kind: 'brush',
          ...(style === 1 ? {} : { color: color(u32(d + 8)) }),
          ...(style === 2 ? { hatch: u32(d + 12) % 6 } : {})
        }
        break
      }
      case 40:
        delete objects[u32(d)]
        break
      case 41: // ANGLEARC
        {
          const [x, y, r] = [i32(d), i32(d + 4), u32(d + 8)],
            from = (-f32(d + 12) * Math.PI) / 180,
            sweep = (-f32(d + 16) * Math.PI) / 180,
            end = from + sweep,
            on = a => /** @type {Point} */ ([x + r * Math.cos(a), y + r * Math.sin(a)]),
            was = now.clockwise
          now.clockwise = sweep > 0
          gdi.arc([x - r, y - r, x + r, y + r], on(from), on(end), 'arcTo')
          now.clockwise = was
        }
        break
      case 42:
        gdi.put(gdi.ellipse(box(d)), true)
        break
      case 43:
        gdi.put(gdi.rect(box(d)), true)
        break
      case 44:
        gdi.put(gdi.rect(box(d), i32(d + 16), i32(d + 20)), true)
        break
      case 45:
      case 46:
      case 47:
      case 55: {
        const kind = /** @type {const} */ ({ 45: 'arc', 46: 'chord', 47: 'pie', 55: 'arcTo' })[type]
        gdi.arc(box(d), [i32(d + 16), i32(d + 20)], [i32(d + 24), i32(d + 28)], kind)
        break
      }
      case 54:
        gdi.lineTo([[i32(d), i32(d + 4)]])
        break
      case 56: // POLYDRAW
      case 92:
        {
          const n = u32(d + 16),
            short = type === 92,
            list = points(d + 20, n, short),
            kinds = d + 20 + n * (short ? 4 : 8)
          for (let k = 0; k < n; k++) {
            const what = bytes[kinds + k] & 6
            if (what === 6) gdi.moveTo(...list[k])
            else if (what === 4) {
              gdi.lineTo(list.slice(k, k + 3), true)
              k += 2
            } else gdi.lineTo([list[k]])
            if (bytes[kinds + k] & 1 && gdi.building) gdi.path?.closePath()
          }
        }
        break
      case 57:
        now.clockwise = u32(d) === 2
        break
      case 58:
        now.miter = Math.max(1, u32(d))
        break
      case 59:
        gdi.path = new Path2D()
        gdi.building = true
        gdi.moveTo(now.x, now.y)
        break
      case 60:
        gdi.building = false
        break
      case 61:
        gdi.path?.closePath()
        break
      case 62: // FILLPATH, STROKEANDFILLPATH, STROKEPATH
      case 63:
      case 64:
        if (gdi.path) {
          if (type !== 64) gdi.fill(gdi.path)
          if (type !== 62) gdi.stroke(gdi.path)
        }
        gdi.path = null
        break
      case 65: // FLATTENPATH
        break
      case 67:
        if (gdi.path) clip(gdi.path, u32(d))
        gdi.path = null
        break
      case 68:
        gdi.path = null
        gdi.building = false
        break
      case 71: {
        // FILLRGN
        const brush = objects[u32(d + 20)]
        gdi.fill(region(d + 24, true), brush?.kind === 'brush' ? brush : now.brush, 'nonzero')
        break
      }
      case 74: // PAINTRGN
        gdi.fill(region(d + 20, true), now.brush, 'nonzero')
        break
      case 75:
        // EXTSELECTCLIPRGN: בלי אזור – ביטול החיתוך
        if (u32(d)) clip(region(d + 8, false), u32(d + 4))
        else now.clips = []
        break
      case 76: // BITBLT
      case 77: {
        // STRETCHBLT
        const to = box(d + 16),
          head = u32(d + 76),
          from = [i32(d + 36), i32(d + 40), ...(type === 77 ? [i32(d + 92), i32(d + 96)] : [to[2], to[3]])],
          image = await canvasOf(p, head, u32(d + 84))
        gdi.picture(image, { to, from: image ? from : undefined, rop: u32(d + 32) })
        break
      }
      case 78: {
        // MASKBLT: איפה שהמסכה לבנה – התמונה
        const to = box(d + 16),
          image = await canvasOf(p, u32(d + 76), u32(d + 84)),
          mask = await canvasOf(p, u32(d + 104), u32(d + 112))
        if (image && mask)
          cut(/** @type {HTMLCanvasElement} */ (image), mask, i32(d + 36) - i32(d + 92), i32(d + 40) - i32(d + 96))
        gdi.picture(image, {
          to,
          from: image ? [i32(d + 36), i32(d + 40), to[2], to[3]] : undefined,
          rop: mask && image ? 0xcc0020 : u32(d + 32) & 0xffffff
        })
        break
      }
      case 79: {
        // PLGBLT: התמונה על מקבילית
        const along = points(d + 16, 3, false),
          image = await canvasOf(p, u32(d + 88), u32(d + 96)),
          from = box(d + 40),
          mask = await canvasOf(p, u32(d + 116), u32(d + 124))
        if (image && mask)
          cut(/** @type {HTMLCanvasElement} */ (image), mask, from[0] - i32(d + 104), from[1] - i32(d + 108))
        gdi.picture(image, { to: [0, 0, 1, 1], from, along })
        break
      }
      case 80: {
        // SETDIBITSTODEVICE: הגודל הוא בפיקסלים של המקור
        const image = await canvasOf(p, u32(d + 40), u32(d + 48)),
          [x, y, sx, sy, w, h] = [16, 20, 24, 28, 32, 36].map(at => i32(d + at))
        if (image) gdi.picture(image, { to: [x, y, w, h], from: [sx, image.height - sy - h, w, h] })
        break
      }
      case 81: {
        // STRETCHDIBITS. המקור נמדד מלמטה, כמו הקובץ
        const image = await canvasOf(p, u32(d + 40), u32(d + 48)),
          [x, y, sx, sy, w, h] = [16, 20, 24, 28, 32, 36].map(at => i32(d + at))
        gdi.picture(image, {
          to: [x, y, i32(d + 64), i32(d + 68)],
          from: image ? [sx, image.height - sy - (h > 0 ? h : 0), w, h] : undefined,
          rop: u32(d + 60)
        })
        break
      }
      case 82: {
        // EXTCREATEFONTINDIRECTW
        const at = d + 4
        let face = ''
        for (let k = 0; k < 32; k++) {
          const c = v.getUint16(at + 28 + k * 2, true)
          if (!c) break
          face += String.fromCharCode(c)
        }
        objects[u32(d)] = {
          ...{ kind: 'font', height: i32(at), width: i32(at + 4), angle: i32(at + 8), weight: i32(at + 16) },
          ...{
            italic: !!bytes[at + 20],
            underline: !!bytes[at + 21],
            strike: !!bytes[at + 22],
            charset: bytes[at + 23]
          },
          face: face.replace(/^@/, '') || 'Arial'
        }
        break
      }
      case 83: // EXTTEXTOUTA
      case 84:
        {
          const count = u32(d + 36),
            flags = u32(d + 44),
            from = p + u32(d + 40),
            // תווים לפי המספר שלהם בגופן: בלי הגופן עצמו אי אפשר לדעת אילו אותיות הן
            glyphs = flags & 0x10 && count
          if (glyphs) {
            gdi.skipped++
            break
          }
          const text =
            type === 84
              ? String.fromCharCode(...Array.from({ length: count }, (_, k) => v.getUint16(from + k * 2, true)))
              : new TextDecoder('windows-1252').decode(bytes.subarray(from, from + count))
          const spaces = u32(d + 64),
            step = flags & 0x2000 ? 8 : 4
          gdi.text(plainText(text, now.font).replace(/\0/g, ''), i32(d + 28), i32(d + 32), {
            dx:
              spaces && spaces + count * step <= size
                ? Array.from({ length: count }, (_, k) => u32(p + spaces + k * step))
                : null,
            box: flags & 6 ? box(d + 48) : null,
            ...{ opaque: !!(flags & 2), clipped: !!(flags & 4) },
            ...{ rtl: !!(flags & 0x80 || now.align & 0x100), visual: !!(flags & 0x1000) }
          })
        }
        break
      case 93: // CREATEMONOBRUSH
      case 94: {
        const image = await canvasOf(p, u32(d + 8), u32(d + 16))
        objects[u32(d)] = image ? { kind: 'brush', bitmap: image } : { kind: 'brush', color: '#808080' }
        break
      }
      case 95: {
        // EXTCREATEPEN
        const style = u32(d + 20),
          geometric = !!(style & 0x10000),
          count = u32(d + 40)
        objects[u32(d)] = {
          ...{ kind: 'pen', style: (style & 15) === 7 ? 0 : style & 15, width: geometric ? u32(d + 24) : 0, geometric },
          ...{ color: color(u32(d + 32)), cap: (style >> 8) & 15, join: (style >> 12) & 15 },
          ...((style & 15) === 7 ? { dashes: Array.from({ length: count }, (_, k) => u32(d + 44 + k * 4)) } : {})
        }
        break
      }
      case 108: {
        // SMALLTEXTOUT
        const count = u32(d + 8),
          flags = u32(d + 12),
          at = d + 28 + (flags & 0x100 ? 0 : 16)
        if (flags & 0x10) {
          gdi.skipped++
          break
        }
        const codes = Array.from({ length: count }, (_, k) =>
          flags & 0x200 ? bytes[at + k] : v.getUint16(at + k * 2, true)
        )
        gdi.text(plainText(String.fromCharCode(...codes), now.font), i32(d), i32(d + 4))
        break
      }
      case 114: {
        // ALPHABLEND
        const blend = u32(d + 32),
          image = await canvasOf(p, u32(d + 76), u32(d + 84), { alpha: blend >>> 24 === 1 })
        if (image)
          gdi.picture(image, {
            ...{ to: box(d + 16), from: [i32(d + 36), i32(d + 40), i32(d + 92), i32(d + 96)] },
            opacity: ((blend >> 16) & 255) / 255
          })
        break
      }
      case 116: {
        // TRANSPARENTBLT: צבע אחד לא מצויר
        const image = await canvasOf(p, u32(d + 76), u32(d + 84)),
          key = u32(d + 32)
        if (image) {
          erase(/** @type {HTMLCanvasElement} */ (image), key)
          gdi.picture(image, { to: box(d + 16), from: [i32(d + 36), i32(d + 40), i32(d + 92), i32(d + 96)] })
        }
        break
      }
      case 118:
        gradient(d)
        break
      default:
        if (!SILENT.has(type)) gdi.skipped++
    }
    p += size
  }

  /** GRADIENTFILL של מלבנים; משולשים נספרים כמה שלא צויר @param {number} d */
  function gradient(d) {
    const corners = u32(d + 16),
      count = u32(d + 20),
      mode = u32(d + 24)
    if (mode > 1) return gdi.skipped++
    const corner = k => {
      const at = d + 28 + k * 16
      return {
        ...{ x: i32(at), y: i32(at + 4) },
        color: `rgb(${[8, 10, 12].map(c => v.getUint16(at + c, true) >> 8).join(', ')})`
      }
    }
    for (let k = 0; k < count; k++) {
      const at = d + 28 + corners * 16 + k * 8,
        a = corner(u32(at)),
        b = corner(u32(at + 4)),
        m = gdi.matrix(),
        [x, y] = apply(m, a.x, a.y),
        [X, Y] = mode ? apply(m, a.x, b.y) : apply(m, b.x, a.y)
      gdi.paint(ctx => {
        const fill = ctx.createLinearGradient(x, y, X, Y)
        fill.addColorStop(0, a.color)
        fill.addColorStop(1, b.color)
        ctx.fillStyle = fill
        ctx.fill(gdi.rect([a.x, a.y, b.x, b.y]))
      })
    }
  }
}

/** מוחק מהתמונה את מה שהמסכה משאירה כמו שהוא @param {HTMLCanvasElement} image @param {CanvasImageSource} mask @param {number} x @param {number} y */
function cut(image, mask, x, y) {
  const ctx = /** @type {CanvasRenderingContext2D} */ (image.getContext('2d')),
    shape = document.createElement('canvas')
  shape.width = image.width
  shape.height = image.height
  const at = /** @type {CanvasRenderingContext2D} */ (shape.getContext('2d'))
  at.drawImage(mask, x, y)
  const got = at.getImageData(0, 0, shape.width, shape.height)
  for (let i = 0; i < got.data.length; i += 4) if (!got.data[i]) got.data[i + 3] = 0
  at.putImageData(got, 0, 0)
  ctx.globalCompositeOperation = 'destination-in'
  ctx.drawImage(shape, 0, 0)
}
/** @param {HTMLCanvasElement} image @param {number} key COLORREF */
function erase(image, key) {
  const ctx = /** @type {CanvasRenderingContext2D} */ (image.getContext('2d')),
    got = ctx.getImageData(0, 0, image.width, image.height),
    d = got.data
  for (let i = 0; i < d.length; i += 4)
    if (d[i] === (key & 255) && d[i + 1] === ((key >> 8) & 255) && d[i + 2] === ((key >> 16) & 255)) d[i + 3] = 0
  ctx.putImageData(got, 0, 0)
}
