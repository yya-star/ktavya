// Compare paragraph and annotation locations using searchable tokens in an
// actual Chromium PDF. The printable HTML comes from the application's exporter.
const { chromium } = require('playwright')
const { pathToFileURL } = require('node:url')
const { execFileSync } = require('node:child_process')
const assert = require('node:assert/strict')
const path = require('node:path')
async function main() {
  const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
  try {
    const page = await b.newPage({ viewport: { width: 1366, height: 900 } })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.goto(pathToFileURL(path.resolve(process.argv[2])).href)
    await page.waitForFunction(() => window.__ky?.ready)
    const result = await page.evaluate(async () => {
      const { app: a } = await import('ky/src/ctx.js')
      const F = await import('ky/src/io/fileops.js')
      const M = await import('ky/src/doc/model.js')
      const { schema: S } = await import('ky/src/doc/schema.js')
      const PL = await import('ky/src/ui/pages/printlayout.js')
      const { standardPrint } = await import('ky/src/ui/pages/standardprint.js')
      const { standaloneHtml } = await import('ky/src/ui/pages/pdfprint.js')
      a.prefs.newDocLayout = 'print'
      const meta = PL.applyNewDocLayout(M.newDocMeta('בדיקת עמודי כתיבה והדפסה'))
      meta.settings.showNestedOnWritingPages = true
      const nodes = []
      const para = t => S.nodes.paragraph.create(null, S.text(t))
      for (let i = 0; i < 180; i++) {
        const body = [S.text('טקסט עברי לבדיקת מיקום הביאורים ושבירת השורות. '.repeat(4) + ' TXT' + (1000 + i) + ' ')]
        if (i % 3 === 0) {
          const items = [S.text('הערה לבדיקת הדפסה REF' + (1000 + i) + ' ')]
          if (i === 0) items.push(S.nodes.note.create({ id: 'inner', sys: 's2' }, S.text('הערה מקוננת SUB1000')))
          body.push(S.nodes.note.create({ id: 'n' + i, sys: i % 2 ? 's2' : 's1' }, items))
        }
        nodes.push(S.nodes.paragraph.create({ id: 'p' + i, cols: i === 2 ? 2 : null }, body))
        if (i === 15) {
          const cell = () => S.nodes.table_cell.create({}, para('תא בעברית'))
          const row = () => S.nodes.table_row.create({}, [cell(), cell()])
          nodes.push(S.nodes.table.create({}, [row(), row()]))
          nodes.push(
            S.nodes.image.create({
              id: 'image',
              width: 12,
              src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFgAI/ScL1WQAAAABJRU5ErkJggg=='
            })
          )
        }
      }
      const tab = F.makeTab(S.nodes.doc.create(null, nodes), meta)
      F.addTab(tab, true, false)
      a.ui.setView('write')
      a.ui.writeLayout('pages')
      await document.fonts.ready
      let last = 0,
        stable = 0
      for (let i = 0; i < 70 && stable < 5; i++) {
        await new Promise(done => setTimeout(done, 200))
        const count = a.pageWrite?.pages?.length
        stable = count === last && count > 4 ? stable + 1 : 0
        last = count
      }
      if (stable < 5) throw Error('Pagination did not stabilize')
      const pw = a.pageWrite
      const ends = pw.pages.map(pg => pw.pageEls.get(pg.uid).foot.getBoundingClientRect().bottom)
      const positions = {}
      const w = document.createTreeWalker(pw.paper, NodeFilter.SHOW_TEXT)
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        for (const match of n.data.matchAll(/(?:REF|TXT|SUB)\d{4}/g)) {
          const r = new Range()
          r.setStart(n, match.index)
          r.setEnd(n, match.index + 7)
          const rect = r.getBoundingClientRect()
          if (rect.width) positions[match[0]] = ends.findIndex(y => y >= rect.top + rect.height / 2) + 1
        }
      }
      window.print = () => {}
      if (!(await standardPrint())) throw Error('Print failed')
      const root = document.getElementById('print-root')
      return {
        pages: last,
        positions,
        preview: root.querySelectorAll('.standard-print-shell').length,
        html: await standaloneHtml(root)
      }
    })
    const pdf = await b.newPage()
    // The standalone file hides its page tree in screen media. Apply print CSS
    // before asking Chromium for font readiness, including embedded Hebrew fonts.
    await pdf.emulateMedia({ media: 'print' })
    await pdf.setContent(result.html)
    await pdf.evaluate(() => document.body.offsetHeight)
    await pdf.evaluate(() => document.fonts.ready)
    const data = await pdf.pdf({ path: process.argv[3], printBackground: true, preferCSSPageSize: true })
    const pages = execFileSync('pdftotext', ['-layout', '-', '-'], { input: data, encoding: 'utf8' }).split('\f')
    if (!pages.at(-1).trim()) pages.pop()
    const tokens = {}
    for (const [i, text] of pages.entries())
      for (const marker of text.match(/(?:REF|TXT|SUB)\d{4}/g) || []) tokens[marker] = i + 1
    const mismatches = Object.keys(result.positions).filter(key => result.positions[key] !== tokens[key])
    console.log(
      JSON.stringify({
        writing: result.pages,
        preview: result.preview,
        pdf: pages.length,
        markers: Object.keys(result.positions).length,
        pdfMarkers: Object.keys(tokens).length,
        mismatches: mismatches.map(key => [key, result.positions[key], tokens[key]]),
        errors
      })
    )
    assert.deepEqual(errors, [])
    assert.equal(result.pages, result.preview)
    assert.equal(pages.length, result.pages)
    assert.equal(Object.keys(result.positions).length, 241)
    assert.deepEqual(mismatches, [])
  } finally {
    await b.close()
  }
}
main().catch(e => {
  console.error(e)
  process.exitCode = 1
})
