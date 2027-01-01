// מסמך Word ב"עמודים": טבלה ארוכה ממשיכה בעמוד הבא בין השורות שלה; שרשרת פסקאות "עם הפסקה הבאה" שארוכה מעמוד ממלאת עמודים;
// רווח השורה לפי הגופן והגודל; ריווח הפסקאות בטבלה לפי סגנון הטבלה, ורק כשהפסקה והסגנון שלה לא קבעו אחרת. השמירה לא משתנה.
// usage: node v439wordlines.js <KtavYad.html>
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
  await p.setViewport({ width: 1500, height: 1000 })
  await p.goto('file://' + path.resolve(process.argv[2]), { waitUntil: 'domcontentloaded' })
  await p.waitForSelector('.ProseMirror')
  const out = await p.evaluate(
    async data => {
      const { app } = await import('ky/src/ctx.js'),
        F = await import('ky/src/io/fileops.js'),
        { writeWordDocx } = await import('ky/src/word/wordmode.js'),
        { zipParts } = await import('ky/src/io/docx/parts.js'),
        { zipSync, strToU8 } = await import('fflate')
      const source = Uint8Array.from(atob(data), c => c.charCodeAt(0)),
        read = zipParts(source.slice().buffer),
        files = {}
      for (const name of read.names()) files[name] = await read(name, true)
      const ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"',
        gaps = (after, line) => `<w:pPr><w:spacing w:after="${after}" w:line="${line}" w:lineRule="auto"/></w:pPr>`
      files['word/styles.xml'] = strToU8(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${ns}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Noto Serif Hebrew" w:hAnsi="Noto Serif Hebrew" w:cs="Noto Serif Hebrew"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:rPrDefault><w:pPrDefault>${gaps(200, 276)}</w:pPrDefault></w:docDefaults>` +
          '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
          `<w:style w:type="paragraph" w:styleId="Own"><w:name w:val="Own"/><w:basedOn w:val="Normal"/>${gaps(120, 240)}</w:style>` +
          '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/></w:style>' +
          `<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/>${gaps(0, 240)}</w:style></w:styles>`
      )
      const para = (text, ppr = '', rpr = '') =>
          `<w:p>${ppr && `<w:pPr>${ppr}</w:pPr>`}<w:r>${rpr && `<w:rPr>${rpr}</w:rPr>`}<w:t>${text}</w:t></w:r></w:p>`,
        row = inside => `<w:tr><w:tc><w:tcPr><w:tcW w:w="4000" w:type="dxa"/></w:tcPr>${inside}</w:tc></w:tr>`,
        table = (rows, style) =>
          `<w:tbl><w:tblPr>${style ? `<w:tblStyle w:val="${style}"/>` : ''}<w:tblW w:w="0" w:type="auto"/></w:tblPr><w:tblGrid><w:gridCol w:w="4000"/></w:tblGrid>${rows}</w:tbl>`
      const main = new TextDecoder().decode(files['word/document.xml'])
      const open = async body => {
        const bytes = zipSync({
          ...files,
          'word/document.xml': strToU8(
            main.replace(/(<w:body>)[\s\S]*(<w:sectPr\b[\s\S]*<\/w:body>)/, (_, a, z) => a + body + z)
          )
        })
        await F.openWord(new File([bytes], 'מסמך.docx'))
        await document.fonts.ready
        for (let i = 0, last = ''; i < 60; i++) {
          await new Promise(r => setTimeout(r, 100))
          const now = String(app.pageWrite.pages.map(g => g.brk?.pos))
          if (i > 8 && now === last) break
          last = now
        }
      }
      const part = async name => {
        const made = (await writeWordDocx(app.view.state.doc, app.tab.meta, app.tab.wordPkg)).bytes
        return new TextDecoder().decode(await zipParts(made.slice().buffer)(name, true))
      }
      const para$ = text => [...app.view.dom.querySelectorAll('p')].find(n => n.textContent === text),
        css = text => getComputedStyle(para$(text)),
        /** גובה השורה ביחס לגודל האות */
        ratio = text => parseFloat(css(text).lineHeight) / parseFloat(css(text).fontSize),
        near = (a, b) => Math.abs(a - b) < 0.02

      await open(
        para('outside') +
          para('big', '', '<w:sz w:val="40"/>') +
          table(
            row(
              para('inside') + para('styled', '<w:pStyle w:val="Own"/>') + para('direct', '<w:spacing w:after="100"/>')
            ),
            'TableGrid'
          ) +
          para('middle') +
          table(row(para('plain'))) +
          para('end')
      )
      const probe = document.createElement('div')
      probe.style.cssText = 'position:absolute;font:200px "Noto Serif Hebrew";line-height:normal'
      probe.textContent = 'x'
      document.body.append(probe)
      const single = probe.getBoundingClientRect().height / 200
      probe.remove()
      const pt = text => Math.round(parseFloat(css(text).marginBottom) * 7.5) / 10
      const lines = {
        outside: near(ratio('outside'), single * 1.15),
        inside: near(ratio('inside'), single),
        styled: near(ratio('styled'), single),
        plain: near(ratio('plain'), single * 1.15),
        bigLine: near(para$('big').offsetHeight / para$('outside').offsetHeight, 2) ? 'פי שניים' : 'לא',
        after: Object.fromEntries(['outside', 'inside', 'styled', 'direct', 'plain'].map(t => [t, pt(t)]))
      }
      // סגנון ששונה בו רק הגודל לא מתחיל לקבוע ריווח, כדי שבטבלה יישאר הריווח של סגנון הטבלה
      const before = await part('word/document.xml'),
        normal = Object.values(app.tab.meta.styles.para).find(s => s.word === 'Normal')
      Object.assign(normal, { size: 12, wordDirty: true })
      const style = /<w:style [^>]*w:styleId="Normal".*?<\/w:style>/s.exec(await part('word/styles.xml'))?.[0] || ''
      const saved = {
        spacing: /<w:spacing/.test(style),
        size: /<w:sz w:val="24"/.test(style),
        body: before.includes('gap')
      }

      const rows = Array.from({ length: 120 }, (_, i) => row(para('row ' + i))).join('')
      await open(para('before') + table(rows, 'TableGrid') + para('after'))
      const long = {
        pages: app.pageWrite.pages.length > 2,
        betweenRows: app.pageWrite.pages.slice(0, -1).every(g => g.brk?.row),
        fits: app.pageWrite.pages.every(g => g.endY - g.y0 < 1000)
      }

      const keep = Array.from({ length: 90 }, (_, i) => para('keep ' + i, '<w:keepNext/>')).join('')
      await open(keep + para('after'))
      const chain = { pages: app.pageWrite.pages.length < 8, full: app.pageWrite.pages[0].endY > 500 }
      return { lines, saved, long, chain }
    },
    fs.readFileSync(path.join(__dirname, '../shared/notes-foreign.docx')).toString('base64')
  )
  out.errors = errors
  console.log(JSON.stringify(out, null, 1))
  await b.close()
})().catch(e => {
  console.error(e)
  process.exit(1)
})
