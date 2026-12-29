/** Regression tests for the existing-Word-file save path. Run against built offline HTML. */
const { chromium } = require('playwright')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')

async function main() {
  const outputDir = process.argv[3]
  if (outputDir) fs.mkdirSync(outputDir, { recursive: true })
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
  const failures = []
  try {
    for (const action of [
      'untouched',
      'page_setup',
      'table_row_before',
      'table_row',
      'table_col_before',
      'table_col',
      'image_top',
      'image_bottom',
      'image_para',
      'combined',
      'sections'
    ]) {
      const page = await browser.newPage()
      if (outputDir) {
        await page.exposeFunction('saveFixture', (pass, bytes) => {
          const file = path.join(outputDir, action + '-' + Number(pass) + '.docx')
          fs.writeFileSync(file, Buffer.from(bytes))
        })
      }
      const errors = []
      page.on('pageerror', e => errors.push(e.message))
      try {
        await page.goto(pathToFileURL(path.resolve(process.argv[2])).href)
        await page.waitForFunction(() => window.__ky?.ready)
        const file = action === 'sections' ? 'vision-sections.docx' : 'wordstyles.docx'
        const data = fs.readFileSync(path.resolve(__dirname, '../fixtures/wordmode', file)).toString('base64')
        const result = await page.evaluate(
          async ({ action, data }) => {
            const { app } = await import('ky/src/ctx.js')
            const { openFile } = await import('ky/src/io/fileops.js')
            const { writeWordDocx } = await import('ky/src/word/wordmode.js')
            const { zipParts, readDocx } = await import('ky/src/io/docx.js')
            const { runCommand } = await import('ky/src/commands.js')
            const { TextSelection } = await import('prosemirror-state')
            const raw = Uint8Array.from(atob(data), c => c.charCodeAt(0))
            async function open(bytes) {
              await openFile(new File([bytes], 'probe.docx'))
              if (!app.meta.word) throw Error('Not a Word document')
            }
            await open(raw)
            async function until(test) {
              const limit = performance.now() + 3000
              while (!test()) {
                if (performance.now() > limit) throw Error('Action did not finish')
                await new Promise(done => requestAnimationFrame(done))
              }
            }
            const v = app.view
            const caption = 'איור 18 & <פרטים>'
            if (action === 'page_setup' || action === 'combined' || action === 'sections') {
              const allowed = runCommand('page_setup')
              if (action === 'sections') {
                if (allowed || document.querySelector('.office-tools')) throw Error('Unsafe section change')
                const { bytes } = await writeWordDocx(v.state.doc, app.meta, app.tab.wordPkg)
                await window.saveFixture?.(1, Array.from(bytes))
                const sections = async data => {
                  const xml = new TextDecoder().decode(
                    await zipParts(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength))(
                      'word/document.xml',
                      true
                    )
                  )
                  const d = new DOMParser().parseFromString(xml, 'application/xml')
                  return Array.from(d.getElementsByTagNameNS('*', 'sectPr'), s => s.outerHTML)
                }
                return { guard: true, before: await sections(raw), after: await sections(bytes) }
              }
              const picker = document.querySelector('.office-tools select')
              picker.value = 'landscape'
              picker.dispatchEvent(new Event('change'))
              document.querySelector('.office-tools .pri').click()
            }
            if (action.startsWith('table_') || action === 'combined') {
              v.state.doc.forEach((node, i) => {
                if (node.type.name === 'table')
                  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, i + 4)))
              })
              if (!runCommand(action === 'combined' ? 'table_col_before' : action))
                throw Error('Table command rejected')
            }
            if (action.startsWith('image_') || action === 'combined') {
              const { ImageView } = await import('ky/src/editor/imageview.js')
              if (action === 'combined') {
                v.dispatch(v.state.tr.setSelection(TextSelection.atStart(v.state.doc)))
              }
              const c = document.createElement('canvas')
              c.width = 100
              c.height = 60
              c.getContext('2d').fillRect(0, 0, 90, 52)
              const blob = await new Promise(done => c.toBlob(done))
              await ImageView.insertFiles(v, [new File([blob], 'test.png', { type: 'image/png' })])
              runCommand('image_caption')
              await until(() => document.querySelector('.dlg input[type=text]'))
              document.querySelector('.dlg input[type=text]').value = caption
              document.querySelector('.dlg .pri').click()
              await until(() => v.state.selection.node?.attrs.caption === caption)
              runCommand('image_anchor_' + (action === 'combined' ? 'top' : action.slice(6)))
              await until(
                () => v.state.selection.node?.attrs.anchor === (action === 'combined' ? 'top' : action.slice(6))
              )
              if (action === 'combined') {
                const pos = v.state.selection.from
                if (!ImageView.setAttrs(v, pos, { cropL: 10, cropT: 5, align: 'left' })) throw Error('Crop failed')
              }
              if (v.state.selection.node?.attrs.caption !== caption) throw Error('Missing caption in editor')
            }
            async function inspect(bytes) {
              const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
              const parts = zipParts(buf)
              const xml = new TextDecoder().decode(await parts('word/document.xml', true))
              const doc = new DOMParser().parseFromString(xml, 'application/xml')
              if (doc.querySelector('parsererror')) throw Error('Invalid XML')
              const all = (root, name) => Array.from(root.getElementsByTagNameNS('*', name))
              const tb = all(doc, 'tbl')[0]
              const cells = all(tb, 'tc')
              const attr = (n, child, attr) => all(n, child)[0]?.getAttribute('w:' + attr) ?? null
              const obj = await readDocx(buf, { word: true })
              let image
              obj.doc.descendants(n => {
                if (n.type.name === 'image') image = n.attrs
              })
              return {
                page: [obj.page?.w, obj.page?.h],
                margins: all(doc, 'pgMar').map(n => n.outerHTML),
                style: attr(tb, 'tblStyle', 'val'),
                rows: all(tb, 'tr').length,
                cols: all(tb, 'gridCol').length,
                cells: cells.length,
                originalCells: cells
                  .filter(n => n.textContent.trim())
                  .map(n => [n.textContent, attr(n, 'tcW', 'w'), attr(n, 'shd', 'fill')]),
                images: parts.names().filter(n => n.startsWith('word/media/') && !n.endsWith('/')).length,
                anchors: all(doc, 'anchor').length,
                anchor: image?.anchor,
                crop: image && [image.cropL, image.cropT, image.align],
                caption: image?.caption,
                captionCount: doc.documentElement.textContent.split(caption).length - 1
              }
            }
            const source = await inspect(raw)
            const passes = []
            for (let pass = 0; pass < 2; pass++) {
              const { bytes } = await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg)
              await window.saveFixture?.(pass + 1, Array.from(bytes))
              passes.push(await inspect(bytes))
              await open(bytes)
              // Re-edit the caption after reopening: no second copy of media.
              if (pass === 0 && action === 'image_bottom') {
                const { ImageView } = await import('ky/src/editor/imageview.js')
                let pos = -1
                app.view.state.doc.forEach((node, i) => {
                  if (node.type.name === 'image') pos = i
                })
                if (!ImageView.setAttrs(app.view, pos, { caption: caption + ' ב' })) throw Error('Reselect failed')
              }
            }
            return { source, passes, caption }
          },
          { action, data }
        )
        assert.deepEqual(errors, [])
        if (action === 'sections') {
          assert.ok(result.guard)
          assert.equal(result.before.length, 2)
          assert.deepEqual(result.after, result.before)
        } else
          for (const saved of result.passes) {
            const { source } = result
            assert.deepEqual(saved.page, action === 'page_setup' || action === 'combined' ? [297, 210] : source.page)
            assert.deepEqual(saved.margins, source.margins)
            assert.deepEqual(saved.originalCells, source.originalCells)
            assert.equal(saved.style, source.style)
            assert.equal(saved.rows, source.rows + Number(action.startsWith('table_row')))
            assert.equal(saved.cols, source.cols + Number(action.startsWith('table_col') || action === 'combined'))
            assert.equal(saved.cells, saved.rows * saved.cols)
            if (action.startsWith('image_') || action === 'combined') {
              assert.equal(saved.images, source.images + 1)
              assert.equal(saved.captionCount, 1)
              if (action === 'combined') assert.deepEqual(saved.crop, [10, 5, 'left'])
              assert.equal(
                saved.caption,
                result.caption + (action === 'image_bottom' && saved === result.passes[1] ? ' ב' : '')
              )
              assert.equal(saved.anchor, action === 'combined' ? 'top' : action.slice(6))
              assert.equal(saved.anchors, source.anchors + Number(action !== 'image_para'))
            }
          }
        console.log('PASS', action, JSON.stringify(result))
      } catch (e) {
        failures.push(action)
        console.error('FAIL', action, e.message.slice(0, 340))
      } finally {
        await page.close()
      }
    }
  } finally {
    await browser.close()
  }
  assert.deepEqual(failures, [])
}
main().catch(e => {
  console.error(e.message)
  process.exitCode = 1
})
