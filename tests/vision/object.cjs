const assert = require('node:assert/strict')
const { chromium } = require('playwright'),
  path = require('path')
;(async () => {
  let browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
  let out = {}
  try {
    for (let file of process.argv.slice(2)) {
      let p = await browser.newPage({ viewport: { width: 1366, height: 768 } }),
        r = (out[file] = { errors: [] })
      p.on('pageerror', e => r.errors.push(e.message.slice(0, 150)))
      p.setDefaultTimeout(6000)
      try {
        await p.goto('file://' + path.resolve(file))
        await p.waitForFunction(() => window.__ky?.ready)
        for (let type of ['table', 'image']) {
          await p.evaluate(async type => {
            const { app } = await import('ky/src/ctx.js'),
              F = await import('ky/src/io/fileops.js'),
              M = await import('ky/src/doc/model.js'),
              { schema: S } = await import('ky/src/doc/schema.js'),
              { TextSelection, NodeSelection } = await import('prosemirror-state')
            const obj =
              type === 'table'
                ? S.nodes.table.create({}, S.nodes.table_row.create({}, S.nodes.table_cell.createAndFill()))
                : S.nodes.image.create({
                    src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFgAI/ScL1WQAAAABJRU5ErkJggg=='
                  })
            F.addTab(F.makeTab(S.nodes.doc.create(null, [obj, S.nodes.paragraph.create()]), M.newDocMeta('QA')))
            app.ui.setView('write')
            let v = app.view
            v.dispatch(
              v.state.tr.setSelection(
                type === 'table' ? TextSelection.create(v.state.doc, 4) : NodeSelection.create(v.state.doc, 0)
              )
            )
            v.focus()
          }, type)
          await p.waitForTimeout(350)
          console.log(file, type, await p.locator('.va-context').innerText())
          await p.locator('.va-context').click()
          const group = await p.locator('.va-target').getAttribute('data-g')
          assert.equal(group, type === 'table' ? 'i_tbl' : 'i_img')
          assert.deepEqual(r.errors, [])
          console.log(group, r.errors)
        }
      } finally {
        await p.close()
      }
    }
  } finally {
    await browser.close()
  }
})()
