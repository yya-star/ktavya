// כתיבה רצופה ב"עמודי Word", מול המפעיל עצמו: מילים ברווחים, Enter, כתיבה בפסקה חדשה וחיבור פסקאות מגיעים למנוע בלי שהקובץ
// נכתב מחדש, והמסמך שבמנוע אחריהם זהה למה שהיה נכתב מחדש.
// usage: node v435quickpages.js <KtavYad.html>   (דרוש go)
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
const w = ms => new Promise(r => setTimeout(r, ms))
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ky435q-')),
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
  KTAVYA_PORT: String(47940 + Math.floor(Math.random() * 15)),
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
      const press = async (key, keyCode) => {
        view.someProp('handleKeyDown', f =>
          f(view, new KeyboardEvent('keydown', { key, code: key, keyCode, bubbles: true, cancelable: true }))
        )
        await pages.settled()
      }
      const go = at => view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, at)))
      const state = async () => JSON.stringify((await run.call(engine, [['paragraphs']]))[0])
      await pages.settled()
      let first = null
      view.state.doc.descendants((n, pos) => {
        if (!first && n.isTextblock && /[א-ת]{3}/.test(n.textContent)) first = { pos, n }
        return !n.isTextblock
      })
      const end = first.pos + 1 + first.n.content.size,
        found = {}
      const check = async name => {
        const calls = asked.splice(0).filter(c => /^(open|edit|split|join)$/.test(c)),
          quick = await state(),
          places = JSON.stringify(pages.places.pages.map(x => [x.path, x.text, x.objects]))
        pages.redo()
        await pages.settled()
        found[name] = {
          calls: [...new Set(calls)].map(c => c + ' ' + calls.filter(x => x === c).length),
          places: places === quick,
          same: quick === (await state())
        }
        asked.length = 0
      }
      go(end)
      await type(' שתי מילים')
      await check('words')
      await press('Enter', 13)
      await type('פסקה חדשה, 5')
      await check('newParagraph')
      go(view.state.selection.from - 6)
      await press('Enter', 13)
      await check('middle')
      await press('Backspace', 8)
      await check('joined')
      await type('abc')
      await check('otherLetters')
      return found
    })
  )
  // פסקה ריקה שאחרי טבלה פנימית (בעורך השורות שלה הן פסקה אחת) לא נחשבת לפסקה שבתוך הטבלה, ו־Enter בה לא מפצל שם
  out.innerTable = await p.evaluate(async () => {
    const { Places } = await import('ky/src/ui/wordpages/places.js'),
      { schema } = (await import('ky/src/ctx.js')).app.view.state,
      n = schema.nodes,
      row = text =>
        n.word_object.create({ key: text, label: text, grid: { rtl: true, cols: [90], rows: [[[1, 1, 0]]] } }),
      cell = n.table_cell.create(null, [n.paragraph.create(null, [row('א'), row('ב')]), n.paragraph.create()]),
      doc = n.doc.create(null, [n.table.create(null, n.table_row.create(null, cell)), n.paragraph.create()]),
      places = new Places(doc, [
        [[0, 0, 0, 0, 0, 0, 0], 'א', []],
        [[0, 0, 0, 0, 1, 0, 0], 'ב', []],
        [[0, 0, 0, 1], '', []],
        [[1], '', []]
      ])
    return places.paras.map(x => places.toPages(x.start).path.join())
  })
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
