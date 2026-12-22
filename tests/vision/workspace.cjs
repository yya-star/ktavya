// Public actions in the offline editor. The test only uses a temporary browser profile.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { pathToFileURL } = require('node:url')
const path = require('node:path')

async function main() {
  const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
  try {
    const page = await b.newPage({ viewport: { width: 1400, height: 1000 } })
    page.setDefaultTimeout(12000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(pathToFileURL(path.resolve(process.argv[2])).href)
    await page.waitForFunction(() => window.__ky?.ready)
    const result = await page.evaluate(async () => {
      const { app: a } = await import('ky/src/ctx.js')
      const c = await import('ky/src/ui/shell/ribbon/custom.js')
      const { commands } = await import('ky/src/commands.js')
      const { events } = await import('ky/src/ctx/events.js')
      const home = () => c.visibleTabs().find(t => t.id === 'home').groups
      const tokens = () => home().flatMap(g => g.items.map(i => (typeof i === 'string' ? i.split(':')[0] : i.mid)))
      const defaults = tokens().filter(t => t !== '|')
      const exported = structuredClone(c.exportData())
      const old = structuredClone(exported)
      for (const [id, moved] of [
        ['h_font', ['format_painter:lbl', 'fixed_format:lbl']],
        ['h_para', ['m:h_para/רשימה', 'm:h_para/העברת פסקה', 'format_by_type:lbl']]
      ]) {
        const items = [...c.groupTokens(id), ...moved]
        old.ribbonCustom.groups[id] = { name: 'אישי ' + id, base: [...items], items }
      }
      old.ribbon.hidden = ['mark_sub']
      c.importData(old)
      const renamed = home()
        .filter(g => g.name.startsWith('אישי'))
        .map(g => g.id)
      const first = JSON.stringify(home())
      c.importData(old)
      const idempotent = first === JSON.stringify(home())
      const moved = ['format_painter', 'fixed_format', 'h_para/רשימה', 'h_para/העברת פסקה', 'format_by_type']
      const duplicates = moved.filter(id => tokens().filter(t => t === id).length !== 1)
      const hidden = a.prefs.ribbon.hidden.includes('mark_sub')
      const edited = c.touchGroup('h_font')
      const notStale = edited.items.every(i => !i.startsWith('format_painter'))
      edited.items.push('format_painter:lbl')
      const userEdited = structuredClone(c.exportData())
      c.importData(userEdited)
      const intentional = tokens().filter(x => x === 'format_painter').length
      const good = JSON.stringify(c.exportData())
      const broken = structuredClone(userEdited)
      broken.ribbonCustom.groups.h_font.items = [23]
      let rejected = false
      try {
        c.importData(broken)
      } catch {
        rejected = true
      }
      const preserved = good === JSON.stringify(c.exportData())
      c.importData(exported)
      const missing = []
      for (const t of c.effectiveTabs())
        for (const g of t.groups)
          for (const i of g.items) {
            for (const id of typeof i === 'string' ? [i.split(':')[0]] : i.items)
              if (!id.startsWith('@') && !['|', '-'].includes(id) && !commands.raw(id)) missing.push(id)
          }
      let hits = 0
      const off = events.on('vision-test', () => hits++)
      events.emit('vision-test')
      off()
      off()
      events.emit('vision-test')
      return {
        missing,
        duplicates,
        renamed,
        notStale,
        idempotent,
        hidden,
        intentional,
        rejected,
        preserved,
        hits,
        defaults: defaults.length
      }
    })
    console.log('ribbon', JSON.stringify(result))
    assert.deepEqual(result.missing, [])
    assert.deepEqual(result.duplicates, [])
    assert.deepEqual(result.renamed.sort(), ['h_font', 'h_para'])
    assert.ok(result.idempotent && result.notStale && result.hidden && result.preserved && result.rejected)
    assert.equal(result.intentional, 2)
    assert.equal(result.hits, 1)
    const font = await page.evaluate(async () => {
      const f = await import('ky/src/doc/fonts.js')
      const s = f.fontSelect({ empty: 'בחירה', current: 'גופן חסר' })
      document.body.append(s)
      window.queryLocalFonts = async () => [{ family: 'בדיקה עברית' }, { family: 'בדיקה עברית' }]
      await f.queryLocal()
      const opt = () => Array.from(s.options).map(e => e.value)
      const selected = s.value
      const count = opt().filter(x => x === 'בדיקה עברית').length
      s.value = 'בדיקה עברית'
      window.queryLocalFonts = async () => {
        throw new DOMException('Denied', 'NotAllowedError')
      }
      let denied = false
      try {
        await f.queryLocal()
      } catch (e) {
        denied = e.name === 'NotAllowedError'
      }
      const preserved = s.value
      s.remove()
      return { selected, count, denied, preserved }
    })
    console.log('fonts', JSON.stringify(font))
    assert.deepEqual(font, { selected: 'גופן חסר', count: 1, denied: true, preserved: 'בדיקה עברית' })
    for (const lab of [false, true]) {
      await page.evaluate(async lab => {
        const a = window.__ky
        a.prefs.lookLab = lab
        a.instance.constructor.applyTheme()
        const c = await import('ky/src/commands.js')
        c.runCommand('style_manager')
      }, lab)
      await page.locator('.dlg.style-manager .dlg-x').click()
      await page.evaluate(() => window.__ky.ui.settings('layout'))
      await page.locator('.dlg.settings .sec-list').waitFor({ state: 'attached' })
      await page.locator('.dlg.settings .dlg-x').click()
      console.log('PASS style and section controls', lab)
    }
    assert.deepEqual(errors, [])
  } finally {
    await b.close()
  }
}
main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
