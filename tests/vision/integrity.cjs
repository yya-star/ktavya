const run = require('./open.cjs')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
run(async page => {
  const results = await page.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const { saveCurrent } = await import('ky/src/io/fileops/save.js')
    const { sameTarget, reserveTarget } = await import('ky/src/io/fileops/target.js')
    const { makeTab, addTab, switchTab, closeTab } = await import('ky/src/io/fileops/tabs.js')
    const { newDocMeta } = await import('ky/src/doc/model.js')
    const { schema: s } = await import('ky/src/doc/schema.js')
    const result = {}
    function make(title) {
      const target = {
        name: title + '.ktav',
        text: '',
        writes: 0,
        aborted: 0,
        hook: async () => {},
        async getFile() {
          return new File([this.text], this.name)
        },
        async createWritable() {
          let buf = ''
          return {
            write: async blob => {
              buf = await blob.text()
              await this.hook()
            },
            close: async () => {
              this.writes++
              this.text = buf
            },
            abort: async () => {
              this.aborted++
            }
          }
        }
      }
      const doc = s.nodes.doc.create(null, [s.nodes.paragraph.create(null, s.text(title))])
      const tab = makeTab(doc, newDocMeta(title), { handle: target, dirty: true, fileName: target.name })
      tab.lastWritten = ''
      addTab(tab, true, false)
      return { target, tab }
    }
    const a = make('חיבור-א-15826'),
      b = make('חיבור-ב-78615')
    const save = t => saveCurrent(t.tab, { quiet: true })
    const gate = Promise.withResolvers(),
      started = Promise.withResolvers()
    a.target.hook = async () => {
      started.resolve()
      await gate.promise
    }
    switchTab(a.tab)
    const pending = save(a)
    await started.promise
    result.duplicate = (await save(a)) === null
    result.closeDuringWrite = !(await closeTab(a.tab, { force: true }))
    app.view.dispatch(app.view.state.tr.insertText('המשך ', 1))
    switchTab(b.tab)
    const second = await save(b)
    gate.resolve()
    const first = await pending
    result.disjoint =
      first === 'file' &&
      second === 'file' &&
      a.target.text.includes('חיבור-א-15826') &&
      !a.target.text.includes('חיבור-ב-78615') &&
      b.target.text.includes('חיבור-ב-78615') &&
      !b.target.text.includes('חיבור-א-15826')
    result.revision = a.tab.dirty && !b.tab.dirty && !a.target.text.includes('המשך')
    result.retry = (await save(a)) === 'file' && a.target.text.includes('המשך') && !a.tab.dirty
    const c = make('בדיקת התנגשות')
    c.target.text = 'שינוי מחוץ לתוכנה'
    result.externalBefore = (await save(c)) === null && c.target.writes === 0 && c.tab.dirty
    c.target.text = ''
    c.target.hook = async () => {
      throw Object.assign(Error('locked'), { status: 423 })
    }
    result.locked = (await save(c)) === null && c.target.aborted === 1 && c.tab.dirty
    c.target.hook = async () => {
      c.target.text = 'תוכן חיצוני חדש'
    }
    result.externalDuring = (await save(c)) === null && c.target.text === 'תוכן חיצוני חדש' && c.tab.dirty
    const win = p => ({
      disk: true,
      path: p,
      name: p.split(/[\\/]/).at(-1),
      isSameEntry: async other => other.path === p
    })
    const upper = win('C:/Documents/טיוטה.KTAV')
    const lower = win('c:\\documents\\טיוטה.ktav')
    result.alias = (await sameTarget(upper, lower)) === true
    const release = await reserveTarget(upper)
    try {
      const second = await reserveTarget(lower)
      second()
      result.sameFile = false
    } catch {
      result.sameFile = true
    } finally {
      release()
    }
    const again = await reserveTarget(lower)
    again()
    result.independent = (await sameTarget(win('/var/A.ktav'), win('/var/a.ktav'))) === false
    return result
  })
  const data = fs.readFileSync(path.join(__dirname, '../fixtures/wordmode/wordstyles.docx')).toString('base64')
  const word = await page.evaluate(async data => {
    const { app } = await import('ky/src/ctx.js')
    const { openFile } = await import('ky/src/io/fileops.js')
    const { runCommand } = await import('ky/src/commands.js')
    const { writeWordDocx } = await import('ky/src/word/wordmode.js')
    const { zipParts } = await import('ky/src/io/docx.js')
    const bytes = Uint8Array.from(atob(data), c => c.charCodeAt())
    await openFile(new File([bytes], 'original.docx'))
    runCommand('table')
    const output = await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg)
    const doc = await zipParts(
      output.bytes.buffer.slice(output.bytes.byteOffset, output.bytes.byteOffset + output.bytes.byteLength)
    )('word/document.xml')
    const grids = Array.from(doc.getElementsByTagNameNS('*', 'tblGrid'))
    return {
      wordTable:
        grids.length === 2 && grids.some(g => g.children.length === 3) && grids.every(g => !g.textContent.trim())
    }
  }, data)
  const all = { ...results, ...word }
  console.log(JSON.stringify(all))
  assert.deepEqual(
    Object.keys(all).filter(k => !all[k]),
    []
  )
})
