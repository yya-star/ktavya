// @ts-check
// עבודה ארוכה בחלקים קצרים, כדי שההקלדה לא תיעצר בחיבור גדול

import { stampEnd, stampPart } from '../../util.js'

const SLICE_MS = 8

// חלון מוסתר מקבל זמן לעתים רחוקות, ואין בו הקלדה לעצור: שם ממשיכים ברצף
const breathe = () =>
  document.hidden
    ? null
    : new Promise(resolve => {
        const done = () => {
          document.removeEventListener('visibilitychange', done)
          resolve(null)
        }
        document.addEventListener('visibilitychange', done)
        requestIdleCallback(done, { timeout: 100 })
      })

/** הפונקציה שמתקבלת נקראת בין צעד לצעד: היא מחכה רק כשהחלק כבר ארוך, או כשהצעד הבא ארוך בעצמו (now)
 * @returns {(now?: boolean) => Promise<unknown> | null} */
export function slicer() {
  let start = performance.now()
  return now => {
    if (!now && performance.now() - start < SLICE_MS) return null
    const wait = breathe()
    return wait && wait.then(() => (start = performance.now()))
  }
}

const TEXT = 200000
/** סוף החלק שמתחיל ב־from. תו של שני חלקים לא נחצה @param {string} text @param {number} from */
const endOf = (text, from) => from + TEXT + (/[\ud800-\udbff]/.test(text[from + TEXT - 1] || '') ? 1 : 0)

/** הקובץ של טקסט ארוך, והחתימה שלו (textStamp) @param {string} text @param {string} type @param {ReturnType<typeof slicer>} rest */
export async function textFile(text, type, rest) {
  const parts = []
  let h
  for (let i = 0; i < text.length;) {
    const end = Math.min(text.length, endOf(text, i))
    parts.push(new Blob([text.slice(i, end)]))
    h = stampPart(text, h, i, end)
    i = end
    const wait = rest()
    if (wait) await wait
  }
  return { blob: new Blob(parts, { type }), stamp: stampEnd(text, h ?? stampPart('')) }
}

const BYTES = 1000000
/** file.text() של קובץ גדול, בחלקים @param {File} file @returns {Promise<string>} */
export async function readText(file) {
  if (!(file.size > BYTES)) return file.text()
  const bytes = new Uint8Array(await file.arrayBuffer()),
    decoder = new TextDecoder(),
    rest = slicer(),
    parts = []
  for (let i = 0; i < bytes.length; i += BYTES) {
    parts.push(decoder.decode(bytes.subarray(i, i + BYTES), { stream: true }))
    await rest()
  }
  parts.push(decoder.decode())
  const text = parts.join('')
  await rest(true)
  return text
}

/** קובץ המקור של מסמך Word כמו שהוא עכשיו. בזמן העצירה מתווספים לרשימות שלו אובייקטים, וחלקים שלו מוחלפים (עדכון של תוכן
 * עניינים, עריכה של כותרת). הרשומות עצמן אינן משתנות @param {any} pkg */
export function packageNow(pkg) {
  const now = { ...pkg }
  for (const key in now)
    if (now[key] && typeof now[key] === 'object' && !Array.isArray(now[key])) now[key] = { ...now[key] }
  return now
}

/** JSON.stringify של ערך גדול, שנכתב ל־out בחלקים. רק לנתונים פשוטים, בלי toJSON
 * @param {any} value @param {string[]} out @param {ReturnType<typeof slicer>} rest */
export async function stringifySlices(value, out, rest) {
  if (typeof value === 'string' && value.length > TEXT) {
    out.push('"')
    for (let i = 0; i < value.length;) {
      const end = endOf(value, i)
      out.push(JSON.stringify(value.slice(i, end)).slice(1, -1))
      i = end
      await rest()
    }
    out.push('"')
  } else if (value && typeof value === 'object' && !Array.isArray(value)) {
    let sep = '{'
    for (const [key, part] of Object.entries(value)) {
      const big =
          typeof part === 'string' ? part.length > TEXT : part && typeof part === 'object' && !Array.isArray(part),
        json = big ? '' : JSON.stringify(part)
      if (json === undefined) continue
      out.push(sep, JSON.stringify(key), ':')
      sep = ','
      if (big) await stringifySlices(part, out, rest)
      else out.push(json)
      const wait = rest()
      if (wait) await wait
    }
    out.push(sep === '{' ? '{}' : '}')
  } else out.push(JSON.stringify(value))
}
