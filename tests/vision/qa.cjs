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
        const assert = require('assert/strict'),
          q = s => p.locator(s),
          click = s => q(s).first().click(),
          shot = async name => {
            if (file.includes('out/')) await p.screenshot({ path: 'evidence/' + name + '.png' })
          }
        p.on('pageerror', e => console.log('ERROR', e.message))
        for (const lab of [false, true]) {
          await p.evaluate(lab => {
            __ky.prefs.lookLab = lab
            __ky.instance.constructor.applyTheme()
            __ky.ui.settings('common')
          }, lab)
          await click('[data-section="1"].btn')
          await shot('settings' + lab)
          await click('[data-topic=write]')
          await click('[data-topic=common]')
          assert.equal(await q('.settings-sections [aria-pressed=true]').innerText(), 'עמוד')
          await q('.set-search').fill('גופן')
          await click('.set-hit')
          assert.equal((await q('.set-found').count()) > 0 || (await q('.set-title').isVisible()), true)
          await click('[data-topic=styles]')
          await click('.sm-launch button')
          await click('[data-kind=heading]')
          assert((await q('.sm-row').count()) > 0)
          await click('.style-options button')
          await click('.sm-row[data-key="para:body"]')
          await click('.sm-editor .inner-tabs button')
          const size = q('.sm-editor [role=tabpanel]:visible input[type=number]').first()
          await size.fill('18')
          await size.press('Tab')
          console.log(file, lab, await q('.style-draft-changes').innerText())
          assert((await q('.style-draft-changes').innerText()).includes('18'))
          await shot('style' + lab)
          await click('.sm-save button:not(.pri)')
          assert(await q('.style-draft-changes').isHidden())
          await size.fill('17')
          await size.press('Tab')
          await click('.sm-save .pri')
          assert.equal(await p.evaluate(() => __ky.meta.styles.para.body.size), 17)
          await click('.sm-footer button:last-child')
          await p.waitForTimeout(120)
        }
        await p.evaluate(() => {
          __ky.ui.setView('write')
          __ky.view.focus()
        })
        await p.keyboard.press('Shift+F10')
        await q('.menu').waitFor()
        await p.waitForTimeout(200)
        console.log('menu overflow', await q('.menu').evaluate(e => e.scrollHeight - e.clientHeight))
        await shot('menu')
        const item = t => p.getByRole('menuitem').filter({ hasText: t }).first()
        await item('עיצוב טקסט').focus()
        await p.keyboard.press('ArrowLeft')
        await p.keyboard.press('ArrowRight')
        assert.equal(await item('עיצוב טקסט').innerText(), 'עיצוב טקסט ◂')
        await item('טורים לפסקה').click()
        await item('שני טורים').click()
        assert.equal(await p.evaluate(() => __ky.view.state.doc.firstChild.attrs.cols), 2)
        assert.deepEqual(r.errors, [])
        console.log('cols', await p.evaluate(() => __ky.view.state.doc.firstChild.attrs.cols), r.errors)
      } finally {
        await p.close()
      }
    }
  } finally {
    await browser.close()
  }
})()
