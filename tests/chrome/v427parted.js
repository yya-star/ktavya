// פסקה של Word שיש בה תמונה צפה או מעבר עמוד (tests/fixtures/wordmode/make_parted.py): בשמירה היא נשארת כמו בקובץ, עם הצורה
// שרושם לא מציג, גם אחרי עריכה של פסקה אחרת ואחרי סגירה ופתיחה של הטיוטה. אחרי עריכה בתוכה הטקסט החדש נשמר.
// usage: node v427parted.js <KtavYad.html>
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  path = require('path')
const docx = fs.readFileSync(path.join(__dirname, '../fixtures/wordmode/parted.docx')).toString('base64')
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true
  })
  const p = await b.newPage(),
    errors = []
  p.on('pageerror', e => errors.push(String(e).slice(0, 200)))
  await p.goto('file://' + path.resolve(process.argv[2]), { waitUntil: 'domcontentloaded' })
  await p.waitForSelector('.ProseMirror')
  const out = await p.evaluate(async b64 => {
    const { app } = await import('ky/src/ctx.js'),
      F = await import('ky/src/io/fileops.js'),
      { writeWordDocx } = await import('ky/src/word/wordmode.js'),
      { zipParts } = await import('ky/src/io/docx/parts.js')
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0))
    await F.openWord(new File([bytes], 'parted.docx'))
    const paras = async from => {
      const xml = new TextDecoder().decode(await zipParts(from.slice().buffer)('word/document.xml', true))
      return xml.match(/<w:p>[\s\S]*?<\/w:p>/g)
    }
    const pkg = app.tab.wordPkg
    const saved = async () =>
      paras((await writeWordDocx(app.view.state.doc, app.tab.meta, JSON.parse(JSON.stringify(pkg)))).bytes)
    const was = await paras(bytes),
      same = now => was.map((x, i) => now[i] === x)
    const write = (after, text) => {
      let at = 0
      app.view.state.doc.descendants((n, pos) => {
        if (n.isText && n.text.includes(after)) at = pos + n.nodeSize
      })
      app.view.dispatch(app.view.state.tr.insertText(text, at))
    }
    const out = { blocks: app.view.state.doc.children.map(n => n.type.name), untouched: same(await saved()) }
    write('פסקה רגילה', ' ועוד')
    out.otherEdited = same(await saved())
    write('אחרי המעבר', ' חדש')
    const now = (await saved()).join('')
    out.edited = {
      text: now.includes('אחרי המעבר חדש'),
      pageBreaks: now.split('w:type="page"').length - 1,
      shape: now.includes('prst="ellipse"')
    }
    return out
  }, docx)
  out.errors = errors
  console.log(JSON.stringify(out, null, 1))
  await b.close()
})().catch(e => {
  console.log(JSON.stringify({ error: String(e).slice(0, 300) }))
  process.exit(1)
})
