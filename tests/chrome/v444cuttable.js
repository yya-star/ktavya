// הדפסת דפי הכתיבה: טבלה שנחתכת בין עמודים יוצאת ב־PDF בדיוק כמו על המסך – אותן שורות בכל עמוד ובאותו מקום, גם עם שורת
// כותרת שחוזרת ועם תא ממוזג. לכל תא רקע בצבע משלו, והמקום שלו נקרא מה־PDF עצמו
// usage: node v444cuttable.js <KtavYad.html>
const puppeteer = require('puppeteer-core'),
  path = require('path'),
  zlib = require('zlib')

/** המלבנים הצבועים בכל עמוד: צבע ← [שמאל, למעלה, רוחב, גובה], בפיקסלים של הדף */
function painted(pdf) {
  const text = pdf.toString('latin1'),
    objects = new Map()
  for (const m of text.matchAll(/(\d+) 0 obj\b([\s\S]*?)endobj/g)) objects.set(m[1], { at: m.index, body: m[2] })
  const stream = id => {
    const { body } = objects.get(id),
      from = body.indexOf('stream') + 6,
      data = Buffer.from(body.slice(from).replace(/^\r?\n/, ''), 'latin1')
    return zlib.inflateSync(data, { finishFlush: zlib.constants.Z_SYNC_FLUSH }).toString('latin1')
  }
  const times = (a, b) => [
    a[0] * b[0] + a[1] * b[2],
    a[0] * b[1] + a[1] * b[3],
    a[2] * b[0] + a[3] * b[2],
    a[2] * b[1] + a[3] * b[3],
    a[4] * b[0] + a[5] * b[2] + b[4],
    a[4] * b[1] + a[5] * b[3] + b[5]
  ]
  return [...objects.values()]
    .filter(o => /\/Type \/Page\b(?!s)/.test(o.body))
    .map(({ body }) => {
      const height = +body.match(/\/MediaBox \[\S+ \S+ \S+ (\S+?)\]/)[1],
        found = {}
      let now = { m: [1, 0, 0, 1, 0, 0], color: '' },
        args = [],
        rects = []
      const stack = []
      for (const word of stream(body.match(/\/Contents (\d+)/)[1]).split(/\s+/)) {
        if (/^[-\d.]+$/.test(word)) {
          args.push(+word)
          continue
        }
        if (word === 'q') stack.push({ ...now })
        else if (word === 'Q') now = stack.pop() || now
        else if (word === 'cm') now.m = times(args.slice(-6), now.m)
        else if (word === 'rg')
          now.color = args
            .slice(-3)
            .map(v => Math.round(v * 255))
            .join()
        else if (word === 're') rects.push(args.slice(-4))
        else if (word === 'f' || word === 'f*')
          for (const [x, y, w, h] of rects) {
            const [a, , , d, e, f] = now.m,
              ys = [y * d + f, (y + h) * d + f],
              px = v => Math.round((v / 72) * 96)
            found[now.color] ??= [
              px(Math.min(x * a, (x + w) * a) + e),
              px(height - Math.max(...ys)),
              px(Math.abs(w * a))
            ]
          }
        if (/^(f\*?|n|W\*?|S|B)$/.test(word) && word[0] !== 'W') rects = []
        args = []
      }
      return found
    })
}

;(async () => {
  const b = await puppeteer.launch({
      executablePath: process.env.CHROME || '/usr/bin/google-chrome',
      args: ['--no-sandbox', '--allow-file-access-from-files'],
      headless: true,
      defaultViewport: { width: 1400, height: 1000 }
    }),
    p = (await b.pages())[0],
    errors = [],
    out = {}
  p.on('pageerror', e => errors.push(String(e).slice(0, 200)))
  p.on('dialog', d => d.accept())
  await p.goto('file://' + path.resolve(process.argv[2]), { waitUntil: 'domcontentloaded' })
  await p.waitForSelector('.ProseMirror')
  await p.waitForFunction(async () => !!(window.__app = (await import('ky/src/ctx.js')).app).tab)
  const parted = require('fs').readFileSync(path.join(__dirname, '../fixtures/wordmode/parted.docx')).toString('base64')
  for (const kind of ['plain', 'header', 'merged', 'word']) {
    const screen = await p.evaluate(
      async (kind, parted) => {
        const app = window.__app,
          F = await import('ky/src/io/fileops.js'),
          M = await import('ky/src/doc/model.js'),
          PL = await import('ky/src/ui/pages/printlayout.js'),
          { schema: S } = await import('ky/src/doc/schema.js'),
          { standardPrint } = await import('ky/src/ui/pages/standardprint.js'),
          wait = ms => new Promise(r => setTimeout(r, ms))
        const para = text => S.nodes.paragraph.create(null, S.text(text)),
          cell = (i, c, attrs = {}) =>
            (kind === 'header' && !i ? S.nodes.table_header : S.nodes.table_cell).create(
              { background: `rgb(${i + 10}, ${c * 40 + 20}, 200)`, ...attrs },
              para('ענן קשת נחל '.repeat(c ? 2 : 12))
            )
        const rows = Array.from({ length: 45 }, (_, i) => {
          // בסוף העמוד הראשון תא אחד עובר לעמוד הבא
          const joined = kind === 'merged' && i > 2 && i < 42
          return S.nodes.table_row.create(null, [
            cell(i, 0),
            ...(joined && i > 3 ? [] : [cell(i, 1, joined ? { rowspan: 39 } : {})]),
            cell(i, 2)
          ])
        })
        // מסמך Word עם אותם צבעים
        const word = async () => {
          const { zipParts } = await import('ky/src/io/docx/parts.js'),
            { zipSync, strToU8 } = await import('fflate'),
            read = zipParts(Uint8Array.from(atob(parted), c => c.charCodeAt(0)).buffer),
            files = {}
          for (const name of read.names()) files[name] = await read(name, true)
          const hex = n => n.toString(16).padStart(2, '0'),
            text = t => `<w:p><w:pPr><w:bidi/></w:pPr><w:r><w:rPr><w:rtl/></w:rPr><w:t>${t}</w:t></w:r></w:p>`,
            td = (i, c) =>
              `<w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/><w:shd w:val="clear" w:fill="${hex(i + 10) + hex(c * 40 + 20)}c8"/></w:tcPr>${text('ענן קשת נחל '.repeat(c ? 2 : 12))}</w:tc>`,
            body =
              text('לפני') +
              `<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="9000" w:type="dxa"/></w:tblPr><w:tblGrid>${'<w:gridCol w:w="3000"/>'.repeat(3)}</w:tblGrid>${Array.from({ length: 30 }, (_, i) => `<w:tr>${[0, 1, 2].map(c => td(i, c)).join('')}</w:tr>`).join('')}</w:tbl>` +
              text('אחרי'),
            main = new TextDecoder().decode(files['word/document.xml'])
          files['word/document.xml'] = strToU8(
            main.replace(/(<w:body>)[\s\S]*(<w:sectPr\b[\s\S]*<\/w:body>)/, (_, a, z) => a + body + z)
          )
          await F.openWord(new File([zipSync(files)], 'א.docx'))
        }
        if (kind === 'word') await word()
        else
          F.addTab(
            F.makeTab(
              S.nodes.doc.create(null, [para('לפני'), S.nodes.table.create(null, rows), para('אחרי')]),
              PL.applyNewDocLayout(M.newDocMeta('טבלה'))
            )
          )
        await document.fonts.ready
        await wait(900)
        const pw = app.pageWrite
        pw.paginate(true)
        await wait(300)
        const left = pw.paper.getBoundingClientRect().left,
          ratio = pw.ratio(),
          cells = [...app.view.dom.querySelectorAll('td, th')]
            .filter(c => !c.closest('.pw-row'))
            .concat([...app.view.dom.querySelectorAll('.pw-headrep th, .pw-headrep td')])
        const pages = pw.pages.map((pg, k) => {
          const top = pw.pageTop(k),
            end = pw.pageEls.get(pg.uid).foot.getBoundingClientRect().top,
            on = {}
          for (const c of cells) {
            const r = c.getBoundingClientRect(),
              color = getComputedStyle(c).backgroundColor.match(/\d+/g).slice(0, 3).join()
            if (r.top >= top && r.top < end)
              on[color] = [(r.left - left) / ratio, (r.top - top) / ratio, r.width / ratio].map(Math.round)
          }
          return on
        })
        window.print = () => {}
        await standardPrint()
        await wait(200)
        return pages
      },
      kind,
      parted
    )
    const pages = painted(Buffer.from(await p.pdf({ preferCSSPageSize: true, printBackground: true })))
    await p.evaluate(() => window.dispatchEvent(new Event('afterprint')))
    const off = []
    screen.forEach((cells, k) => {
      for (const [color, want] of Object.entries(cells)) {
        const got = pages[k]?.[color]
        if (!got || want.some((v, i) => Math.abs(v - got[i]) > 3)) off.push([k, color, want, got || null])
      }
    })
    out[kind] = {
      cut: screen.filter(s => Object.keys(s).length).length > 2,
      pages: screen.length === pages.length,
      repeated: screen.filter(s => s['10,20,200']).length > 1,
      off: off.length,
      ...(off.length && { first: off.slice(0, 3) })
    }
  }
  console.log(JSON.stringify({ ...out, errors }, null, 1))
  await b.close()
})().catch(e => {
  console.log(JSON.stringify({ error: String(e.stack || e).slice(0, 400) }))
  process.exit(1)
})
