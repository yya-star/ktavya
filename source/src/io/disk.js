// @ts-check
// גשר לשרת המקומי של המפעיל (windows-exe-go/server.go).
// כשהתוכנה נפתחת מ־http://127.0.0.1:<port>/ (המפעיל), כל המצב נשמר בדיסק דרך השרת:
//   ls  – תחליף סינכרוני ל־localStorage (העדפות, יומן עריכה, מקום הסמן): נטען כולו בפתיחה, כל שינוי נכתב מיד לדיסק;
//   driveStore – טיוטות וגרסאות (במקום IndexedDB);
//   DiskHandle – "ידית קובץ" לקובץ שנפתח מהמפעיל, באותו ממשק כמו של הדפדפן (getFile / createWritable),
//     כך שכל קוד השמירה הקיים כותב ישר לקובץ המקורי (בשרת: קובץ זמני ואז החלפה).
// כשהתוכנה נפתחת מקובץ HTML מקומי (המצב הישן, או כשהשרת לא עלה) – הכול כמו קודם (localStorage + IndexedDB).
import { versionSummary } from './versionHistory.js'
import { offThread } from './offthread.js'
import { surplusVersions } from './versionKeep.js'
import { hashString } from '../util.js'

export const disk = { on: false, token: null, error: null, writeError: null, migrated: null }
const TOKEN_KEY = 'ky-token'

async function api(path, body, opts = {}) {
  const r = await fetch(path, {
    method: 'POST',
    headers: { 'X-Ktavya-Token': disk.token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
    keepalive: !!opts.keepalive
  })
  if (!r.ok) {
    const e = /** @type {Error & {status?: number}} */ (
      new Error('שרת רושם: ' + r.status + ' ' + (await r.text().catch(() => '')))
    )
    e.status = r.status
    throw e
  }
  return r.json()
}
export const diskApi = api

// ---------- תחליף ל־localStorage ----------
const mem = new Map()
const queue = new Map()
const acknowledgements = []
function whenFlushed(callback) {
  if (!disk.on || (!flushing && !queue.size && !exiting)) callback()
  else if (!exiting) acknowledgements.push(callback)
}
function notifyWriteError(error) {
  const changed = Boolean(disk.writeError) !== Boolean(error)
  disk.writeError = error
  if (changed) window.dispatchEvent(new Event(error ? 'ky-storage-error' : 'ky-storage-recovered'))
}
let flushing = null
let exiting = false
function flush() {
  if (exiting) return flushOnExit()
  if (flushing || !queue.size) return flushing
  const items = {},
    dels = []
  for (const [k, v] of queue) {
    if (v === null) dels.push('ls/' + k)
    else items['ls/' + k] = v
  }
  queue.clear()
  flushing = (async () => {
    try {
      if (Object.keys(items).length) await api('/api/kv/put', { items })
      if (dels.length) await api('/api/kv/del', { keys: dels })
    } catch (e) {
      notifyWriteError(e)
      // נכשל: מחזירים לתור (אלא אם נכתב בינתיים ערך חדש)
      for (const [k, v] of Object.entries(items)) {
        const kk = k.slice(3)
        if (!queue.has(kk)) queue.set(kk, v)
      }
      for (const k of dels) {
        const kk = k.slice(3)
        if (!queue.has(kk)) queue.set(kk, null)
      }
    } finally {
      flushing = null
      if (queue.size) setTimeout(flush, disk.writeError ? 2000 : 0)
      else if (!exiting) {
        notifyWriteError(null)
        for (const callback of acknowledgements.splice(0)) {
          try {
            callback()
          } catch (error) {
            console.error('storage acknowledgement', error)
          }
        }
      }
    }
  })()
  return flushing
}
function flushOnExit() {
  if (!disk.on || !queue.size) return
  const items = {},
    dels = []
  for (const [k, v] of queue) {
    if (v === null) dels.push('ls/' + k)
    else items['ls/' + k] = v
  }
  queue.clear()
  const send = (p, b) => {
    try {
      fetch(p, {
        method: 'POST',
        keepalive: true,
        headers: { 'X-Ktavya-Token': disk.token, 'Content-Type': 'application/json' },
        body: JSON.stringify(b)
      }).catch(() => {})
    } catch (e) {}
  }
  if (Object.keys(items).length) send('/api/kv/put', { items })
  if (dels.length) send('/api/kv/del', { keys: dels })
}
export const ls = {
  getItem(k) {
    if (!disk.on) return localStorage.getItem(k)
    return mem.has(k) ? mem.get(k) : null
  },
  setItem(k, v) {
    if (!disk.on) return localStorage.setItem(k, v)
    v = String(v)
    mem.set(k, v)
    queue.set(k, v)
    queueMicrotask(flush)
  },
  removeItem(k) {
    if (!disk.on) return localStorage.removeItem(k)
    mem.delete(k)
    queue.set(k, null)
    queueMicrotask(flush)
  },
  whenFlushed,
  flush
}

// ---------- טיוטות וגרסאות בדיסק ----------
const J = s => {
  try {
    return JSON.parse(s)
  } catch {
    return null
  }
}
export const driveStore = {
  /** gentle – בלי לעצור את הכתיבה. בסגירת החלון השליחה היא מהדף עצמו, כי ה־Worker נסגר יחד איתו
   * @param {any} rec @param {boolean} [gentle] */
  async putDraft(rec, gentle = false) {
    if (gentle) await offThread('put', disk.token || '', 'd/' + rec.docId, rec)
    else await api('/api/kv/put', { key: 'd/' + rec.docId, value: JSON.stringify(rec) })
  },
  async getDraft(id) {
    const r = await api('/api/kv/get', { keys: ['d/' + id] })
    const raw = r['d/' + id]
    if (raw === undefined) return undefined
    const rec = J(raw)
    if (!rec || rec.docId !== id || typeof rec.json !== 'string') throw new Error('לא ניתן לקרוא את הטיוטה השמורה.')
    return rec
  },
  /** אילו טיוטות שמורות, בלי לקרוא אותן @returns {Promise<string[]>} */
  async draftIds() {
    return ((await api('/api/kv/keys', { prefix: 'd/' })) || []).map(k => k.slice(2))
  },
  /**
   * אחת אחת: תשובה אחת עם כולן נכשלת כשיש טיוטות רבות עם תמונות, כי היא ארוכה ממחרוזת שהדפדפן מסוגל להחזיק
   * @param {{ summary?: boolean, progress?: (done: number, all: number) => void }} [options] summary – בלי התוכן, לרשימות
   */
  async allDrafts({ summary, progress } = {}) {
    const drafts = [],
      ids = await this.draftIds()
    for (const [i, id] of ids.entries()) {
      progress?.(i, ids.length)
      const key = 'd/' + id,
        raw = (await api('/api/kv/get', { keys: [key] }))[key]
      if (raw === undefined) continue // נמחקה בינתיים
      const rec = J(raw)
      if (rec && rec.docId === id && typeof rec.json === 'string')
        drafts.push(summary ? { ...rec, json: undefined } : rec)
      else window.dispatchEvent(new Event('ky-draft-unreadable'))
    }
    return drafts
  },
  async deleteDraft(id) {
    await api('/api/kv/del', { keys: ['d/' + id] })
  },
  async addVersion(docId, label, json, kind = 'manual') {
    const vid = Date.now() * 1000 + Math.floor(Math.random() * 1000)
    // האינדקס שומר את הסוג והזמן, כך שהניקוי לא טוען את התוכן של כל הגרסאות
    await offThread('putVersion', disk.token || '', { vid, docId, label, kind, time: new Date().toISOString(), json })
    if (kind === 'auto') await this.pruneAuto(docId)
    return vid
  },
  async versionIndex(docId) {
    const prefix = 'vi/' + docId + '/'
    const index = (await api('/api/kv/load', { prefix })) || {}
    const list = []
    for (const [key, raw] of Object.entries(index)) {
      const vid = Number(key.slice(prefix.length))
      if (!Number.isSafeInteger(vid) || key !== prefix + vid) continue
      let meta = J(raw)
      if (meta?.docId !== docId || meta.vid !== vid || !Number.isSafeInteger(meta.bytes)) {
        // שדרוג הדרגתי של אינדקס ישן. אין צורך להחזיק יחד את כל תוכני החיבור.
        const rec = await this.getVersion(vid)
        if (!rec || rec.docId !== docId || rec.vid !== vid || typeof rec.json !== 'string') continue
        meta = versionSummary(rec)
        await api('/api/kv/put', { key, value: JSON.stringify(meta) })
      }
      list.push(meta)
    }
    return list.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : a.vid - b.vid))
  },
  async pruneAuto(docId) {
    const auto = (await this.versionIndex(docId)).filter(e => e.kind === 'auto')
    for (const e of surplusVersions(auto))
      await api('/api/kv/del', { keys: ['v/' + e.vid, 'vi/' + docId + '/' + e.vid] })
  },
  async versions(docId) {
    const keys = await api('/api/kv/keys', { prefix: 'vi/' + docId + '/' })
    if (!keys?.length) return [] // שרת ישן מחזיר null כשאין גרסאות
    const list = []
    for (const k of keys) {
      const rec = await this.getVersion(k.split('/').pop())
      if (rec) list.push(rec)
    }
    return list.sort((x, y) => (x.time < y.time ? -1 : 1))
  },
  async restoreBooks(entries) {
    let complete = 0,
      saved = 0,
      history = 0
    try {
      for (const { draft, versions } of entries) {
        await this.putDraft(draft)
        saved++
        for (const v of versions) {
          await this.addVersion(draft.docId, v.label, v.json, 'restored').then(async vid => {
            if (v.time) {
              const r = await this.getVersion(vid)
              r.time = v.time
              await api('/api/kv/put', {
                items: {
                  ['v/' + vid]: JSON.stringify(r),
                  ['vi/' + draft.docId + '/' + vid]: JSON.stringify(versionSummary(r))
                }
              })
            }
          })
          history++
        }
        complete++
      }
    } catch (err) {
      throw new Error(
        'חיבורים שהושלמו: ' +
          complete +
          ' מתוך ' +
          entries.length +
          '. טיוטות שנשמרו: ' +
          saved +
          '. גרסאות שנשמרו: ' +
          history +
          '. בדקו את רשימת הטיוטות לפני ניסיון חוזר.',
        { cause: err }
      )
    }
  },
  async getVersion(vid) {
    const r = await api('/api/kv/get', { keys: ['v/' + vid] })
    return r['v/' + vid] ? J(r['v/' + vid]) : undefined
  },
  async deleteVersion(vid) {
    const v = await this.getVersion(vid)
    await api('/api/kv/del', { keys: ['v/' + vid, ...(v ? ['vi/' + v.docId + '/' + vid] : [])] })
  }
}

// ---------- קובץ במחשב (נתיב שאושר בשרת) ----------
export const b64ToBytes = b64 => {
  const bin = atob(b64),
    u = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i)
  return u
}
export async function blobToB64(data) {
  const blob = data instanceof Blob ? data : new Blob([data])
  const buf = new Uint8Array(await blob.arrayBuffer())
  let s = ''
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000))
  return btoa(s)
}
export class DiskHandle {
  constructor(path, name) {
    this.kind = 'file'
    this.path = path
    this.name = name || path.split(/[\\/]/).pop()
    this.disk = true
  }
  async getFile() {
    const { bytes, mtime } = await offThread('read', disk.token || '', this.path)
    return new File([bytes], this.name, { lastModified: mtime })
  }
  async createWritable(expected = null) {
    const parts = [],
      self = this
    return {
      async write(d) {
        parts.push(
          d instanceof Blob
            ? d
            : typeof d === 'string'
              ? new Blob([d])
              : d?.data !== undefined
                ? new Blob([d.data])
                : new Blob([d])
        )
      },
      async close() {
        await offThread('write', disk.token || '', self.path, expected, new Blob(parts))
      },
      async abort() {
        parts.length = 0
      }
    }
  }
  /** כתיבה בחלקים, לקובץ שארוך מבקשה אחת ומהזיכרון (bigwrite.go). היעד מתחלף רק ב־close @param {number} [step] */
  async createStream(step = 8 * 1024 * 1024) {
    const { id } = await api('/api/file/big', { do: 'begin', path: this.path })
    let rest = new Blob(),
      at = 0
    const send = async part => {
      await api('/api/file/big', { do: 'part', id, at, b64: await blobToB64(part) })
      at += part.size
    }
    return {
      /** @param {Blob} part */
      async write(part) {
        rest = new Blob([rest, part])
        while (rest.size >= step) {
          await send(rest.slice(0, step))
          rest = rest.slice(step)
        }
      },
      async close() {
        if (rest.size) await send(rest)
        await api('/api/file/big', { do: 'end', id, at })
      },
      async abort() {
        await api('/api/file/big', { do: 'cancel', id })
      }
    }
  }
  async queryPermission() {
    return 'granted'
  }
  async requestPermission() {
    return 'granted'
  }
  isSameEntry(o) {
    return Promise.resolve(!!o && o.path === this.path)
  }
}

// קובץ שהמפעיל העביר (לחיצה כפולה / "פתח באמצעות" / חלון פתוח)
export async function takePending(id) {
  const it = await api('/api/pending', { id })
  const h = new DiskHandle(it.path, it.name)
  return { file: await h.getFile(), handle: h, word: !!it.word }
}

// ---------- חיבור קבוע לשרת: השרת יודע שהחלון פתוח, ושולח קבצים מהפעלות נוספות ----------
// onAck(key) – מציג ‎·<key> בכותרת לפני האישור, כדי שהמפעיל ימצא את החלון הזה ויביא אותו לחזית
export function listen(onOpen, onAck) {
  let stop = false,
    retry = 1000
  const run = async () => {
    while (!stop) {
      try {
        const r = await fetch('/api/events', { headers: { 'X-Ktavya-Token': disk.token } })
        if (r.status === 401 || r.status === 403) {
          disk.error = new Error('הסיסמה של החלון אינה תקפה')
          disk.stale = true
          window.dispatchEvent(new CustomEvent('ky-disk-stale'))
          return
        }
        retry = 1000
        const rd = r.body.getReader(),
          dec = new TextDecoder()
        let buf = ''
        for (;;) {
          const { value, done } = await rd.read()
          if (done) break
          buf += dec.decode(value, { stream: true })
          let i
          while ((i = buf.indexOf('\n\n')) >= 0) {
            const chunk = buf.slice(0, i)
            buf = buf.slice(i + 2)
            const line = chunk.split('\n').find(l => l.startsWith('data: '))
            if (!line) continue
            const msg = J(line.slice(6))
            if (msg && msg.type === 'open') {
              if (msg.ack && onAck) onAck(msg.ack)
              api('/api/ack', { id: msg.ack }).catch(() => {})
              window.focus()
              if (msg.id) onOpen(msg.id, !!msg.word)
            }
          }
        }
      } catch (e) {
        /* נסיון חוזר */
      }
      await new Promise(r => setTimeout(r, retry))
      retry = Math.min(retry * 2, 8000)
    }
  }
  run()
  return () => {
    stop = true
  }
}

// ---------- פתיחה ----------
export async function initDisk() {
  if (location.protocol !== 'http:' || !/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) return false
  const h = new URLSearchParams(location.hash.slice(1))
  let t = h.get('t')
  try {
    if (t) sessionStorage.setItem(TOKEN_KEY, t)
    else t = sessionStorage.getItem(TOKEN_KEY)
  } catch {}
  if (location.hash) history.replaceState(null, '', location.pathname + location.search)
  if (!t) {
    disk.error = new Error('אין סיסמה')
    return false
  }
  disk.token = t
  try {
    await api('/api/ping')
    const all = await api('/api/kv/load', { prefix: 'ls/' })
    for (const [k, v] of Object.entries(all)) mem.set(k.slice(3), v)
    disk.on = true
    const m = new URLSearchParams(location.search).get('migr')
    if (m) disk.migrated = m
    // בסגירת החלון בקשה רגילה נחתכת; keepalive מבטיח שהשינויים האחרונים (כמו סימון "נסגרה כראוי") יגיעו לשרת
    window.addEventListener('pagehide', () => {
      exiting = true
      flushOnExit()
    })
    window.addEventListener('pageshow', e => {
      if (e.persisted) exiting = false
    })
    return true
  } catch (e) {
    disk.error = e
    disk.stale = e.status === 401 || e.status === 403
    return false
  }
}
