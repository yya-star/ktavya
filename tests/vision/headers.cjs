const run = require('./open.cjs')
const assert = require('node:assert/strict')
run(async page => {
  const result = await page.evaluate(async () => {
    const { app: a } = await import('ky/src/ctx.js')
    const { schema: S } = await import('ky/src/doc/schema.js')
    const F = await import('ky/src/io/fileops.js')
    const { newDocMeta } = await import('ky/src/doc/model.js')
    const PL = await import('ky/src/ui/pages/printlayout.js')
    const { standardPrint } = await import('ky/src/ui/pages/standardprint.js')
    const p = t => S.nodes.paragraph.create(null, S.text(t))
    const row = items => S.nodes.table_row.create(null, items)
    const rows = [
      row([S.nodes.table_header.create({ colspan: 3 }, p('טבלה HEAD1000'))]),
      row(['מספר', 'תיאור HEAD2000', 'הערה'].map(t => S.nodes.table_header.create(null, p(t))))
    ]
    for (let i = 1; i <= 90; i++)
      rows.push(row([String(i), 'שורת נתונים ' + i, 'פרטים'].map(t => S.nodes.table_cell.create(null, p(t)))))
    a.prefs.newDocLayout = 'print'
    F.addTab(
      F.makeTab(
        S.nodes.doc.create(null, [p('פירוט'), S.nodes.table.create(null, rows), p('סיום')]),
        PL.applyNewDocLayout(newDocMeta('כותרות מורכבות'))
      ),
      true,
      false
    )
    a.ui.setView('write')
    a.ui.writeLayout('pages')
    await document.fonts.ready
    const v = a.view
    const copies = () => [...v.dom.querySelectorAll('tr.pw-w table.pw-headrep')]
    const ready = async label => {
      for (let i = 0; i < 50; i++) {
        await new Promise(r => setTimeout(r, 150))
        const c = copies()
        if (c.length >= 2 && c.every(t => t.rows.length === 2 && t.rows[0].textContent.includes(label))) return true
      }
      return false
    }
    const first = await ready('טבלה')
    const widths = row => [...row.cells].map(c => Math.round(c.getBoundingClientRect().width))
    const origin = widths(v.dom.querySelector('table:not(.pw-headrep)').rows[1])
    const observed = copies().map(t => widths(t.rows[1]))
    let start
    v.state.doc.descendants((n, pos) => {
      if (n.isText && n.text.startsWith('טבלה')) start = pos
    })
    v.dispatch(v.state.tr.insertText('נתון', start, start + 4))
    const updated = await ready('נתון')
    window.print = () => {}
    await standardPrint()
    const { standaloneHtml } = await import('ky/src/ui/pages/pdfprint.js')
    const printed = [...document.querySelectorAll('#print-root table.pw-headrep')]
    return {
      first,
      updated,
      origin,
      observed,
      html: await standaloneHtml(document.getElementById('print-root')),
      matched: printed.every(t => t.rows.length === 2 && t.textContent.includes('נתון'))
    }
  })
  // Each sheet may clone the whole table. Count only visible PDF text.
  const pdf = await page.context().browser().newPage()
  await pdf.emulateMedia({ media: 'print' })
  await pdf.setContent(result.html)
  delete result.html
  await pdf.evaluate(() => document.body.offsetHeight)
  await pdf.evaluate(() => document.fonts.ready)
  const data = await pdf.pdf({ path: process.argv[3], printBackground: true, preferCSSPageSize: true })
  const pages = require('node:child_process')
    .execFileSync('pdftotext', ['-layout', '-', '-'], { input: data, encoding: 'utf8' })
    .split('\f')
    .filter(p => p.trim())
  result.printed = pages.map(p => (p.match(/HEAD[12]000/g) || []).sort())
  console.log('merged-header', JSON.stringify(result))
  assert.ok(result.first && result.updated && result.matched)
  assert.equal(pages.length, result.observed.length + 1)
  for (const pair of result.printed) assert.deepEqual(pair, ['HEAD1000', 'HEAD2000'])
  assert.equal(result.origin.length, 3)
  assert.ok(result.observed.every(row => row.length === 3 && row.every((w, i) => Math.abs(w - result.origin[i]) <= 2)))
}).catch(e => {
  console.error(e.message.slice(0, 700))
  process.exitCode = 1
})
