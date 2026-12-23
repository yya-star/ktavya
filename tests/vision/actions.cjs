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
        const call = async id => p.evaluate(async id => (await import('ky/src/commands.js')).runCommand(id), id)
        await p.evaluate(async () => {
          const { app } = await import('ky/src/ctx.js'),
            F = await import('ky/src/io/fileops.js'),
            M = await import('ky/src/doc/model.js'),
            { schema: S } = await import('ky/src/doc/schema.js'),
            { TextSelection } = await import('prosemirror-state')
          app.prefs.lookLab = true
          app.prefs.look = 'office'
          app.prefs.ribbonTab = 'home'
          app.prefs.ribbonCollapsed = false
          app.instance.constructor.applyTheme()
          let m = M.newDocMeta('QA')
          m.layout.template = 'regular'
          m.layout.body.columns = 1
          let d = S.nodes.doc.create(
            null,
            ['אחד', 'שתיים', 'שלוש'].map(t => S.nodes.paragraph.create({}, S.text(t)))
          )
          F.addTab(F.makeTab(d, m))
          app.emit('ribbon')
          const v = app.view
          v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 1, 7)))
        })
        let read = () =>
          p.evaluate(() => [
            __ky.meta.layout.body.columns,
            ...__ky.view.state.doc.content.content.map(n => n.attrs.cols)
          ])
        r.before = await read()
        await p.locator('.va-map').click()
        await p.locator('.va-tools input').fill('עמודות')
        await p.locator('[data-action=cols_2]').first().click()
        await p.waitForTimeout(180)
        r.after = await read()
        await call('undo')
        r.undo = await read()
        await p.setViewportSize({ width: 800, height: 700 })
        await p.waitForTimeout(300)
        await p.locator('.va-map').click()
        await p.locator('.va-tools input').fill('סגנונות')
        await p.locator('.va-reveal').filter({ hasText: 'בית' }).first().click()
        await p.waitForSelector('.va-target')
        r.target = await p.locator('.va-target').getAttribute('data-g')
        await p.evaluate(() => {
          __ky.prefs.ribbon.hidden.push('cols_1', 'cols_2', 'cols_3', 'cols_inherit', 'columns_dialog')
          __ky.emit('ribbon')
        })
        r.empty = await p.locator('[data-g=h_cols]').count()
        assert.deepEqual(r.errors, [])
        assert.deepEqual(r.before, [1, null, null, null])
        assert.deepEqual(r.after, [1, 2, 2, null])
        assert.deepEqual(r.undo, r.before)
        assert.equal(r.target, 'h_style')
        assert.equal(r.empty, 0)
        console.log(file, JSON.stringify(r))
      } finally {
        await p.close()
      }
    }
  } finally {
    await browser.close()
  }
})()
