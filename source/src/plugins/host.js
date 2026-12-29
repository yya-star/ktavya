// המארח: כל תוסף בדף מבודד משלו (iframe עם sandbox בלי allow-same-origin – אין לו גישה לרושם ולא לאחסון שלו).
// הדף נבנה מקבצי התוסף: סקריפטים, CSS ותמונות נכנסים לתוכו, וראשון – הספרייה (plugins/sdk.js).
// הודעות מהדף נבדקות בשער (plugins/api.js); אירועים (בחירה, שינוי טקסט, סימון) נשלחים רק למי שנרשם ויש לו הרשאה.
import { Plugin } from 'prosemirror-state'
import { el } from '../util.js'
import { SDK } from './sdk.js'
import { runMethod } from './api.js'
import { pluginById, onPluginsChanged, installedPlugins } from './store.js'
import { docState } from '../ctx/doc.js'
import { clearPluginMarks, setMarkClickHandler } from './marks.js'
import { changedParas } from './paras.js'

const frames = new Map() // מזהה → { iframe, sig, subs, loaded, queue }
// האירועים שתוסף נרשם אליהם, וההרשאה שכל אחד דורש (command – ללא הרשאה)
const EVENTS = { selection: 'read', change: 'read', command: null, mark: 'mark' }

const dir = path => path.slice(0, path.lastIndexOf('/') + 1)
function resolve(base, ref) {
  if (/^[a-z]+:|^\/\//i.test(ref)) return null
  const parts = (dir(base) + ref.replace(/^\.\//, '')).split('/')
  const out = []
  for (const s of parts) s === '..' ? out.pop() : s && s !== '.' && out.push(s)
  return out.join('/')
}

/** הדף של התוסף כטקסט אחד (srcdoc) */
export function pluginPage(p) {
  const f = p.files,
    main = p.manifest.main
  const file = ref => {
    const path = resolve(main, ref)
    return path != null && Object.hasOwn(f, path) ? f[path] : null
  }
  const safeScript = s => s.replace(/<\/script/gi, '<\\/script')
  let html = f[main]
  html = html.replace(/<script\b([^>]*?)\ssrc=["']([^"']+)["']([^>]*)>\s*<\/script>/gi, (m, a, src, b) => {
    const code = file(src)
    return code == null ? '' : `<script${a}${b}>${safeScript(code)}</script>`
  })
  html = html.replace(/<link\b[^>]*>/gi, m => {
    if (!/rel=["']?stylesheet/i.test(m)) return m
    const href = /href=["']([^"']+)["']/i.exec(m)
    const css = href && file(href[1])
    return css == null ? '' : `<style>${css}</style>`
  })
  html = html.replace(/\b(src|href)=(["'])([^"']+\.(?:png|jpe?g|gif|webp|svg))\2/gi, (m, attr, q, ref) => {
    const data = file(ref)
    if (data == null) return m
    const url = data.startsWith('data:') ? data : 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(data)
    return `${attr}=${q}${url}${q}`
  })
  const head = `<meta charset="utf-8"><script>${SDK}</script>`
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, m => m + head) : head + html
}

const signature = p => p.manifest.version + ':' + (p.revision || 0)

// כל דפי התוספים יושבים במכל אחד שנשאר במקומו (הזזת iframe בדף טוענת אותו מחדש ומאבדת את מצבו).
// החלונית בצד מציגה את המכל; תוסף שמופעל מפקודה בלי שהחלונית פתוחה רץ בו מוסתר.
export const pluginRoot = el('div', { class: 'plugin-root' })

/** הדף של התוסף (נוצר בפעם הראשונה); null אם התוסף לא פעיל */
export function ensureFrame(id) {
  const p = pluginById(id)
  if (!p) return null
  let x = frames.get(id)
  if (!x) {
    if (!pluginRoot.isConnected) document.body.append(Object.assign(pluginRoot, { hidden: true }))
    const iframe = el('iframe', {
      class: 'plugin-frame',
      title: p.manifest.name,
      sandbox: 'allow-scripts allow-forms',
      referrerpolicy: 'no-referrer',
      hidden: true
    })
    x = { iframe, sig: signature(p), subs: new Set(), loaded: false, queue: [] }
    iframe.onload = () => {
      x.loaded = true
      for (const msg of x.queue.splice(0)) post(x, msg)
    }
    iframe.srcdoc = pluginPage(p)
    frames.set(id, x)
    pluginRoot.append(iframe)
  }
  return x
}

let backgroundOn = false
/** תוספים שרצים ברקע (background בקובץ התיאור) – אחרי שהממשק והחיבור מוכנים, ובכל שינוי ברשימה */
export function startBackgroundPlugins() {
  backgroundOn = true
  for (const p of installedPlugins()) if (p.enabled && p.manifest.background) ensureFrame(p.manifest.id)
}
onPluginsChanged(() => backgroundOn && startBackgroundPlugins())

/** הצגת החלונית של תוסף (והסתרת האחרות) */
export function showPluginPane(id) {
  for (const [k, x] of frames) x.iframe.hidden = k !== id
  const x = ensureFrame(id)
  if (x) x.iframe.hidden = false
  return x?.iframe || null
}

export function hidePluginPanes() {
  for (const x of frames.values()) x.iframe.hidden = true
}

/** אירוע לתוסף אחד; לפני שהדף נטען – בתור. command ו־mark נשלחים גם בלי הרשמה (הספרייה שומרת אותם עד שיש מטפל) */
export function sendToPlugin(id, event, data) {
  const x = ensureFrame(id)
  if (!x) return false
  const msg = { event, data }
  x.loaded ? post(x, msg) : x.queue.push(msg)
  return true
}

// תוסף שכובה, הוסר או עודכן – הדף שלו נסגר או נטען מחדש
onPluginsChanged(() => {
  for (const [id, x] of frames) {
    const p = pluginById(id)
    if (!p) {
      x.iframe.remove()
      frames.delete(id)
      const v = docState.view
      if (v && !v.isDestroyed) clearPluginMarks(v, id)
    } else if (signature(p) !== x.sig) {
      // A fresh window also isolates pending replies and queued messages of the old installation.
      const hidden = x.iframe.hidden
      x.queue.length = 0
      x.iframe.remove()
      frames.delete(id)
      const v = docState.view
      if (v && !v.isDestroyed) clearPluginMarks(v, id)
      const next = ensureFrame(id)
      if (next) next.iframe.hidden = hidden
    }
  }
})
setMarkClickHandler((id, mark) => sendToPlugin(id, 'mark', { id: mark }))

const post = (x, msg) => x.iframe.contentWindow?.postMessage({ ky: 1, ...msg }, '*')

window.addEventListener('message', async e => {
  const m = e.data
  if (!m || m.ky !== 1 || typeof m.method !== 'string') return
  const hit = [...frames].find(([, x]) => x.iframe.contentWindow === e.source)
  if (!hit) return
  const [id, x] = hit
  const p = pluginById(id)
  if (!p) return
  try {
    let result
    if (m.method === 'events.subscribe') {
      if (!Object.hasOwn(EVENTS, m.params?.event)) throw Error('אירוע לא מוכר: ' + m.params?.event)
      const need = EVENTS[m.params.event]
      if (need && !p.granted.includes(need)) throw Error('לתוסף אין הרשאה "' + need + '"')
      x.subs.add(m.params.event)
      result = true
    } else result = await runMethod(p, m.method, m.params)
    post(x, { id: m.id, result })
  } catch (err) {
    post(x, { id: m.id, error: String(err?.message || err) })
  }
})

// אירועים מהעורך – מקובצים, כדי שהקלדה מהירה לא תציף את התוספים
let timer = 0,
  pending = { selection: false, change: false },
  touched = new Set(),
  lastView = null
function flush() {
  timer = 0
  const v = lastView
  if (!v || v.isDestroyed) return
  const { doc, selection: s } = v.state
  const data = {
    selection: { text: doc.textBetween(s.from, s.to, '\n', ' '), empty: s.empty },
    change: touched ? { paragraphs: [...touched] } : { all: true }
  }
  for (const x of frames.values())
    for (const ev of ['selection', 'change']) if (pending[ev] && x.subs.has(ev)) post(x, { event: ev, data: data[ev] })
  pending = { selection: false, change: false }
  touched = new Set()
}

export const pluginEventsPlugin = new Plugin({
  view: () => ({
    update(view, prev) {
      if (!frames.size || view !== docState.view) return
      const listeners = [...frames.values()]
      const changes = listeners.some(x => x.subs.has('change'))
      if (!changes && !listeners.some(x => x.subs.has('selection'))) return
      const changed = !prev.doc.eq(view.state.doc)
      if (changes && changed && touched) {
        const keys = changedParas(prev.doc, view.state.doc)
        if (keys) for (const k of keys) touched.add(k)
        touched = keys && touched.size <= 300 ? touched : null
      }
      if (!changed && prev.selection.eq(view.state.selection)) return
      pending.change ||= changes && changed
      pending.selection = true
      lastView = view
      clearTimeout(timer)
      timer = setTimeout(flush, 150)
    }
  })
})
