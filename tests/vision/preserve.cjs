// A real Word fixture, decorated with XML which is intentionally not part
// of the visual controls. Formatting alone must leave those elements intact.
const run = require('./open.cjs')
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
run(async page => {
  const out = process.argv[3]
  if (out) {
    fs.mkdirSync(out, { recursive: true })
    await page.exposeFunction('example', (name, bytes) =>
      fs.writeFileSync(path.join(out, name + '.docx'), Buffer.from(bytes))
    )
  }
  const input = fs.readFileSync(path.join(__dirname, '../fixtures/wordmode/wordstyles.docx')).toString('base64')
  const result = await page.evaluate(async data => {
    const { app } = await import('ky/src/ctx.js')
    const { TextSelection } = await import('prosemirror-state')
    const { changeMeasures, shadeParagraph } = await import('ky/src/commands/paragraphMetrics.js')
    const { openFile } = await import('ky/src/io/fileops.js')
    const { zipParts } = await import('ky/src/io/docx.js')
    const { writeWordDocx } = await import('ky/src/word/wordmode.js')
    const { zipSync, strToU8 } = await import('fflate')
    const get = zipParts(Uint8Array.from(atob(data), c => c.charCodeAt()).buffer)
    const files = {}
    for (const name of get.names()) if (!name.endsWith('/')) files[name] = await get(name, true)
    const part = 'word/document.xml'
    const raw = new TextDecoder().decode(files[part])
    const p = raw.match(/<w:p\b[^>]*>(?:(?!<w:p\b).)*?דין שני(?:(?!<w:p\b).)*?<\/w:p>/s)?.[0]
    if (!p) throw Error('Missing source paragraph')
    const extras =
      '<w:tabs><w:tab w:val="center" w:pos="1100"/></w:tabs><w:spacing w:before="40" w:after="220" w:line="352" w:lineRule="exact"/><w:ind w:left="270" w:right="180" w:firstLine="340"/>'
    const content =
      '<w:bookmarkStart w:id="887" w:name="Keep_Me"/><w:fldSimple w:instr=" DATE "><w:r><w:t>16.12.2026</w:t></w:r></w:fldSimple><w:bookmarkEnd w:id="887"/>'
    const patched = p.replace('<w:rPr>', extras + '<w:rPr>').replace('</w:p>', content + '</w:p>')
    files[part] = strToU8(raw.replace(p, patched))
    const bytes = zipSync(files)
    await window.example?.('original', Array.from(bytes))
    await openFile(new File([bytes], 'probe.docx'))
    if (!app.meta.word) throw Error('Not in Word mode')
    const v = app.view
    let where = null
    v.state.doc.forEach((n, pos) => {
      if (n.textContent.includes('דין שני')) where = pos + 1
    })
    if (where == null) throw Error('Field paragraph not found')
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, where)))
    changeMeasures({ spaceBefore: 5, indent: 1.27 })
    shadeParagraph('#f3eee2')
    const edited = (await writeWordDocx(v.state.doc, app.meta, app.tab.wordPkg)).bytes
    await window.example?.('edited', Array.from(edited))
    const xml = await zipParts(edited.buffer.slice(edited.byteOffset, edited.byteOffset + edited.byteLength))(part)
    const target = Array.from(xml.getElementsByTagNameNS('*', 'p')).find(n => n.textContent.includes('דין שני'))
    const attr = (tag, key) => target?.getElementsByTagNameNS('*', tag)[0]?.getAttribute('w:' + key) ?? null
    return {
      style: attr('pStyle', 'val'),
      tab: attr('tab', 'pos'),
      line: attr('spacing', 'line'),
      rule: attr('spacing', 'lineRule'),
      after: attr('spacing', 'after'),
      before: attr('spacing', 'before'),
      oldLeft: attr('ind', 'left'),
      start: attr('ind', 'start'),
      right: attr('ind', 'right'),
      first: attr('ind', 'firstLine'),
      bookmark: attr('bookmarkStart', 'name'),
      field: attr('fldSimple', 'instr'),
      note: attr('footnoteReference', 'id'),
      color: attr('shd', 'fill')
    }
  }, input)
  console.log('Word preservation', JSON.stringify(result))
  assert.deepEqual(result, {
    style: '5',
    tab: '1100',
    line: '352',
    rule: 'exact',
    after: '220',
    before: '100',
    oldLeft: null,
    start: '720',
    right: '180',
    first: '340',
    bookmark: 'Keep_Me',
    field: ' DATE ',
    note: '1',
    color: 'F3EEE2'
  })
}).catch(e => {
  console.error(e.message.slice(0, 640))
  process.exitCode = 1
})
