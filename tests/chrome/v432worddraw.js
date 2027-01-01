// מקום, גודל וגלישה של ציורים במסמך Word (word/wordmode/drawingPlace.js, tests/fixtures/wordmode/make_draw.py): מה שלא שונה נשאר
// כמו שהיה, ומה ששונה נכתב לפי הסכמה של Word וחוזר בפתיחה. usage: node v432worddraw.js <KtavYad.html>
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  path = require('path')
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
  const data = fs.readFileSync(path.join(__dirname, '../fixtures/wordmode/draw.docx')).toString('base64')
  const out = await p.evaluate(async data => {
    const { app } = await import('ky/src/ctx.js'),
      F = await import('ky/src/io/fileops.js'),
      { writeWordDocx } = await import('ky/src/word/wordmode.js'),
      { zipParts } = await import('ky/src/io/docx/parts.js'),
      { drawingWrap } = await import('ky/src/word/wordmode/drawingPlace.js'),
      o = {}
    const open = bytes => F.openWord(new File([bytes], 'מסמך.docx'))
    await open(Uint8Array.from(atob(data), c => c.charCodeAt(0)))
    const save = async () => {
      const { bytes } = await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg)
      return [bytes, new TextDecoder().decode(await zipParts(bytes.slice().buffer)('word/document.xml', true))]
    }
    const objects = () => {
      const found = []
      app.view.state.doc.descendants((n, pos) => {
        if (/^(word_object|image|inline_image)$/.test(n.type.name)) found.push([n, pos])
      })
      return found
    }
    const place = (i, place) => {
      const [n, pos] = objects()[i]
      app.view.dispatch(app.view.state.tr.setNodeMarkup(pos, null, { ...n.attrs, place }, n.marks))
    }
    /** הציורים שבקובץ: הסוג, הילדים לפי הסדר, והמספרים */
    const drawings = xml => {
      const doc = new DOMParser().parseFromString(xml, 'application/xml')
      return [...doc.getElementsByTagName('*')]
        .filter(e => /^wp:(inline|anchor)$/.test(e.nodeName))
        .map(e => ({
          kind: e.localName + (e.getAttribute('behindDoc') === '1' ? ' behind' : ''),
          has: [...e.children].map(c => c.localName).join(' '),
          at: [...e.children]
            .filter(c => /^position/.test(c.localName))
            .map(c => c.getAttribute('relativeFrom') + ' ' + c.textContent / 12700)
            .join(', '),
          size: [...e.getElementsByTagName('*')]
            .filter(c => /^(extent|ext)$/.test(c.localName))
            .map(c => c.getAttribute('cx') / 12700 + 'x' + c.getAttribute('cy') / 12700)
            .join(' ')
        }))
    }
    const [, before] = await save()
    o.objects = objects().map(([n]) => n.type.name)
    place(0, { x: 200, y: 5 })
    place(1, { wrap: 'behind', x: 12.5, y: -3 })
    place(2, { w: 160, h: 120 })
    const [bytes, xml] = await save()
    o.moved = drawings(xml)
    o.fallback = [before, xml].map(x => x.includes('mc:Fallback'))
    o.text = xml.includes('טקסט בתיבה')
    o.noExtras = !/urn:(w|wps|a|mc)"/.test(xml)
    o.rest =
      before.replace(/<w:r>(?=<(w:drawing|mc:Alt)).*?<\/(w:drawing|mc:AlternateContent)><\/w:r>/g, '') ===
      xml.replace(/<w:r>(?=<(w:drawing|mc:Alt)).*?<\/(w:drawing|mc:AlternateContent)><\/w:r>/g, '')
    await open(bytes)
    o.again = objects().map(([n]) => [
      n.type.name,
      drawingWrap(
        n.type.name === 'word_object' ? app.tab.wordPkg.objects[n.attrs.key] : app.tab.wordPkg.orig[n.attrs.id][1]
      )
    ])
    o.sameAgain = (await save())[1] === xml
    place(0, { wrap: 'inline' })
    place(1, { wrap: 'topBottom' })
    o.wraps = drawings((await save())[1])
    for (const i of [0, 1]) place(i, null)
    o.undone = (await save())[1] === xml
    return o
  }, data)
  out.errors = errors
  console.log(JSON.stringify(out, null, 1))
  await b.close()
})().catch(e => {
  console.log(JSON.stringify({ error: String(e.stack).slice(0, 500) }))
  process.exit(1)
})
