// מקטעים במסמך Word ב"עמודי Word", מול המפעיל עצמו: מעבר מקטע, טורים ומספור של המקטע מגיעים לעמודים, וביטול מחזיר אותם.
// usage: node v441sectionpages.js <KtavYad.html>   (דרוש go)
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
const w = ms => new Promise(r => setTimeout(r, ms))
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ky441p-')),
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
  KTAVYA_PORT: String(47980 + Math.floor(Math.random() * 15)),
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
  const out = {},
    browser = await puppeteer.launch({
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
  const s = await start([])
  await p.goto(s.url, { waitUntil: 'domcontentloaded' })
  await p.waitForSelector('.ProseMirror')
  await w(1500)
  // מסמך ממילים אקראיות
  await p.evaluate(async () => {
    const { zipSync, strToU8 } = await import('fflate'),
      F = await import('ky/src/io/fileops.js'),
      OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
      PACKAGE = 'http://schemas.openxmlformats.org/package/2006/',
      words = 'ענן גשם שלג ברד רוח נחל ים עץ פרי חול אבן'.split(' ')
    const para = i => {
      const text = 'פסקה' + i + ' ' + Array.from({ length: 60 }, (_, k) => words[(i * 7 + k * k) % 11]).join(' ')
      return `<w:p><w:pPr><w:bidi/></w:pPr><w:r><w:rPr><w:rtl/></w:rPr><w:t>${text}</w:t></w:r></w:p>`
    }
    const bytes = zipSync({
      '[Content_Types].xml': strToU8(
        `<Types xmlns="${PACKAGE}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`
      ),
      '_rels/.rels': strToU8(
        `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`
      ),
      'word/document.xml': strToU8(
        `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${[1, 2, 3, 4].map(para).join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/><w:bidi/></w:sectPr></w:body></w:document>`
      )
    })
    await F.openFile(new File([bytes], 'מסמך.docx'))
  })
  await p.click('[data-write=word]')
  await p.waitForSelector('.wp-sheet canvas', { timeout: 20000 })
  /** המספר של כל עמוד, והמקום של תחילת כל פסקה: עמוד, ובאיזה חצי שלו */
  const look = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js'),
        v = app.wordPages.view
      await v.settled()
      const starts = []
      app.view.state.doc.forEach((n, pos) => n.content.size && starts.push(v.toPages(pos + 1)))
      const carets = await v.engine.run(starts.map(x => ['caret', x.path, x.off, 0]))
      return {
        pages: v.pages.map(x => x.number),
        starts: carets.map(c => c[0] + 1 + (c[1] > v.pages[c[0]].w / 2 ? ' ימין' : ' שמאל'))
      }
    })
  const act = (text, id, arg) =>
    p.evaluate(
      async (text, id, arg) => {
        const { app } = await import('ky/src/ctx.js'),
          { TextSelection } = await import('prosemirror-state'),
          { runCommand } = await import('ky/src/commands.js'),
          { setWordNumbers } = await import('ky/src/commands/wordsections.js')
        let at = -1
        app.view.state.doc.forEach((n, pos) => {
          if (n.textContent.startsWith(text)) at = pos + 1
        })
        app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, at)))
        if (id === 'numbers') setWordNumbers(arg)
        else runCommand(id)
      },
      text,
      id,
      arg
    )
  out.opened = await look()
  await act('פסקה3', 'section_next')
  out.next = await look()
  await act('פסקה3', 'doc_cols_2')
  out.columns = await look()
  await act('פסקה3', 'numbers', { fmt: 'decimal', start: 7 })
  out.numbers = await look()
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT })
  for (let i = 0; i < 3; i++) await p.evaluate(async () => (await import('ky/src/commands.js')).runCommand('undo'))
  out.undone = JSON.stringify(await look()) === JSON.stringify(out.opened)
  // טורים באמצע העמוד: Word מאזן אותם לפני מעבר רציף
  await act('פסקה2', 'section_cont')
  await act('פסקה2', 'doc_cols_2')
  await act('פסקה4', 'section_cont')
  await act('פסקה4', 'doc_cols_1')
  out.continuous = await look()
  out.errors = errs
  await browser.close()
  s.p.kill()
  await w(300)
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 })
  console.log(JSON.stringify(out))
  process.exit(0)
})().catch(e => {
  console.log(JSON.stringify({ error: String(e).slice(0, 300) }))
  process.exit(1)
})
