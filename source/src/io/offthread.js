// @ts-check
// מה שארוך בשמירה ואינו צריך את הדף: עטיפת הטיוטה ל־JSON, ‏base64, השליחה לשרת המקומי ודחיסת קובץ Word. הוא רץ ב־Worker,
// כדי שהכתיבה לא תיעצר. כשאין Worker אותן פעולות רצות בדף עצמו, והתוצאה זהה.
import { zipSync } from 'fflate'
import { hashString } from '../util.js'
import { versionSummary } from './versionHistory.js'

/** הפעולות. הטקסט של הפונקציה הזו הוא גם הקוד של ה־Worker, ולכן היא נשענת רק על מה שהיא מקבלת
 * @param {typeof hashString} hash @param {typeof versionSummary} summary @param {typeof zipSync} zip
 * @param {string} base הכתובת של השרת; בדף עצמו די בנתיב */
function actions(hash, summary, zip, base) {
  /** @param {string} token @param {string} path @param {any} body */
  const send = async (token, path, body) => {
    const r = await fetch(base + path, {
      method: 'POST',
      headers: { 'X-Ktavya-Token': token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    if (r.ok) return r.json()
    const text = await r.text().catch(() => '')
    throw Object.assign(new Error('שרת רושם: ' + r.status + ' ' + text), { status: r.status })
  }
  return {
    /** @param {string} token @param {string} key @param {any} record */
    async put(token, key, record) {
      await send(token, '/api/kv/put', { key, value: JSON.stringify(record) })
    },
    /** גרסה של החיבור, והשורה שלה ברשימה @param {string} token @param {any} version */
    async putVersion(token, version) {
      const { vid, docId, label, kind, time, json } = version,
        record = { vid, docId, label, kind, time, json, size: json.length, hash: hash(json) }
      await send(token, '/api/kv/put', {
        items: {
          ['v/' + vid]: JSON.stringify(record),
          ['vi/' + docId + '/' + vid]: JSON.stringify(summary(record))
        }
      })
    },
    /** @param {string} token @param {string} path @returns {Promise<{ bytes: Uint8Array<ArrayBuffer>, mtime: number }>} */
    async read(token, path) {
      const { b64, mtime } = await send(token, '/api/file/read', { path }),
        raw = atob(b64),
        bytes = new Uint8Array(raw.length)
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
      return { bytes, mtime }
    },
    /** @param {string} token @param {string} path @param {string | null} expected @param {Blob} blob */
    async write(token, path, expected, blob) {
      const bytes = new Uint8Array(await blob.arrayBuffer())
      let raw = ''
      for (let i = 0; i < bytes.length; i += 0x8000)
        raw += String.fromCharCode.apply(null, /** @type {any} */ (bytes.subarray(i, i + 0x8000)))
      await send(token, '/api/file/write', { path, expected, b64: btoa(raw) })
    },
    /** @param {Record<string, Uint8Array>} files @param {number} level */
    async zip(files, level) {
      return zip(files, { level: /** @type {any} */ (level) })
    }
  }
}

/** @param {any} acts */
function listen(acts) {
  addEventListener('message', async ({ data: { id, name, args } }) => {
    try {
      const out = await acts[name](...args),
        bytes = out?.bytes || out
      postMessage({ id, out }, /** @type {any} */ (bytes?.buffer ? [bytes.buffer] : []))
    } catch (error) {
      postMessage({ id, error: { message: error.message, status: error.status } })
    }
  })
  postMessage({ id: 0 })
}

const IDLE = 60000 // אחרי דקה בלי שמירה ה־Worker נסגר, והזיכרון שלו משתחרר
const here = actions(hashString, versionSummary, zipSync, '')
/** @type {Map<number, { done: (out: any) => void, fail: (error: Error) => void }>} */
const waiting = new Map()
/** @type {Promise<Worker | null> | null} */
let starting = null
/** @type {ReturnType<typeof setTimeout> | undefined} */
let closing
let last = 0

/** @returns {Promise<Worker | null>} null – אי אפשר לפתוח Worker */
function start() {
  return new Promise(resolve => {
    try {
      // ‏fflate נמצא בתוך הספריות של הדף (vendor/runtime.js), והן בסקריפט הראשון שלו
      const library = [...document.scripts].find(s => s.text.includes('window.KYDependencies='))?.text
      if (!library) return resolve(null)
      const code = `self.window = self;${library}\n;(${listen})((${actions})(${hashString}, ${versionSummary}, window.KYDependencies.zipSync, ${JSON.stringify(location.origin)}))`,
        url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })),
        worker = new Worker(url)
      worker.onmessage = ({ data }) => {
        if (!data.id) {
          URL.revokeObjectURL(url)
          return resolve(worker)
        }
        const job = waiting.get(data.id)
        waiting.delete(data.id)
        if (!waiting.size) closing = setTimeout(() => close(worker), IDLE)
        if (data.error) job?.fail(Object.assign(new Error(data.error.message), { status: data.error.status }))
        else job?.done(data.out)
      }
      worker.onerror = event => {
        resolve(null)
        for (const job of waiting.values()) job.fail(new Error(event.message || 'worker'))
        waiting.clear()
      }
    } catch {
      resolve(null)
    }
  })
}
/** @param {Worker} worker */
function close(worker) {
  if (waiting.size) return
  worker.terminate()
  starting = null
}

/** @template {keyof typeof here} K @param {K} name @param {Parameters<(typeof here)[K]>} args
 * @returns {ReturnType<(typeof here)[K]>} */
export function offThread(name, ...args) {
  clearTimeout(closing)
  const run = async () => {
    // דף שנפתח מקובץ אינו בא מהשרת, וה־Worker לא היה מגיע אליו
    const served = name === 'zip' || location.protocol !== 'file:',
      worker = served ? await (starting ||= start()) : null
    if (!worker) return /** @type {any} */ (here[name])(...args)
    return new Promise((done, fail) => {
      waiting.set(++last, { done, fail })
      clearTimeout(closing)
      worker.postMessage({ id: last, name, args })
    })
  }
  return /** @type {any} */ (run())
}
