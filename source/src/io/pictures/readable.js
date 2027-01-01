// @ts-check
// תמונות שדפדפן לא יודע להציג – EMF, ‏WMF ו־TIFF, גם מכווצות (emz, ‏wmz) – מצוירות ל־PNG. הקובץ המקורי נשאר במסמך, וטביעה שלו
// נכתבת בתוך ה־PNG: כך שמירה של המסמך מוצאת אותו ומפנה אליו, ולא מחליפה אותו בעותק (word/wordmode/pictures.js)
import { Gdi, bitmapCanvas } from './gdi.js'
import { emfFrame, isEmf, playEmf } from './emf.js'
import { isWmf, playWmf, wmfFrame } from './wmf.js'
import { isTiff, readTiff } from './tiff.js'
import { stamp } from './origin.js'

// די להדפסה בגודל של עמוד, ולא יותר מהגודל שרושם מקטין אליו (editor/figure.js)
const DPI = 300
const MOST = 2800
const LEAST = 400

const viewOf = bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

/** @param {Uint8Array} bytes */
async function unzip(bytes) {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes
  const stream = new Blob([/** @type {any} */ (bytes)]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}
/** @param {Uint8Array} file @param {string} type */
const decode = (file, type) => createImageBitmap(new Blob([/** @type {any} */ (file)], { type })).catch(() => null)

/** @param {number} w @param {number} h מילימטרים, או כל יחידה אחרת כש־known הוא false @param {boolean} known */
function canvasFor(w, h, known) {
  const long = Math.max(w, h),
    k = Math.min(MOST, Math.max(LEAST, known ? (long / 25.4) * DPI : MOST / 2)) / long,
    c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w * k))
  c.height = Math.max(1, Math.round(h * k))
  return c
}

/**
 * @param {Uint8Array} source
 * @returns {Promise<{ src: string, partial: boolean } | null>} partial – חלק מהציור הוא מסוג שלא נתמך. null – אי אפשר להציג
 */
export async function readablePicture(source) {
  const bytes = await unzip(source),
    v = viewOf(bytes)
  /** @type {HTMLCanvasElement} */
  let canvas
  let partial = false
  if (isTiff(v)) {
    const got = await readTiff(bytes, decode)
    if (!got) return null
    canvas = bitmapCanvas(got)
  } else {
    const emf = isEmf(v)
    if (!emf && !isWmf(v)) return null
    /** @type {Gdi} */
    let gdi
    if (emf) {
      const { perMm, x, y, w, h } = emfFrame(v)
      if (!(w > 0 && h > 0)) return null
      canvas = canvasFor(w, h, true)
      const sx = canvas.width / (w * perMm.x),
        sy = canvas.height / (h * perMm.y)
      gdi = new Gdi(/** @type {any} */ (canvas.getContext('2d')), [sx, 0, 0, sy, -x * sx, -y * sy], perMm)
      await playEmf(bytes, gdi, decode)
    } else {
      const { x, y, w, h, mm } = wmfFrame(v)
      if (!w || !h) return null
      canvas = mm[0] && mm[1] ? canvasFor(mm[0], mm[1], true) : canvasFor(Math.abs(w), Math.abs(h), false)
      // המסגרת של הקובץ ממלאת את התמונה
      const long = mm[0] || (Math.abs(w) / Math.max(Math.abs(w), Math.abs(h))) * 100
      gdi = new Gdi(/** @type {any} */ (canvas.getContext('2d')), [1, 0, 0, 1, 0, 0], {
        x: canvas.width / long,
        y: canvas.width / long
      })
      Object.assign(gdi.now, { mode: 8, wx: x, wy: y, ww: w, wh: h, vw: canvas.width, vh: canvas.height })
      await playWmf(bytes, gdi, decode)
    }
    if (!gdi.drawn) return null
    partial = gdi.skipped > 0
  }
  return { src: stamp(canvas.toDataURL('image/png'), source), partial }
}
