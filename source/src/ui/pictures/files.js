// @ts-check
// תמונות וקבצים: בחירת קובץ להחלפה, ושמירה של תמונה מהחיבור כקובץ.
import { el } from '../../util.js'
import { ImageFigure } from '../../editor/figure.js'
import { downloadBlob } from '../../io/storage.js'
import { toPng } from '../../io/export/pictureraster.js'

/** בחירת קובץ תמונה. null – המשתמש ביטל; קובץ שלא נקרא – שגיאה
 * @returns {Promise<{ src: string, natW: number, natH: number } | null>} */
export function pickPicture() {
  return new Promise((resolve, reject) => {
    const input = el('input', { type: 'file', accept: 'image/*' })
    input.oncancel = () => resolve(null)
    input.onchange = async () => {
      const file = input.files[0]
      if (!file) return resolve(null)
      try {
        const image = await ImageFigure.fromFile(file)
        if (!image.natW || !image.natH) throw Error('Unreadable image')
        resolve(/** @type {any} */ (image))
      } catch (error) {
        reject(error)
      }
    }
    input.click()
  })
}

/** תוכן של כתובת data: בתים וסוג @param {string} src */
export function dataBytes(src) {
  const m = /^data:([^;,]+)[^,]*;base64,(.*)$/s.exec(src)
  if (!m) return null
  return { type: m[1], bytes: Uint8Array.from(atob(m[2]), c => c.charCodeAt(0)) }
}

const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif' }

/** שמירת התמונה כקובץ. צורה ותרשים נשמרים כ־PNG ברזולוציה של הדפסה @param {any} a */
export async function savePicture(a) {
  const src = /^data:image\/(png|jpe?g|gif);base64,/i.test(a.src) ? a.src : await toPng(a.src, 300 / 96)
  const data = dataBytes(src)
  if (!data) return false
  const name =
    (a.caption || a.alt || 'תמונה')
      .replace(/[\\/:*?"<>|\n\r]+/g, ' ')
      .trim()
      .slice(0, 60) || 'תמונה'
  downloadBlob(name + '.' + (EXT[data.type] || 'png'), new Blob([data.bytes], { type: data.type }))
  return true
}
