// Interact with the actual ribbon, then inspect the package, not the status bar.
const run = require('./open.cjs')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
run(async page => {
  const dir = process.argv[3]
  if (dir) {
    fs.mkdirSync(dir, { recursive: true })
    await page.exposeFunction('storeExample', (filename, data) =>
      fs.writeFileSync(path.join(dir, filename), typeof data === 'string' ? data : Buffer.from(data))
    )
  }
  await page.evaluate(async () => {
    const { app: a } = await import('ky/src/ctx.js')
    const { makeTab, addTab } = await import('ky/src/io/fileops/tabs.js')
    const { openWord } = await import('ky/src/io/fileops/open.js')
    const { newDocMeta } = await import('ky/src/doc/model.js')
    const { schema: s } = await import('ky/src/doc/schema.js')
    const { TextSelection } = await import('prosemirror-state')
    const { exportDOCX } = await import('ky/src/io/export/docx.js')
    const { writeWordDocx } = await import('ky/src/word/wordmode.js')
    const { serializeTab, parseFile } = await import('ky/src/io/storage.js')
    const { zipParts, readDocx } = await import('ky/src/io/docx.js')
    const attrs = n => ['indent', 'indentEnd', 'spaceBefore', 'spaceAfter', 'shade'].map(k => n.attrs[k])
    const select = (from, to = from) => {
      const v = a.view,
        offsets = []
      v.state.doc.descendants((n, pos) => {
        if (n.isTextblock) offsets.push(pos + 1)
      })
      v.dispatch(
        v.state.tr.setSelection(TextSelection.create(v.state.doc, offsets[from], offsets[to] + (to === from ? 0 : 1)))
      )
      v.focus()
    }
    const check = async name => {
      const doc = a.view.state.doc
      const native = JSON.stringify(serializeTab(a.tab, a.view.state))
      if (!parseFile(native).doc.eq(doc)) throw Error('Native roundtrip')
      await window.storeExample?.(name + '.ktav', native)
      const data = a.meta.word
        ? (await writeWordDocx(doc, a.meta, a.tab.wordPkg)).bytes
        : new Uint8Array(await exportDOCX(doc, a.meta, {}).blob.arrayBuffer())
      await window.storeExample?.(name + '.docx', Array.from(data))
      const buf = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
      const get = zipParts(buf)
      const xml = await get('word/document.xml')
      if (xml.querySelector('parsererror')) throw Error('Invalid XML')
      const paras = Array.from(xml.getElementsByTagNameNS('*', 'p'), p => {
        function attribute(tag, key) {
          const el = p.getElementsByTagNameNS('*', tag)[0]
          return el?.getAttribute('w:' + key) ?? null
        }
        return [
          attribute('ind', 'start'),
          attribute('ind', 'end'),
          attribute('spacing', 'before'),
          attribute('spacing', 'after'),
          attribute('shd', 'fill'),
          attribute('ilvl', 'val'),
          attribute('numId', 'val')
        ]
      })
      const word = await readDocx(buf, { word: true })
      if (name === 'paragraphs') {
        const converted = await readDocx(buf)
        const first = converted.doc.child(0),
          next = converted.doc.child(1)
        for (const n of [first, next]) {
          if (
            Math.round(n.attrs.indent * n.attrs.size * 20) !== 720 ||
            Math.round(n.attrs.indentEnd * n.attrs.size * 20) !== 357 ||
            n.attrs.spaceAfter !== 8
          )
            throw Error('Converted measurements differ')
        }
      }
      const numbering = await get('word/numbering.xml')
      const kinds = numbering
        ? Array.from(numbering.getElementsByTagNameNS('*', 'numFmt'), n => n.getAttribute('w:val'))
        : []
      window.reopen = async () => {
        await openWord(new File([data], name + '.docx'))
        if (!a.meta.word) throw Error('Not in Word mode')
        select(0, 1)
      }
      return { paras, word: word.doc.content.content.map(attrs), kinds, text: word.doc.textContent }
    }
    const doc = s.nodes.doc.create(
      null,
      ['פתיחה בעברית', 'המשך הפסקה', 'ללא שינוי'].map((text, i) =>
        s.nodes.paragraph.create({ size: [12, 18, 13][i], spaceBefore: i ? 2 : 0, tabs: '12' }, s.text(text))
      )
    )
    addTab(makeTab(doc, newDocMeta('מדידות')), true, false)
    a.ui.setView('write')
    a.prefs.lookLab = true
    a.prefs.look = 'office'
    a.prefs.ribbonCollapsed = false
    a.instance.constructor.applyTheme()
    window.ribbon = name => {
      a.prefs.ribbonTab = name
      a.emit('ribbon')
    }
    window.selectParagraphs = select
    window.checkFile = check
    window.readAttrs = () => a.view.state.doc.content.content.map(attrs)
    select(0, 1)
    window.ribbon('layout')
  })
  const field = key => page.locator('.ribbon [data-measure="' + key + '"]')
  const set = async (key, value, end = 'Enter') => {
    const input = field(key)
    await input.fill(String(value))
    await input.press(end)
  }
  const show = async name => {
    await page.evaluate(n => window.ribbon(n), name)
    await page.waitForSelector(name === 'home' ? '.ribbon .om-actions' : '.ribbon .om-measures')
  }
  const menu = async (kind, choice) => {
    await page
      .locator('.ribbon [data-action-kind="' + kind + '"] ' + (kind === 'levels' ? '.om-hierarchy' : '.om-more'))
      .click()
    await page.locator('.menu [data-cmd="' + choice + '"]').click()
  }
  const save = name => page.evaluate(n => window.checkFile(n), name)
  const select = (from, to) => page.evaluate(([f, t]) => window.selectParagraphs(f, t), [from, to])
  const read = () => page.evaluate(() => window.readAttrs())
  const base = await read()
  assert.equal(await field('spaceBefore').inputValue(), '')
  await field('indent').focus()
  await field('indent').press('Tab')
  assert.deepEqual(await read(), base)
  await set('spaceBefore', 8, 'Escape')
  assert.deepEqual(await read(), base)
  await set('indent', 1.27)
  await set('indentEnd', 0.63)
  await set('spaceBefore', 4)
  await set('spaceAfter', 7)
  await page.locator('[data-measure="spaceAfter"] ~ .om-steps button').first().click()
  await set('spaceBefore', -3)
  assert.deepEqual((await read())[2], base[2])
  assert.deepEqual(
    (await read()).slice(0, 2).map(x => x.slice(2)),
    [
      [4, 8, null],
      [4, 8, null]
    ]
  )
  console.log('PASS mixed values, cancellation, validation, stepper and selection')
  await show('home')
  const main = id => page.locator('.ribbon .om-actions [data-cmd="' + id + '"]').click()
  await main('para_shade')
  assert.equal((await read())[0][4], '#dceaf7')
  await menu('shade', 'para_shade_clear')
  assert.equal((await read())[0][4], null)
  await page.locator('[data-action-kind=shade] .om-more').click()
  await page.locator('.menu .mi').getByText('ירוק ים', { exact: true }).click()
  const native = await save('paragraphs')
  const expected = ['720', '357', '80', '160', 'D5EEE7']
  assert.deepEqual(
    native.paras.slice(0, 2).map(p => p.slice(0, 5)),
    [expected, expected]
  )
  assert.equal(native.paras[2][4], null)
  assert.deepEqual(
    native.word.slice(0, 2).map(p => p.slice(2)),
    [
      [4, 8, '#d5eee7'],
      [4, 8, '#d5eee7']
    ]
  )
  console.log('PASS native KTAV, shade palette and physical DOCX units for 12 and 18 pt')
  await main('list_bullet')
  const bullets = await save('bullets')
  assert(bullets.kinds.includes('bullet'))
  await main('list_bullet')
  await menu('number', 'list_alpha')
  await select(1)
  await menu('levels', 'list_sink')
  const nested = await save('multilevel')
  assert(nested.kinds.includes('lowerLetter'))
  assert.deepEqual(
    nested.paras.map(p => p[5]),
    ['0', '1', null]
  )
  await menu('levels', 'list_lift')
  assert.deepEqual(
    (await save('promoted')).paras.map(p => p[5]),
    ['0', '0', null]
  )
  console.log('PASS bullets, letters and list levels in native and DOCX')
  await page.evaluate(() => window.reopen())
  await show('layout')
  assert.equal(await field('indent').inputValue(), '1.27')
  await set('spaceBefore', 0)
  await set('indentEnd', -0.2)
  await show('home')
  await menu('shade', 'para_shade_clear')
  await menu('number', 'list_heb_paren')
  const edited = await save('edited')
  assert.equal(edited.text, native.text)
  for (const p of edited.paras.slice(0, 2)) assert.deepEqual(p.slice(0, 5), ['720', '-113', '0', '160', null])
  assert(edited.kinds.includes('hebrew1'))
  assert.deepEqual(edited.paras[2], native.paras[2])
  await page.evaluate(() => window.reopen())
  await show('layout')
  assert.equal(await field('spaceBefore').inputValue(), '0')
  assert.equal(await field('indentEnd').inputValue(), '-0.2')
  assert.deepEqual((await save('reopened')).paras, edited.paras)
  console.log('PASS editing existing Word documents, explicit zero, negative indent, Hebrew numbering and second save')
}).catch(e => {
  console.error(
    e.message.slice(0, 720),
    e.stack
      .split('\n')
      .filter(l => l.includes('paragraph.cjs'))
      .slice(-2)
  )
  process.exitCode = 1
})
