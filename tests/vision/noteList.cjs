const run = require('./open.cjs')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
run(async p => {
  const out = process.argv[3]
  if (out) fs.mkdirSync(out, { recursive: true })
  const info = await p.evaluate(async () => {
    const a = __ky
    const { schema: S } = await import('ky/src/doc/schema.js')
    const { newDocMeta } = await import('ky/src/doc/model.js')
    const { makeTab, addTab } = await import('ky/src/io/fileops.js')
    const { TextSelection } = await import('prosemirror-state')
    const { runCommand } = await import('ky/src/commands.js')
    const { serializeTab, parseFile } = await import('ky/src/io/storage.js')
    Object.assign(a.prefs, {
      lookLab: true,
      look: 'office',
      ribbonTab: 'notes',
      ribbonCollapsed: false,
      writeLayout: 'flow',
      noteStrip: 'top'
    })
    a.instance.constructor.applyTheme()
    a.ui.writeLayout('flow')
    const blocks = Array.from({ length: 42 }, (_, g) =>
      S.nodes.paragraph.create(
        { id: 'p' + g },
        Array.from({ length: 10 }, (_, j) => {
          const i = g * 10 + j
          return S.nodes.note.create(
            { id: 'n' + i, sys: i % 2 === 0 ? 's1' : 's2' },
            i % 10 === 0 ? null : S.text(i === 419 ? 'מִלָּה ייחודית' : 'ביאור ' + i)
          )
        })
      )
    )
    const meta = newDocMeta('בדיקת ביאורים')
    addTab(makeTab(S.nodes.doc.create(null, blocks), meta), true, false)
    a.ui.setView('write')
    a.emit('ribbon')
    const doc = a.view.state.doc
    a.view.dispatch(a.view.state.tr.setSelection(TextSelection.create(doc, 1)))
    const original = JSON.stringify(doc.toJSON())
    window.notesOriginal = original
    runCommand('notes_list')
    const native = serializeTab(a.tab, a.view.state)
    return {
      title: document.title,
      generator: native.generator,
      format: native.format,
      branding: document.querySelector('.brand')?.textContent,
      readBack: parseFile(JSON.stringify({ ...native, generator: 'כתביא 3.62' })).doc.eq(doc)
    }
  })
  console.log('brand', JSON.stringify(info))
  assert.match(info.title, /כתביא/)
  assert.equal(info.branding, 'כתביא')
  assert.equal(info.format, 'ktav-yad')
  assert.match(info.generator, /^כתביא /)
  assert.ok(info.readBack)
  const count = p.locator('.nl-count'),
    rows = p.locator('.nl-result'),
    more = p.locator('.nl-more')
  await rows.first().waitFor()
  assert.equal(await rows.count(), 100)
  assert.match(await count.innerText(), /100 מתוך 420 · 42 ריקים/)
  for (let n = 0; n < 4; n++) await more.click()
  assert.equal(await rows.count(), 420)
  assert.equal(await more.count(), 0)
  assert.match(await count.innerText(), /420 מתוך 420/)
  const empty = p.locator('[data-note-filter=empty]')
  await empty.check()
  assert.equal(await rows.count(), 42)
  await empty.uncheck()
  const q = p.locator('.nl-query')
  await q.fill('מלה ייחודית')
  assert.equal(await rows.count(), 1)
  assert.equal(await rows.first().getAttribute('data-note-id'), 'n419')
  await q.fill('')
  await p.locator('[data-note-filter=here]').check()
  assert.equal(await rows.count(), 10)
  await p.locator('[data-note-filter=here]').uncheck()
  const system = p.locator('.note-strip .series-buttons [data-sys=s2]')
  await system.click({ button: 'right' })
  await p.getByText('רשימת ביאורים במערכת זו', { exact: true }).click()
  assert.equal(await p.locator('.nl-system').inputValue(), 's2')
  assert.match(await count.innerText(), /100 מתוך 210/)
  assert.equal(await p.evaluate(() => JSON.stringify(__ky.view.state.doc.toJSON()) === notesOriginal), true)
  if (out) await p.screenshot({ path: path.join(out, 'note-list.png') })
  await q.fill('מלה ייחודית')
  await rows.first().click()
  await p.waitForFunction(() => __ky.activeInner?.node?.attrs.id === 'n419')
  console.log(
    'PASS 420 notes, 42 empty, system and paragraph filters, search without niqqud, context menu, note opening, old KTAV compatibility'
  )
}).catch(e => {
  console.error(e.message.slice(0, 1300))
  process.exitCode = 1
})
