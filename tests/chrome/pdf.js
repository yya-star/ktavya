// usage: node pdf.js <html> <out-prefix> – ייצוא Word עם תמונות, והפקה לדפוס ל־PDF (גלישה 3 מ״מ וסימני חיתוך)
const puppeteer = require('puppeteer-core'),
  fs = require('fs')
;(async () => {
  const [html, out] = process.argv.slice(2)
  const b = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true
  })
  const p = await b.newPage()
  await p.setViewport({ width: 1400, height: 950 })
  await p.goto('file://' + html)
  await new Promise(r => setTimeout(r, 2500))
  const docx = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js'),
      { schema } = await import('ky/src/doc/schema.js'),
      { newId } = await import('ky/src/util.js'),
      { exportDOCX } = await import('ky/src/io/export.js')
    const N = schema.nodes,
      c = document.createElement('canvas')
    c.width = 600
    c.height = 400
    const g = c.getContext('2d')
    g.fillStyle = '#4a6'
    g.fillRect(0, 0, 600, 400)
    g.fillStyle = '#c84'
    g.beginPath()
    g.arc(300, 200, 120, 0, 7)
    g.fill()
    const src = c.toDataURL(),
      P = (t, a = {}) => N.paragraph.create({ id: newId(), ...a }, schema.text(t)),
      txt = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה '.repeat(9)
    const doc = N.doc.create(null, [
      N.title_page.create({ id: newId() }, [
        P('שם הספר', { align: 'center', size: 32 }),
        P('המחבר', { align: 'center', size: 16 })
      ]),
      N.heading.create({ id: newId(), level: 1 }, schema.text('פרק ראשון')),
      P(txt),
      N.image.create({
        id: newId(),
        src,
        natW: 600,
        natH: 400,
        width: 35,
        wrap: 'around',
        align: 'right',
        caption: 'עטיפה'
      }),
      P(txt + txt),
      N.image.create({
        id: newId(),
        src,
        natW: 600,
        natH: 400,
        width: 50,
        anchor: 'top',
        cropL: 15,
        cropR: 15,
        caption: 'ראש העמוד'
      }),
      P(txt),
      P(txt),
      P(txt)
    ])
    app.view.dispatch(app.view.state.tr.replaceWith(0, app.view.state.doc.content.size, doc.content))
    app.meta.title = 'ספר לבדיקה'
    const { blob } = exportDOCX(app.view.state.doc, app.meta, { mapFonts: true })
    const buf = new Uint8Array(await blob.arrayBuffer())
    let s = ''
    for (const x of buf) s += String.fromCharCode(x)
    return btoa(s)
  })
  fs.writeFileSync(out + '.docx', Buffer.from(docx, 'base64'))
  await p
    .evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      window.print = () => {}
      app.ui.setView?.('split')
      await new Promise(r => setTimeout(r, 500))
      let t = []
      app.toast = m => t.push(m)
      try {
        await app.pv.print({ bleed: 3, marks: true })
      } catch (e) {
        return 'ERR ' + e.stack
      }
      return [t, !!app.pv.state.result, document.querySelector('.layout-error')?.textContent]
    })
    .then(x => console.log(x))
  await new Promise(r => setTimeout(r, 800))
  console.log(
    await p.evaluate(() => [
      document.querySelectorAll('#print-root .press-sheet').length,
      document.querySelectorAll('#print-root .page').length,
      document.querySelector('#print-root')?.innerHTML.length
    ])
  )
  await p.emulateMediaType('print')
  await p.pdf({ path: out + '.pdf', preferCSSPageSize: true, printBackground: true })
  await b.close()
})()
