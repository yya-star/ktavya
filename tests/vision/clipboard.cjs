// Cutting to the clipboard requires a real user gesture on the foreground page.
const run = require('./open.cjs')
const assert = require('node:assert/strict')
run(async page => {
  await page.setViewportSize({ width: 1920, height: 960 })
  await page.bringToFront()
  const original = await page.evaluate(async () => {
    const { app: a } = await import('ky/src/ctx.js')
    const { TextSelection } = await import('prosemirror-state')
    const v = a.view
    a.ui.setView('write')
    Object.assign(a.prefs, { ribbonTab: 'home', ribbonCollapsed: false, look: 'office' })
    a.instance.constructor.applyTheme()
    a.emit('ribbon')
    v.dispatch(v.state.tr.insertText('טקסט לבדיקה', 1))
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 1, 5)))
    v.focus()
    return v.state.doc.textContent
  })
  const doc = () => page.evaluate(() => __ky.view.state.doc.textContent)
  const cut = page.locator('.ribbon [data-cmd="cut"]').first()
  await cut.click()
  assert.equal(await doc(), original.slice(4))
  await page.keyboard.press('Control+v')
  await page.waitForFunction(t => __ky.view.state.doc.textContent === t, original)
  console.log('PASS foreground cut and paste using a Hebrew selection')
}).catch(e => {
  console.error(e.message.slice(0, 470))
  process.exitCode = 1
})
