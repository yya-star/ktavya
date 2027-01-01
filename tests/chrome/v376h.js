// מסך הפתיחה מול השרת המקומי של המפעיל (שרת מדומה, בלי הבינארי): לחיצה כפולה על קובץ פותחת אותו ישר ומודיעה על
// טיוטה שלא נשמרה; פתיחה מ"אחרונים", וקובץ שמגיע מהפעלה נוספת, סוגרים את המסך ולא משאירים לשונית ריקה
const puppeteer = require('puppeteer-core')
const opened = require('./opened.js')
const http = require('http'),
  fs = require('fs')
const kv = {},
  files = {},
  w = ms => new Promise(r => setTimeout(r, ms))
let events = null
const api = {
  '/api/kv/load': a => Object.fromEntries(Object.entries(kv).filter(([k]) => k.startsWith(a.prefix))),
  '/api/kv/get': a => Object.fromEntries(a.keys.filter(k => k in kv).map(k => [k, kv[k]])),
  '/api/kv/put': a => (Object.assign(kv, a.items || { [a.key]: a.value }), {}),
  '/api/kv/del': a => (a.keys.forEach(k => delete kv[k]), {}),
  '/api/pending': a => ({ path: 'C:\\s\\' + a.id + '.ktav', name: a.id + '.ktav' }),
  '/api/file/read': a => ({ b64: Buffer.from(files[a.path]).toString('base64'), mtime: 1e12 })
}
const srv = http.createServer((q, s) => {
  if (q.url === '/api/events') {
    s.writeHead(200, { 'Content-Type': 'text/event-stream' })
    s.write(': \n\n')
    events = s
    return
  }
  if (!q.url.startsWith('/api/')) {
    if (!/^\/(\?|$)/.test(q.url)) {
      s.statusCode = 404
      return s.end()
    }
    s.setHeader('Content-Type', 'text/html')
    return s.end(fs.readFileSync(process.argv[2]))
  }
  let b = ''
  q.on('data', d => (b += d))
  q.on('end', () => {
    s.setHeader('Content-Type', 'application/json')
    s.end(JSON.stringify(api[q.url]?.(b ? JSON.parse(b) : {}) ?? {}))
  })
})
srv.listen(0, '127.0.0.1', async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'], headless: true })
  const out = {},
    errors = []
  const open = async query => {
    const p = await b.newPage()
    p.on('dialog', d => d.accept())
    p.on('pageerror', e => errors.push(String(e)))
    await p.goto(`http://127.0.0.1:${srv.address().port}/${query}#t=x`, { waitUntil: 'domcontentloaded' })
    await opened(p, 3500)
    return p
  }
  const close = async p => {
    await w(1500)
    await p.goto('about:blank')
    await w(300)
    await p.close()
  }
  const state = p =>
    p.evaluate(() => ({
      screen: !!document.querySelector('.start-screen'),
      tabs: window.__ky.tabs.map(t => t.meta.title + (t.placeholder ? ' (ריק)' : '')),
      toast: [...document.querySelectorAll('.toast')].some(t => /לא נשמר לקובץ/.test(t.textContent)),
      recent: [...document.querySelectorAll('.ss-recent .rc-name')].map(x => x.textContent),
      rows: [...document.querySelectorAll('.ss-session .rc-name')].map(x => x.textContent)
    }))
  try {
    let p = await open('')
    out.first = await state(p)
    await p.keyboard.press('Escape')
    // קבצים לפתיחה, וטיוטה אחת שלא נשמרה לקובץ
    for (const [id, title] of [
      ['a1', 'קובץ ראשון'],
      ['b2', 'קובץ שני']
    ])
      files['C:\\s\\' + id + '.ktav'] = await p.evaluate(async title => {
        const F = await import('ky/src/io/fileops.js')
        const { newDocMeta } = await import('ky/src/doc/model.js')
        const { serializeTab } = await import('ky/src/io/storage.js')
        const t = F.makeTab(F.emptyDoc(title), newDocMeta(title))
        return JSON.stringify(serializeTab(t, t.state))
      }, title)
    await p.keyboard.type('שלום')
    await close(p)
    p = await open('?open=a1')
    await opened.until(p, () => [...document.querySelectorAll('.toast')].some(t => /לא נשמר לקובץ/.test(t.textContent)))
    out.doubleClick = await state(p)
    await close(p)
    p = await open('')
    out.screen = await state(p)
    await p.evaluate(() => [...document.querySelectorAll('.ss-session .rc-row')].at(-1).click())
    await w(800)
    out.fromSession = await state(p)
    await close(p)
    // קובץ שנסגר מופיע ב"אחרונים"
    const prefs = JSON.parse(kv['ls/ktav-studio-prefs'])
    kv['ls/ktav-studio-prefs'] = JSON.stringify({ ...prefs, openTabs: [] })
    p = await open('')
    out.closed = await state(p)
    await p.evaluate(() => document.querySelector('.ss-recent .rc-row').click())
    await w(800)
    out.fromRecent = await state(p)
    await close(p)
    p = await open('')
    events.write('data: ' + JSON.stringify({ type: 'open', id: 'b2', ack: 'k1' }) + '\n\n')
    await w(1200)
    out.fromEvent = await state(p)
    await close(p)
  } catch (e) {
    out.error = String(e)
  } finally {
    if (errors.length) out.errors = errors
    console.log(JSON.stringify(out, null, 1))
    await b.close()
    process.exit(0)
  }
})
