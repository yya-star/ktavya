const { chromium } = require('playwright'),
  fs = require('fs'),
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
          const m = M.newDocMeta('Office')
          m.layout.template = 'regular'
          const para = (t, n) =>
            S.nodes.paragraph.create(null, [
              S.text(t),
              ...(n ? [S.nodes.note.create({ id: 'a9', sys: 's1' }, S.text('הערת בדיקה'))] : [])
            ])
          const d = S.nodes.doc.create(null, [para('ב Abc', true), para('א XYZ'), para('ג סוף')])
          F.addTab(F.makeTab(d, m))
          app.ui.setView('write')
          app.emit('ribbon')
          window.range = (a, b = a) => {
            const v = app.view
            v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, a, b)))
            v.focus()
          }
          range(1, d.child(0).nodeSize + 2)
        })
        const assert = require('assert/strict'),
          q = s => p.locator(s),
          apply = () => q('.office-tools .pri').click()
        const read = () => p.evaluate(() => __ky.view.state.doc.content.content.map(n => n.textContent))
        const start = await read()
        await call('sort_blocks')
        await apply()
        assert.deepEqual(await read(), [start[1], start[0], start[2]])
        await call('undo')
        assert.deepEqual(await read(), start)
        await p.evaluate(() => range(1, 6))
        await call('case_upper')
        assert((await read())[0].startsWith('ב ABC'))
        await p.evaluate(() => range(1))
        await call('insert_datetime')
        await apply()
        assert((await read())[0].length > start[0].length)
        await call('page_setup')
        await q('.office-tools select').selectOption('landscape')
        await apply()
        assert(await p.evaluate(() => __ky.meta.layout.page.w > __ky.meta.layout.page.h))
        await call('sources_list')
        await q('.office-tools textarea').fill('ב מקור\nא מקור')
        await apply()
        assert((await read())[2] === 'א מקור')
        await call('table')
        await p.evaluate(() => {
          __ky.view.state.doc.forEach((n, i) => {
            if (n.type.name === 'table') range(i + 4)
          })
        })
        console.log(
          'table',
          await p.evaluate(async () => {
            const c = await import('ky/src/commands.js')
            return [c.V() === __ky.view, c.V().state.selection.$from.toString(), c.commands.has('table_row_before')]
          }),
          await call('table_row_before'),
          await call('table_col_before'),
          r.errors
        )
        assert.deepEqual(
          await p.evaluate(() => {
            const t = __ky.view.state.doc.content.content.find(n => n.type.name === 'table')
            return [t.childCount, t.firstChild.childCount]
          }),
          [4, 4]
        )
        await p.evaluate(async () => {
          const { schema: S } = await import('ky/src/doc/schema.js'),
            v = __ky.view
          v.dispatch(
            v.state.tr.insert(
              v.state.doc.content.size,
              S.nodes.image.create({
                caption: 'איור בדיקה',
                src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFgAI/ScL1WQAAAABJRU5ErkJggg=='
              })
            )
          )
          range(1)
        })
        await call('figures_list')
        await apply()
        assert((await read()).includes('1. איור בדיקה'))
        await call('toc')
        await p.evaluate(async () => {
          const { schema: S } = await import('ky/src/doc/schema.js'),
            v = __ky.view
          v.dispatch(
            v.state.tr
              .insert(v.state.doc.content.size, S.nodes.index_block.create({ id: 'test-index' }))
              .insert(1, S.nodes.index_entry.create({ term: 'בדיקה' }))
          )
        })
        const bytes = await p.evaluate(async () => {
          const { exportDOCX } = await import('ky/src/io/export/docx.js')
          return [
            ...new Uint8Array(
              await exportDOCX(__ky.view.state.doc, __ky.meta, { modes: { s1: 'footnote' } }).blob.arrayBuffer()
            )
          ]
        })
        fs.writeFileSync('evidence/' + (file.includes('embedded') ? 'setup' : 'sample') + '.docx', Buffer.from(bytes))
        const imported = await p.evaluate(async bytes => {
          const { readDocx } = await import('ky/src/io/docx/read.js')
          const r = await readDocx(new Uint8Array(bytes).buffer)
          return [
            r.page?.w,
            r.page?.h,
            r.doc.textContent.includes('ABC'),
            r.doc.textContent.includes('א מקור'),
            r.doc.textContent.includes('הערת בדיקה'),
            r.doc.content.content.find(n => n.type.name === 'table')?.childCount
          ]
        }, bytes)
        console.log('readDocx', imported)
        for (let tab of ['home', 'insert', 'layout', 'references']) {
          await p.evaluate(t => {
            __ky.prefs.ribbonTab = t
            __ky.prefs.ribbonCollapsed = false
            __ky.emit('ribbon')
          }, tab)
          await p.waitForTimeout(120)
          console.log(tab, await q('.rgroup:visible').evaluateAll(es => es.map(e => e.dataset.g).join(',')))
          if (file.includes('out/'))
            await p.screenshot({
              path: 'evidence/' + tab + '.png',
              clip: { x: 0, y: 0, width: 1366, height: 188 }
            })
        }
        assert.deepEqual(r.errors, [])
        console.log(file, 'passed', r.errors)
      } finally {
        await p.close()
      }
    }
  } finally {
    await browser.close()
  }
})()
