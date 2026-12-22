const assert = require('node:assert/strict')
const { chromium } = require('playwright'),
  path = require('path')
;(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
  try {
    for (const file of process.argv.slice(2)) {
      let p = await b.newPage({ viewport: { width: 1366, height: 768 } })
      p.setDefaultTimeout(8000)
      await p.goto('file://' + path.resolve(file))
      await p.waitForFunction(() => window.__ky?.ready)
      let r = await p.evaluate(async () => {
        const { app } = await import('ky/src/ctx.js'),
          { runCommand } = await import('ky/src/commands.js'),
          F = await import('ky/src/io/fileops.js'),
          { newDocMeta } = await import('ky/src/doc/model.js'),
          { TextSelection } = await import('prosemirror-state'),
          { schema: S } = await import('ky/src/doc/schema.js')
        app.prefs.lookLab = true
        app.prefs.look = 'office'
        app.prefs.ribbonTab = 'home'
        app.prefs.ribbonCollapsed = false
        app.instance.constructor.applyTheme()
        let m = newDocMeta('QA')
        m.layout.template = 'regular'
        m.layout.body.columns = 1
        m.settings.noteEdit = 'popup'
        F.addTab(F.makeTab(S.nodes.doc.create(null, [S.nodes.paragraph.create({ cols: 3 }, S.text('פסקה לדוגמה'))]), m))
        app.ui.setView('write')
        app.emit('ribbon')
        let v = app.view
        v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 3)))
        v.focus()
        return [app.meta.layout.body.columns, v.state.doc.firstChild.attrs.cols]
      })
      let cmd = id => p.evaluate(async id => (await import('ky/src/commands.js')).runCommand(id), id)
      await cmd('columns_dialog')
      await p.waitForSelector('.cols-preset')
      let n = p.locator('.dlg input[type=number]').first()
      let before = await n.inputValue()
      await p.locator('.dlg select').first().selectOption('doc')
      let after = await n.inputValue()
      await p.locator('.dlg-foot button').filter({ hasText: 'אישור' }).click()
      let result = await p.evaluate(() => [__ky.meta.layout.body.columns, __ky.view.state.doc.firstChild.attrs.cols])
      await cmd('note:s1')
      await p.waitForTimeout(450)
      await p.keyboard.type('הערה')
      let read = () =>
        p.evaluate(() => [
          !!__ky.activeInner,
          __ky.view.state.doc.firstChild.attrs.cols,
          __ky.view.state.doc.textContent,
          document.activeElement.className
        ])
      let inner = await read()
      if (file !== 'baseline.html') {
        await p.locator('[data-g=h_cols] .has-menu').click()
        await p.getByRole('menuitem').filter({ hasText: 'שני טורים' }).first().click()
      } else await cmd('cols_2')
      await p.waitForTimeout(200)
      console.log(JSON.stringify({ file, r, before, after, result, inner, afterNote: await read() }))
      console.log('context', await p.locator('.va-context').innerText())
      await p.locator('.va-context').click()
      await p.waitForTimeout(250)
      const back = await read()
      assert.deepEqual(r, [1, 3])
      assert.deepEqual([before, after], ['3', '1'])
      assert.deepEqual(result, r)
      assert.deepEqual(inner.slice(0, 2), [true, 3])
      assert.deepEqual(back.slice(0, 3), [false, 3, inner[2]])
      console.log('return', back)
      await p.close()
    }
  } finally {
    await b.close()
  }
})()
