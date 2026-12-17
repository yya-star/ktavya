const run = require('./open.cjs'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path')
run(async p => {
  const out = process.argv[3]
  if (out) fs.mkdirSync(out, { recursive: true })
  const shot = async name => {
    if (out) await p.screenshot({ path: path.join(out, name + '.png') })
  }
  await p.evaluate(async () => {
    const a = __ky
    Object.assign(a.prefs, { lookLab: true, look: 'office', ribbonTab: 'home', ribbonCollapsed: false })
    a.instance.constructor.applyTheme()
    const { runCommand } = await import('ky/src/commands.js')
    const { schema: S } = await import('ky/src/doc/schema.js')
    const { TextSelection, NodeSelection } = await import('prosemirror-state')
    const { newDocMeta } = await import('ky/src/doc/model.js')
    const F = await import('ky/src/io/fileops.js')
    const para = t => S.nodes.paragraph.create(null, S.text(t))
    const cell = t => S.nodes.table_cell.create(null, para(t))
    const row = t => S.nodes.table_row.create(null, [cell(t), cell('דוגמה')])
    const table = S.nodes.table.create({}, [row('כותרת'), row('כותרת משנה'), row('גוף')])
    const doc = S.nodes.doc.create(null, [
      para('פסקה לדוגמה עם מאפייני עיצוב'),
      table,
      S.nodes.image.create({
        id: 'sample',
        width: 24,
        src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFgAI/ScL1WQAAAABJRU5ErkJggg=='
      })
    ])
    F.addTab(F.makeTab(doc, newDocMeta('בדיקת מאפיינים')), true, false)
    a.emit('ribbon')
    window.pick = index => {
      const v = a.view,
        d = v.state.doc
      let sel
      d.descendants((n, pos) => {
        if (index === 1 && n.type.name === 'paragraph' && n.textContent === 'כותרת משנה')
          sel = TextSelection.create(d, pos + 1)
        if (index === 2 && n.type.name === 'image') sel = NodeSelection.create(d, pos)
      })
      v.dispatch(v.state.tr.setSelection(sel || TextSelection.create(d, 2)))
      v.focus()
    }
    pick(0)
    runCommand('selection_properties')
  })
  const panel = k => p.locator('.vp-properties[data-kind=' + k + ']')
  await panel('paragraph').waitFor()
  await p.locator('[data-property=align_center]').click()
  assert.equal(await p.evaluate(() => __ky.view.state.doc.firstChild.attrs.align), 'center')
  await p.waitForTimeout(260)
  await shot('properties')
  await p.evaluate(() => pick(1))
  await panel('table').waitFor()
  await p.locator('[data-property=table_header_through]').click()
  const headerCount = () =>
    p.evaluate(async () => {
      const a = __ky,
        { exportDOCX } = await import('ky/src/io/export/docx.js'),
        { zipParts, readDocx } = await import('ky/src/io/docx.js')
      const buf = await exportDOCX(a.view.state.doc, a.meta, {}).blob.arrayBuffer()
      const xml = await zipParts(buf)('word/document.xml')
      const { tableHeaderCount } = await import('ky/src/doc/tableheaders.js')
      const back = await readDocx(buf)
      return [xml.getElementsByTagNameNS('*', 'tblHeader').length, tableHeaderCount(back.doc.child(1))]
    })
  assert.deepEqual(await headerCount(), [2, 2])
  await p.waitForTimeout(300)
  await shot('table-properties')
  await p.locator('[data-property=table_header]').click()
  assert.deepEqual(await headerCount(), [0, 0])
  await p.evaluate(() => pick(2))
  await panel('image').waitFor()
  assert.equal(await panel('image').locator('img').count(), 1)
  await p.evaluate(() => pick(0))
  await panel('paragraph').waitFor()
  await p.locator('.outline .ol-close').click()
  const snapshot = () => p.evaluate(() => JSON.stringify(__ky.view.state.doc.toJSON()))
  const before = await snapshot()
  for (const width of [680, 550, 390, 360, 800, 1366]) {
    await p.setViewportSize({ width, height: 850 })
    await p.waitForTimeout(350)
    const clipped = await p.evaluate(() =>
      [...document.querySelectorAll('.ribbon,.ribbon-tabs,.titlebar')]
        .filter(el => el.scrollWidth - el.clientWidth > 1)
        .map(el => [el.className, el.scrollWidth])
    )
    console.log('width', width, clipped)
    assert.deepEqual(clipped, [])
    if (width < 780) {
      await p.locator('.ribbon-narrow-tabs').selectOption('home')
      await p.locator('.ribbon-narrow-groups').selectOption('h_font')
      assert.equal(await p.locator('.ribbon>.rgroup:visible').count(), 1)
    }
    if (width === 390 || width === 1366) {
      await p.evaluate(() => __ky.view.focus())
      await p.keyboard.press('F2')
      await p.locator('.palette input').first().fill('הצללת פסקה')
      const pathButton = p.locator('.pl-item.hl .pl-path').first()
      await pathButton.waitFor()
      console.log('F2', await pathButton.innerText())
      if (width === 390) await p.keyboard.press('Alt+Enter')
      else await pathButton.click()
      await p.locator('.ribbon .rgroup[data-g=h_para]:visible').waitFor()
      if (width === 390) assert.equal(await p.locator('.ribbon-narrow-groups').inputValue(), 'h_para')
      assert.equal(await snapshot(), before)
      await shot('locate-' + width)
    }
  }
  console.log('PASS context, two header rows, compact selectors, palette navigation without mutation')
}).catch(e => {
  console.error(e.message.slice(0, 850), e.stack.split('\n').slice(-3).join('\n').slice(-420))
  process.exitCode = 1
})
