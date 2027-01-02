// כתיבה ב"עמודי Word" שמזיזה את מה שאחריה, מול המפעיל עצמו: שורות שנוספות בפסקה, בתא ובהערת שוליים, Enter וחיבור פסקאות
// מגיעים למנוע בלי שהקובץ נכתב מחדש, והמסמך והציור של כל העמודים אחריהם זהים למה שיוצא מכתיבה מחדש.
// usage: node v455fasttype.js <KtavYad.html>   (דרוש go)
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
const w = ms => new Promise(r => setTimeout(r, ms))
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ky455f-')),
  home = path.join(root, 'home'),
  build = path.join(root, 'build'),
  bin = path.join(build, process.platform === 'win32' ? 'ktsrv.exe' : 'ktsrv')
for (const d of [home, build]) fs.mkdirSync(d, { recursive: true })
const go = path.join(__dirname, '../../source/windows-exe-go')
for (const n of fs.readdirSync(go))
  if (/\.(go|mod|sum|png|ico)$|^word-pages/.test(n)) fs.copyFileSync(path.join(go, n), path.join(build, n))
fs.copyFileSync(process.argv[2], path.join(build, 'KtavYad.html'))
try {
  execFileSync('go', ['build', '-o', bin, '.'], {
    cwd: build,
    stdio: 'pipe',
    env: { ...process.env, CGO_ENABLED: '0' }
  })
} catch (e) {
  console.log(JSON.stringify({ skip: 'go build failed: ' + String(e.message).split('\n')[0] }))
  process.exit(0)
}
const env = {
  ...process.env,
  KTAVYA_HOME_BASE: home,
  KTAVYA_PORT: String(47960 + Math.floor(Math.random() * 15)),
  KTAVYA_GRACE_MS: '1500',
  KTAVYA_FIRST_MS: '60000'
}
const start = args =>
  new Promise((res, rej) => {
    const p = spawn(bin, ['--serve-only', ...args], { env })
    let out = ''
    p.stdout.on('data', d => {
      const m = (out += d).match(/KTAVYA_URL=(\S+)/)
      if (m) res({ p, url: m[1] })
    })
    p.on('exit', c => rej(Error('exit ' + c + ' ' + out)))
  })
;(async () => {
  const out = {}
  const file = path.join(root, 'מסמך.docx')
  fs.copyFileSync(path.join(__dirname, '../shared/notes-foreign.docx'), file)
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-component-update'],
    headless: true,
    defaultViewport: { width: 1300, height: 800 },
    userDataDir: path.join(root, 'chrome')
  })
  const p = (await browser.pages())[0],
    errs = []
  p.on('dialog', d => d.accept().catch(() => {}))
  p.on('pageerror', e => errs.push(String(e).slice(0, 150)))
  const until = async test => {
    for (let i = 0; i < 200; i++) {
      if (await p.evaluate(test)) return true
      await w(100)
    }
    return false
  }
  const s = await start([file])
  await p.goto(s.url, { waitUntil: 'domcontentloaded' })
  await p.waitForSelector('.ProseMirror')
  await until(async () => !!(await import('ky/src/ctx.js')).app.meta?.word)
  // ההעדפות נטענות מהמפעיל אחרי פתיחת הקובץ
  await w(1500)
  await p.click('[data-write=word]')
  out.drawn = await until(() => !!document.querySelector('.wp-sheet canvas'))
  Object.assign(
    out,
    await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js'),
        { TextSelection } = await import('prosemirror-state'),
        { view } = app,
        pages = app.wordPages.view,
        { engine } = pages,
        /** @type {string[]} */
        asked = [],
        run = engine.run
      engine.run = calls => {
        asked.push(...calls.map(c => c[0]))
        return run.call(engine, calls)
      }
      const type = async text => {
        for (const c of text) {
          view.dispatch(view.state.tr.insertText(c))
          await pages.settled()
        }
      }
      const go = at => view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, at)))
      const state = async () => JSON.stringify((await run.call(engine, [['paragraphs']]))[0])
      const drawn = async () => {
        const all = []
        for (let i = 0; i < pages.pages.length; i++) {
          const [{ width, height, pixels }] = await run.call(engine, [['draw', i, 1]])
          const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', pixels))
          all.push([width, height, ...sum].join())
        }
        return all
      }
      const find = test => {
        let at = 0
        view.state.doc.descendants((n, pos) => {
          if (!at && test(n)) at = pos + 1 + n.content.size
          return !at
        })
        return at
      }
      await pages.settled()
      // ספר של כמה עמודים: פסקאות, ביניהן הפסקאות שעם ההערות, וטבלה בסופן
      const { schema, tr } = view.state,
        n = schema.nodes,
        para = text => n.paragraph.create(null, schema.text(text)),
        many = Array.from({ length: 200 }, (_, i) => para(`פסקה ${i} ` + 'ועוד מילים בשורה '.repeat(3 + (i % 5)))),
        cells = [0, 1].map(i => n.table_cell.create(null, para('תא ' + i)))
      tr.insert(tr.doc.content.size, [n.table.create(null, n.table_row.create(null, cells)), ...many])
      view.dispatch(tr.insert(0, many.slice(0, 5)))
      await pages.settled()
      const found = { pages: pages.pages.length > 2 }
      const check = async name => {
        const calls = asked.splice(0).filter(c => /^(open|edit|editNote|split|join)$/.test(c)),
          quick = await state(),
          look = await drawn()
        pages.redo()
        await pages.settled()
        const whole = await drawn()
        found[name] = {
          calls: [...new Set(calls)].map(c => c + ' ' + calls.filter(x => x === c).length),
          same: quick === (await state()),
          drawn: look.length === whole.length && look.every((x, i) => x === whole[i])
        }
        asked.length = 0
      }
      asked.length = 0
      const line = ['עוד שורה שלמה ', 'של מילים שלא היו כאן קודם ', 'ועוד כמה מילים אחריהן']
      const write = async () => {
        for (const text of line) {
          view.dispatch(view.state.tr.insertText(text))
          await pages.settled()
        }
      }
      go(find(x => x.textContent.startsWith('פסקה 2 ')))
      await write()
      await check('line')
      const press = async (key, keyCode) => {
        view.someProp('handleKeyDown', f =>
          f(view, new KeyboardEvent('keydown', { key, code: key, keyCode, bubbles: true, cancelable: true }))
        )
        await pages.settled()
      }
      go(find(x => x.textContent.startsWith('פסקה 9 ')) - 30)
      await press('Enter', 13)
      view.dispatch(view.state.tr.insertText('א'))
      await pages.settled()
      await check('enter')
      view.dispatch(view.state.tr.delete(view.state.selection.from - 1, view.state.selection.from))
      await press('Backspace', 8)
      await write()
      await check('joined')
      go(find(x => x.isTextblock && x.textContent === 'תא 1'))
      await write()
      await check('cell')
      const note = find(x => x.type.name === 'note')
      let at = note
      for (const text of [' ', ...line]) {
        view.dispatch(view.state.tr.insertText(text, at))
        at += text.length
        await pages.settled()
      }
      await check('note')
      view.dispatch(view.state.tr.delete(note, at))
      await pages.settled()
      await check('noteDeleted')
      // שני הצדדים של גבול בין סוגי אותיות מקבלים ריצות נפרדות בקובץ, ולכן זה נכתב מחדש
      view.dispatch(view.state.tr.insertText(' שלום abc', note))
      await pages.settled()
      await check('noteMixed')
      return found
    })
  )
  out.errors = errs
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
  s.p.kill()
  await w(300)
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 })
  process.exit(0)
})().catch(e => {
  console.log(JSON.stringify({ error: String(e.stack || e).slice(0, 400) }))
  process.exit(1)
})
