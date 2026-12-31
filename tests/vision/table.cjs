const run = require('./open.cjs')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
run(async page => {
  const out = process.argv[3]
  if (out) {
    fs.mkdirSync(out, { recursive: true })
    await page.exposeFunction('writeCase', (name, data) =>
      fs.writeFileSync(path.join(out, name + '.docx'), Buffer.from(data))
    )
  }
  const fixture = fs.readFileSync(path.join(__dirname, '../fixtures/wordmode/wordstyles.docx')).toString('base64')
  await page.evaluate(async data => {
    const { app: a } = await import('ky/src/ctx.js')
    const { openFile } = await import('ky/src/io/fileops.js')
    const { TextSelection } = await import('prosemirror-state')
    const { exportDOCX } = await import('ky/src/io/export/docx.js')
    const { writeWordDocx } = await import('ky/src/word/wordmode.js')
    const { serializeTab, parseFile } = await import('ky/src/io/storage.js')
    const { zipParts, readDocx } = await import('ky/src/io/docx.js')
    const { runCommand } = await import('ky/src/commands.js')
    const { makeTab, addTab } = await import('ky/src/io/fileops/tabs.js')
    const { newDocMeta } = await import('ky/src/doc/model.js')
    const { schema } = await import('ky/src/doc/schema.js')
    window.emptyTab = () => addTab(makeTab(schema.nodes.doc.createAndFill(), newDocMeta('טבלאות')), true, false)
    window.emptyTab()
    a.ui.setView('write')
    a.prefs.lookLab = true
    a.prefs.look = 'office'
    a.prefs.ribbonCollapsed = false
    a.instance.constructor.applyTheme()
    window.showInsert = () => {
      a.prefs.ribbonTab = 'insert'
      a.emit('ribbon')
    }
    window.showInsert()
    window.call = runCommand
    function firstTable(doc) {
      return doc.content.content.find(n => n.type.name === 'table')
    }
    window.selectCells = (first, last) => {
      const v = a.view
      const starts = []
      v.state.doc.descendants((n, pos) => {
        if (n.type.name === 'table_cell' || n.type.name === 'table_header') starts.push(pos + 2)
      })
      v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, starts[first], starts[last ?? first])))
      v.focus()
    }
    window.openSample = async () => {
      const bytes = Uint8Array.from(atob(data), c => c.charCodeAt())
      await openFile(new File([bytes], 'formatted.docx'))
      if (!a.meta.word) throw Error('Not a Word file')
      window.selectCells(0)
      window.showInsert()
    }
    window.tableSize = () => {
      const table = firstTable(a.view.state.doc)
      return table ? [table.childCount, table.firstChild.childCount] : null
    }
    window.verifyTable = async name => {
      const doc = a.view.state.doc
      if (!parseFile(JSON.stringify(serializeTab(a.tab, a.view.state))).doc.eq(doc)) throw Error('KTAV roundtrip')
      const bytes = a.meta.word
        ? (await writeWordDocx(doc, a.meta, a.tab.wordPkg)).bytes
        : new Uint8Array(await exportDOCX(doc, a.meta, {}).blob.arrayBuffer())
      await window.writeCase?.(name, Array.from(bytes))
      const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
      const xml = await zipParts(buf)('word/document.xml')
      const tags = (node, key) => Array.from(node.getElementsByTagNameNS('*', key))
      const colors = tags(xml, 'tc').map(c => tags(c, 'shd')[0]?.getAttribute('w:fill') || null)
      for (const mode of [true, false]) {
        const back = firstTable((await readDocx(buf, { word: mode })).doc)
        if (!back) throw Error('Lost table')
        if ((back.firstChild.firstChild.type.name === 'table_header') !== tags(xml, 'tblHeader').length > 0)
          throw Error('Header mismatch')
        if (back.firstChild.firstChild.attrs.background !== (colors[0] ? '#' + colors[0] : null))
          throw Error('Cell shading mismatch')
      }
      return {
        colors,
        headers: tags(xml, 'tblHeader').length,
        cols: tags(xml, 'gridCol').length,
        rows: tags(xml, 'tr').length,
        style: tags(xml, 'tblStyle')[0]?.getAttribute('w:val'),
        widths: tags(xml, 'tcW').map(w => w.getAttribute('w:w')),
        text: doc.textContent
      }
    }
  }, fixture)
  const click = id =>
    page
      .locator('.ribbon [data-cmd="' + id + '"]')
      .first()
      .click()
  const size = () => page.evaluate(() => window.tableSize())
  const check = name => page.evaluate(n => window.verifyTable(n), name)
  const shade = async label => {
    await click('table_fill')
    if (label) await page.locator('.ot-dialog [aria-label="' + label + '"]').click()
    else await page.locator('.ot-dialog .dlg-foot').getByText('ללא הצללה').click()
  }
  await click('table_choose')
  await page.keyboard.press('Escape')
  assert.equal(await size(), null)
  await click('table_choose')
  await page.locator('.ot-check input').check()
  const cell = page.locator('[data-col="3"][data-row="2"]')
  await cell.focus()
  await cell.press('ArrowLeft')
  await page.keyboard.press('Enter')
  assert.deepEqual(await size(), [2, 4])
  // A text selection across empty cells collapses to a caret. Drag to create a real CellSelection.
  const cells = page.locator('.ProseMirror[contenteditable=true] table tr').first().locator('th')
  await cells.first().scrollIntoViewIfNeeded()
  const first = await cells.first().boundingBox(),
    second = await cells.nth(1).boundingBox()
  await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2)
  await page.mouse.down()
  await page.mouse.move(second.x + second.width / 2, second.y + second.height / 2, { steps: 8 })
  await page.mouse.up()
  assert.equal(await page.evaluate(() => __ky.view.state.selection.toJSON().type), 'cell')
  await shade('צהוב בהיר')
  const simple = await check('grid')
  assert.deepEqual([simple.rows, simple.cols, simple.headers], [2, 4, 1])
  assert.deepEqual(simple.colors, ['FFF1B8', 'FFF1B8', null, null, null, null, null, null])
  console.log('PASS picker cancel, RTL navigation, first header row, multi-cell fill, DOCX and KTAV')
  await page.evaluate(() => window.selectCells(0))
  await shade(null)
  await click('table_header')
  const cleared = await check('clear')
  assert.equal(cleared.headers, 0)
  assert.deepEqual(cleared.colors.slice(0, 2), [null, 'FFF1B8'])
  await page.evaluate(() => {
    window.emptyTab()
    window.showInsert()
  })
  await click('table_choose')
  await page.locator('.ot-dialog [aria-label="עמודות"]').fill('0')
  await page.locator('.ot-dialog .pri').click()
  assert.equal(await size(), null)
  await page.locator('.ot-dialog [aria-label="עמודות"]').fill('5')
  await page.locator('.ot-dialog [aria-label="שורות"]').fill('9')
  await page.locator('.ot-dialog .pri').click()
  assert.deepEqual(await size(), [9, 5])
  console.log('PASS clear one cell, remove header, validation, custom 5×9')
  await page.evaluate(() => window.openSample())
  const before = await check('word-before')
  await shade('קלף')
  await click('table_header')
  const edited = await check('word-edited')
  assert.equal(edited.headers, 1 - before.headers)
  assert.deepEqual(edited.colors, ['F3EEE2', ...before.colors.slice(1)])
  for (const key of ['cols', 'rows', 'widths', 'style', 'text']) assert.deepEqual(edited[key], before[key])
  console.log('PASS original Word style, grid, preferred widths and contents after changing fill and header')
  const change = async stale => {
    const pending = page.waitForEvent('filechooser')
    await page.evaluate(() => window.call('image'))
    const picker = await pending
    if (stale) await page.evaluate(() => window.emptyTab())
    const img = {
      name: 'pixel.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        'base64'
      )
    }
    await picker.setFiles([img, img])
    if (stale) await page.waitForFunction(() => document.body.innerText.includes('המסמך או הבחירה השתנו'))
    else
      await page.waitForFunction(
        () => __ky.view.state.doc.content.content.filter(n => n.type.name === 'image').length === 2
      )
    return page.evaluate(() => __ky.view.state.doc.content.content.filter(n => n.type.name === 'image').length)
  }
  assert.equal(await change(true), 0)
  assert.equal(await change(false), 2)
  console.log('PASS pending image picker after changing tab, inserting multiple images')
}).catch(e => {
  console.error(
    e.message.slice(0, 650),
    e.stack
      .split('\n')
      .filter(l => l.includes('table.cjs'))
      .slice(-2)
  )
  process.exitCode = 1
})
