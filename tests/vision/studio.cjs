// Regression of the new presentation against release 15's command inventory.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const run = require('./open.cjs')
const base = require('../../docs/team/ui16/Roshem-Command-Inventory-15.json')
run(async p => {
  const dir = process.argv[3]
  if (dir) fs.mkdirSync(dir, { recursive: true })
  const snapshot = () => p.evaluate(() => JSON.stringify([__ky.view.state.doc.toJSON(), __ky.meta]))
  const initial = await snapshot()
  const audit = await p.evaluate(async () => {
    const { commands } = await import('ky/src/commands.js')
    const { RIBBON } = await import('ky/src/ui/shell/ribbon/tabs.js')
    const C = await import('ky/src/ui/shell/ribbon/custom.js')
    const profile = __ky.prefs
    const inventory = () =>
      C.effectiveTabs().map(t => ({
        id: t.id,
        groups: t.groups.map(g => g.id)
      }))
    profile.ribbonArrangement = 'studio'
    const studio = inventory()
    profile.ribbonArrangement = 'previous'
    const previous = inventory()
    const raw = RIBBON.map(t => ({ id: t.id, groups: t.groups.map(g => ({ id: g.id, items: g.items })) }))
    // Preserve explicitly placed groups and a customized heading tab in both arrangements.
    const cu = C.custom()
    cu.tabs.headings = { name: 'כותרות שלי' }
    cu.groups.l_tpl = { name: 'תבניות שלי', tab: 'layout' }
    cu.tabOrder = ['home', 'file', 'layout', 'headings', 'torah']
    profile.ribbon.hidden.push('mark_hidden')
    const prefsBefore = JSON.stringify([cu, profile.ribbon])
    profile.ribbonArrangement = 'studio'
    const personal = inventory()
    profile.ribbonArrangement = 'previous'
    const personalPrevious = inventory()
    const unchanged = prefsBefore === JSON.stringify([cu, profile.ribbon])
    delete profile.ribbonCustom
    profile.ribbon.hidden = []
    profile.ribbonArrangement = 'studio'
    profile.ribbonTab = 'home'
    __ky.emit('ribbon')
    return {
      ids: [...Map.prototype.values.call(commands)].map(c => c.id).sort(),
      live: [...commands.values()].map(c => c.id).sort(),
      studio,
      previous,
      personal,
      personalPrevious,
      unchanged,
      raw
    }
  })
  assert.deepEqual(audit.ids, base.commands.map(c => c.id).sort())
  const allGroups = tabs => tabs.flatMap(t => t.groups).sort()
  const oldGroups = base.tabs.flatMap(t => t.groups.map(g => g.id)).sort()
  assert.deepEqual(allGroups(audit.studio), oldGroups)
  assert.deepEqual(allGroups(audit.previous), oldGroups)
  assert.equal(
    audit.studio.some(t => t.id === 'headings'),
    false
  )
  assert.equal(audit.studio.find(t => t.id === 'torah').groups.includes('l_tpl'), true)
  assert.equal(audit.studio.find(t => t.id === 'torah').groups.includes('hd_lv'), true)
  assert.equal(audit.previous.find(t => t.id === 'layout').groups.includes('l_tpl'), true)
  assert.equal(audit.personal.find(t => t.id === 'layout').groups.includes('l_tpl'), true)
  assert.equal(audit.personal.find(t => t.id === 'headings').groups.includes('hd_lv'), true)
  assert.equal(audit.personalPrevious.find(t => t.id === 'headings').groups.includes('hd_lv'), true)
  assert.equal(audit.unchanged, true)
  let oldItems = 0
  for (const t of base.tabs)
    for (const g of t.groups) {
      const current = audit.raw.flatMap(t => t.groups).find(x => x.id === g.id)
      for (const item of g.items) {
        if (typeof item === 'string') assert.ok(current.items.includes(item), g.id + ' ' + item)
        else {
          const same = current.items.find(i => typeof i === 'object' && (i.mid || i.menu) === (item.mid || item.menu))
          assert.ok(same, g.id + ' ' + item.menu)
          for (const id of item.items) assert.ok(same.items.includes(id), g.id + ' ' + id)
        }
        oldItems++
      }
    }
  assert.equal(await snapshot(), initial)
  // Complete searchable command list, including items with no ribbon path.
  await p.locator('.va-map').click()
  await p.locator('[data-section="all-commands"]').click()
  const list = await p.locator('.va-grid [data-action]').evaluateAll(es => es.map(e => e.dataset.action).sort())
  assert.deepEqual(list, audit.live)
  if (dir) await p.screenshot({ path: path.join(dir, 'all-commands.png') })
  await p.keyboard.press('Escape')
  // New contextual window exposes real table actions, and restores the regular tab.
  await p.evaluate(async () => {
    const M = await import('ky/src/doc/model.js'),
      F = await import('ky/src/io/fileops.js')
    const { schema: S } = await import('ky/src/doc/schema.js')
    const { TextSelection } = await import('prosemirror-state')
    const para = S.nodes.paragraph.create(null, S.text('בדיקה'))
    const row = S.nodes.table_row.create(null, S.nodes.table_cell.create(null, para))
    const table = S.nodes.table.create(null, row)
    F.addTab(F.makeTab(S.nodes.doc.create(null, [table, para]), M.newDocMeta('הקשר')))
    const v = __ky.view
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 4)))
    v.focus()
  })
  await p.locator('.va-context[data-kind=table]').click()
  await p.locator('.ribbon.studio-context').waitFor()
  assert.equal(await p.locator('.ribbon [data-cmd=table_row]').count(), 1)
  const before = await p.evaluate(() => __ky.view.state.doc.firstChild.childCount)
  if (dir) await p.screenshot({ path: path.join(dir, 'table-context.png') })
  await p.locator('.ribbon [data-cmd=table_row]').click()
  assert.equal(await p.evaluate(() => __ky.view.state.doc.firstChild.childCount), before + 1)
  await p.evaluate(async () => {
    const { TextSelection } = await import('prosemirror-state')
    const v = __ky.view
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, v.state.doc.content.size - 1)))
    v.focus()
  })
  await p.waitForFunction(() => !document.querySelector('.ribbon').classList.contains('studio-context'))
  await p.evaluate(() => {
    __ky.prefs.ribbonArrangement = 'previous'
    __ky.emit('ribbon')
  })
  assert.equal(await p.locator('body.ribbon-studio').count(), 0)
  assert.equal(await p.locator('[data-tab=headings]').count(), 1)
  await p.evaluate(() => {
    __ky.prefs.ribbonArrangement = 'studio'
    __ky.prefs.ribbonTab = 'home'
    __ky.emit('ribbon')
  })
  assert.equal(await p.locator('body.ribbon-studio').count(), 1)
  if (dir) await p.screenshot({ path: path.join(dir, 'home-studio.png') })
  console.log(
    'PASS',
    audit.ids.length,
    'registered commands preserved;',
    oldGroups.length,
    'original groups;',
    oldItems,
    'original item tokens; complete map, customizations, switch, contextual table action'
  )
}).catch(e => {
  console.error(e)
  process.exitCode = 1
})
