// @ts-check
// "עמודי Word": הקשר למנוע העמודים (source/word-pages), שרץ ב־Worker ונטען רק כשעוברים לתצוגה.
// את המנוע ואת קובצי הגופנים נותן המפעיל (windows-exe-go/word-pages.go), ולכן אין תצוגה כזו בקובץ HTML שנפתח לבדו.
import { disk } from '../../io/disk.js'
import { fontsIn } from './fontnames.js'

/** @param {string} path @param {any} body @returns {Promise<Uint8Array>} */
async function bytesFrom(path, body) {
  const r = await fetch(path, {
    method: 'POST',
    headers: { 'X-Ktavya-Token': disk.token || '', 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
  if (!r.ok) throw new Error(path + ': ' + r.status)
  return new Uint8Array(await r.arrayBuffer())
}

/** קובצי המשפחה, כל אחד אחרי האורך שלו @param {Uint8Array} all */
function splitFiles(all) {
  const view = new DataView(all.buffer, all.byteOffset, all.byteLength),
    files = []
  for (let at = 0; at + 4 <= all.length;) {
    const n = view.getUint32(at, true)
    files.push(all.slice(at + 4, at + 4 + n))
    at += 4 + n
  }
  return files
}

/** הגופנים המובנים של רושם (vendor/fonts.css) אינם מותקנים במחשב, והקובץ שלהם בתוך הדף @param {string} family */
async function builtIn(family) {
  const found = []
  for (const sheet of document.styleSheets)
    for (const rule of sheet.cssRules) {
      if (!(rule instanceof CSSFontFaceRule)) continue
      const url = /url\("?data:[^,]*;base64,([^")]+)/.exec(rule.style.getPropertyValue('src'))?.[1]
      if (url && rule.style.getPropertyValue('font-family').replace(/["']/g, '').toLowerCase() === family.toLowerCase())
        found.push(Uint8Array.from(atob(url), c => c.charCodeAt(0)))
    }
  return found
}

/** גופנים שיש בהם עברית, למסמך שהגופן שלו חסר במחשב או שאין בו עברית */
const SPARE = ['Times New Roman', 'Arial', 'David', 'Frank Ruhl Libre']

/** מאיפה באים המנוע והגופנים. הבדיקות מחליפות אותו */
export const source = {
  ready: () => disk.on,
  worker: '/word-pages.js',
  engine: () => bytesFrom('/api/word-pages/engine', {}),
  /** @param {string} family */
  font: async family => {
    const files = splitFiles(await bytesFrom('/api/word-pages/font', { family }))
    return files.length ? files : builtIn(family)
  }
}

export class PageEngine {
  constructor() {
    /** @type {Map<number, { done: (out: any[]) => void, fail: (e: Error) => void }>} */
    this.waiting = new Map()
    this.last = 0
    this.asked = new Set()
  }

  async start() {
    const wasm = await source.engine()
    this.worker = new Worker(source.worker)
    this.worker.onmessage = ({ data }) => {
      const w = this.waiting.get(data.id)
      this.waiting.delete(data.id)
      if (data.error != null) w?.fail(new Error(data.error))
      else w?.done(data.out)
    }
    this.worker.onerror = e => this.stop(new Error(e.message || 'word-pages'))
    await this.run([['start', wasm]])
    await this.addFonts(SPARE)
  }

  /** @param {any[][]} calls @returns {Promise<any[]>} */
  run(calls) {
    return new Promise((done, fail) => {
      if (!this.worker) return fail(new Error('word-pages: stopped'))
      const id = ++this.last
      this.waiting.set(id, { done, fail })
      this.worker.postMessage({ id, calls })
    })
  }

  /** קובץ שלם: הגופנים שלו, והעימוד @param {Uint8Array} docx @returns {Promise<Float32Array>} רוחב, גובה ומספר של כל עמוד */
  async show(docx) {
    await this.addFonts(await fontsIn(docx))
    let [, sizes, missing] = await this.run([['open', docx], ['layout'], ['missing']])
    if (await this.addFonts(missing)) [sizes] = await this.run([['layout']])
    return sizes
  }

  /** גופנים שעוד לא נשאל עליהם @param {string[]} families @returns {Promise<boolean>} האם נוסף גופן */
  async addFonts(families) {
    const fresh = families.filter(f => f && !this.asked.has(f.toLowerCase()))
    for (const f of fresh) this.asked.add(f.toLowerCase())
    const files = (await Promise.all(fresh.map(f => source.font(f).catch(() => [])))).flat()
    if (!files.length) return false
    const [n] = await this.run([['fonts', files]])
    return n > 0
  }

  stop(error = new Error('word-pages: stopped')) {
    this.worker?.terminate()
    this.worker = null
    for (const w of this.waiting.values()) w.fail(error)
    this.waiting.clear()
  }
}
