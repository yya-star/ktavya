// Exercise a nested Hebrew note across a page break and Word's vertical merges.
const run = require('./open.cjs'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path')
run(async page => {
  const out = process.argv[3]
  if (out) {
    fs.mkdirSync(out, { recursive: true })
    await page.exposeFunction('saveExample', (k, data) =>
      fs.writeFileSync(path.join(out, k), typeof data === 'string' ? data : Buffer.from(data))
    )
  }
  const input = fs.readFileSync(path.join(__dirname, '../fixtures/wordmode/vision-vertical.docx')).toString('base64')
  const result = await page.evaluate(async data => {
    const { app: a } = await import('ky/src/ctx.js')
    const { makeTab, addTab, openFile } = await import('ky/src/io/fileops.js')
    const { newDocMeta } = await import('ky/src/doc/model.js')
    const { schema: S } = await import('ky/src/doc/schema.js')
    const { zipParts, readDocx } = await import('ky/src/io/docx.js')
    const { writeWordDocx } = await import('ky/src/word/wordmode.js')
    const { serializeTab, parseFile } = await import('ky/src/io/storage.js')
    const { exportDOCX } = await import('ky/src/io/export/docx.js')
    const { docxRoundTrip } = await import('ky/src/io/export/roundtrip.js')
    const { runCommand } = await import('ky/src/commands.js')
    const raw = Uint8Array.from(atob(data), c => c.charCodeAt(0))
    await openFile(new File([raw], 'vertical.docx'))
    const v = a.view,
      starts = []
    v.state.doc.descendants((n, pos) => {
      if (n.type.name === 'table_cell') starts.push(pos + 2)
    })
    if (starts.length !== 6) throw Error('Expected six cells, found ' + starts.length)
    const word = async () => {
      const { bytes } = await writeWordDocx(v.state.doc, a.meta, a.tab.wordPkg)
      const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
      const xml = await zipParts(buf)('word/document.xml')
      const flags = [...xml.getElementsByTagNameNS('*', 'vMerge')].map(n => n.getAttribute('w:val') || 'continue')
      return { flags, buf }
    }
    const before = await word()
    v.dispatch(v.state.tr.insertText('תוכן שנוסף', starts[2]))
    const after = await word()
    await window.saveExample?.('vertical.docx', Array.from(new Uint8Array(after.buf)))
    const reopened = await readDocx(after.buf, { word: true })
    const meta = newDocMeta('בדיקת ביאורים')
    const note = (id, sys, text, extra = []) => S.nodes.note.create({ id, sys }, [S.text(text), ...extra])
    const original = S.nodes.doc.create(null, [
      S.nodes.paragraph.create({ id: 'p1', cols: 2 }, [
        S.text('גוף הטקסט '),
        note('outer', 's1', 'ביאור ראשון', [note('inner', 's2', 'פנימי')]),
        S.text(' לפני מעבר')
      ]),
      S.nodes.page_break.create({ id: 'break' }),
      S.nodes.paragraph.create({ id: 'p2' }, [S.text('לאחר המעבר '), note('other', 's2', 'ביאור שני'), S.text(' סיום')])
    ])
    addTab(makeTab(original, meta), true, false)
    const { computeNumbering } = await import('ky/src/editor/plugins.js')
    const initial = a.view.state.doc
    const extra = S.nodes.paragraph.create({ id: 'added', cols: 2 }, S.text('פסקה שהוספנו לפני מעבר העמוד'))
    const posOf = (d, id) => {
      let at = -1
      d.descendants((n, pos) => {
        if (n.attrs.id === id) at = pos
      })
      return at
    }
    a.view.dispatch(a.view.state.tr.insert(posOf(initial, 'break'), extra))
    const doc = a.view.state.doc
    const { labels } = computeNumbering(doc, a.meta)
    const moved =
      posOf(doc, 'other') === posOf(initial, 'other') + extra.nodeSize &&
      posOf(doc, 'outer') === posOf(initial, 'outer')
    const numbering = ['outer', 'inner', 'other'].map(k => labels.get(k).n)
    const parent = labels.get('inner').parent
    if (!moved || parent !== 'outer' || numbering.join(',') !== '1,1,2')
      throw Error('Note identity or numbering changed')

    const ktav = JSON.stringify(serializeTab(a.tab, a.view.state))
    await window.saveExample?.('nested.ktav', ktav)
    const native = parseFile(ktav).doc.eq(a.view.state.doc)
    const modes = { s1: 'footnote', s2: 'endnote' }
    const buf = await exportDOCX(doc, meta, { modes }).blob.arrayBuffer()
    await window.saveExample?.('nested.docx', Array.from(new Uint8Array(buf)))
    const get = zipParts(buf),
      foot = (await get('word/footnotes.xml')).textContent,
      end = (await get('word/endnotes.xml')).textContent
    const back = await readDocx(buf),
      ids = []
    back.doc.descendants(n => {
      if (n.type.name === 'note') ids.push(n.attrs.sys)
    })
    const control = await docxRoundTrip(doc, meta, { modes })
    runCommand('export_docx')
    return {
      moved,
      numbering,
      parent,
      before: before.flags,
      after: after.flags,
      text: reopened.doc.textContent,
      native,
      foot,
      end,
      ids,
      control
    }
  }, input)
  console.log('continuity', JSON.stringify(result))
  assert.deepEqual(result.before, ['restart', 'continue', 'continue'])
  assert.deepEqual(result.after, ['restart', 'restart', 'continue'])
  assert.match(result.text, /תוכן שנוסף/)
  assert.equal(result.native, true)
  assert.match(result.foot, /ביאור ראשון.*\(פנימי\)/)
  assert.match(result.end, /ביאור שני/)
  assert.deepEqual(result.control, { ok: true, lines: [] })
  assert.deepEqual(result.ids, ['s1', 's2'])
  const counts = page.locator('[data-export-counts]')
  await page.locator('[data-export-system=s1]').selectOption('omit')
  await page.locator('[data-export-system=s2]').selectOption('endnote')
  assert.match(await counts.innerText(), /ייכללו 1 · יושמטו 2/)
  await page.locator('[data-export-system=s1]').selectOption('footnote')
  assert.match(await counts.innerText(), /פנימיים 1 · ייכללו 3 · יושמטו 0/)
  if (out) await page.screenshot({ path: path.join(out, 'export.png') })
  await page.getByRole('button', { name: 'בדיקה הלוך־חזור', exact: true }).click()
  const dialog = page.locator('[data-export-result]')
  assert.match(await dialog.innerText(), /קינון/)
  assert.equal(await dialog.getAttribute('data-export-result'), result.control.ok ? 'match' : 'differences')
  console.log('PASS profile, nested omissions and chosen Word modes')
}).catch(e => {
  console.error(e.message.slice(0, 1000))
  process.exitCode = 1
})
