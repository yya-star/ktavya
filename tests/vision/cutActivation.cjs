// Diagnostic for the historical command inventory. Record activation and
// compare a delayed, programmatic cut with a real ribbon click on the same text.
const run = require('./open.cjs')
const assert = require('node:assert/strict')
run(async page => {
  await page.setViewportSize({ width: 1920, height: 960 })
  await page.bringToFront()
  await page.evaluate(async () => {
    const { app: a } = await import('ky/src/ctx.js')
    const { TextSelection } = await import('prosemirror-state')
    const { example } = await import('ky/src/doc/examples.js')
    const { makeTab, addTab } = await import('ky/src/io/fileops.js')
    const { runCommand } = await import('ky/src/commands.js')
    const ex = example('writing')
    addTab(makeTab(ex.doc, ex.meta))
    a.ui.setView('write')
    Object.assign(a.prefs, { ribbonTab: 'home', ribbonCollapsed: false, look: 'office' })
    a.instance.constructor.applyTheme()
    a.emit('ribbon')
    const v = a.view
    let pos = null
    v.state.doc.descendants((n, p) => {
      if (pos == null && n.type.name === 'paragraph' && n.textContent.length > 20) pos = p + 5
    })
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pos, pos + 6)))
    v.focus()
    const base = v.state.doc,
      sel = v.state.selection
    window.cutProbe = { base, sel, events: [] }
    document.addEventListener(
      'cut',
      e =>
        cutProbe.events.push({
          trusted: e.isTrusted,
          active: navigator.userActivation.isActive,
          focused: document.hasFocus()
        }),
      true
    )
    setTimeout(() => {
      cutProbe.activation = navigator.userActivation.isActive
      cutProbe.focused = document.hasFocus()
      runCommand('cut')
      cutProbe.changed = !base.eq(v.state.doc)
      if (cutProbe.changed) runCommand('undo')
      v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pos, pos + 6)))
      v.focus()
      cutProbe.ready = true
    }, 6200)
  })
  await page.waitForFunction(() => cutProbe.ready)
  assert.equal(
    await page.evaluate(() => cutProbe.base.eq(__ky.view.state.doc) && cutProbe.sel.eq(__ky.view.state.selection)),
    true
  )
  await page.locator('.ribbon [data-cmd="cut"]').first().click()
  const res = await page.evaluate(() => {
    const { activation, focused, changed, events, base } = cutProbe
    return {
      activation,
      focused,
      changed,
      events,
      clicked: !base.eq(__ky.view.state.doc),
      removed: base.textContent.length - __ky.view.state.doc.textContent.length
    }
  })
  console.log('cut-activation', JSON.stringify(res))
  assert.equal(res.clicked, true)
  assert.equal(res.removed, 6)
  await page.keyboard.press('Control+v')
  await page.waitForFunction(() => __ky.view.state.doc.textContent === cutProbe.base.textContent)
  console.log('PASS click and paste restored original text')
}).catch(e => {
  console.error(e.message.slice(0, 520))
  process.exitCode = 1
})
