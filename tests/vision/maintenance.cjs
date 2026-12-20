// Regressions found while separating search, template storage and ribbon navigation.
const assert = require('node:assert/strict')
require('./open.cjs')(async page => {
  const results = await page.evaluate(async () => {
    const { schema } = await import('ky/src/doc/schema.js')
    const { FindBar, search } = await import('ky/src/ui/shell/find.js')
    const { docState } = await import('ky/src/ctx/doc.js')
    const { userPrefs } = await import('ky/src/ctx/prefs.js')
    const { ls } = await import('ky/src/io/disk.js')
    const { userTemplates } = await import('ky/src/io/fileops/templates.js')
    const { store } = await import('ky/src/io/storage.js')
    const doc = schema.nodes.doc.create(null, schema.nodes.paragraph.create(null, schema.text('שָׁלוֹם')))
    const meta = { settings: { defaultStyle: 'alternate' } }
    const options = { nikud: true, fmt: { para: 'alternate' } }
    const hits = search(doc, 'שלום', options, meta)
    const formatOnly = search(doc, '', options, meta).length
    const other = search(doc, 'שלום', options, { settings: { defaultStyle: 'body' } }).length
    const orig = store.allDrafts
    const mock = {
      q: { value: 'שלום' },
      o: options,
      scope: 'all',
      multiToken: 0,
      count: {},
      res: document.createElement('div'),
      mark() {}
    }
    try {
      store.allDrafts = async () => [
        {
          docId: 'draft14',
          json: JSON.stringify({
            format: 'ktav-yad',
            version: 1,
            docId: 'draft14',
            doc: doc.toJSON(),
            meta: {
              ...structuredClone(docState.meta),
              title: 'טיוטה',
              settings: { ...docState.meta.settings, defaultStyle: 'alternate' },
              styles: { ...docState.meta.styles, para: { ...docState.meta.styles.para, alternate: { name: 'חלופי' } } }
            }
          })
        }
      ]
      await FindBar.prototype.searchMany.call(mock)
    } finally {
      store.allDrafts = orig
    }
    const oldSet = ls.setItem,
      oldSave = userPrefs.savePrefs
    const old = [{ id: 'legacy', name: 'תבנית', meta: {} }]
    let saves = 0
    userPrefs.prefs.userTemplates = old
    userPrefs.savePrefs = () => saves++
    ls.setItem = (key, value) => {
      if (key === 'ktav-studio-templates') throw Error('quota')
      oldSet(key, value)
    }
    let first
    try {
      first = userTemplates().map(t => t.id)
    } finally {
      ls.setItem = oldSet
    }
    const retained = userPrefs.prefs.userTemplates.length
    const second = userTemplates().map(t => t.id)
    userPrefs.savePrefs = oldSave
    return {
      hits: hits.map(x => x.match),
      formatOnly,
      other,
      draft: mock.multi.some(g => g.docId === 'draft14'),
      first,
      retained,
      second,
      saves,
      stored: JSON.parse(ls.getItem('ktav-studio-templates') || '[]').map(t => t.id)
    }
  })
  const positions = await page.evaluate(async () => {
    const { blockPosition } = await import('ky/src/ui/pages/blockPosition.js')
    const { schema: s } = await import('ky/src/doc/schema.js')
    const para = s.nodes.paragraph.create({ id: 'section' }, [
      s.text('אב'),
      s.nodes.hard_break.create(),
      s.text('גדה'),
      s.text('וז', [s.marks.bold.create()])
    ])
    const doc = s.nodes.doc.create(null, para)
    const pos = (off, start = 0, fallback = 'start') => blockPosition(doc, 'section', off, start, fallback)
    return [
      pos(0),
      pos(3),
      pos(1, 4),
      pos(3, 4),
      pos(100),
      pos(100, 0, 'end'),
      blockPosition(doc, 'missing', 0, 0, 'end')
    ]
  })
  assert.deepEqual(
    positions,
    [1, 5, 6, 8, 1, 9, null].map(cursor => (cursor === null ? null : { block: 0, cursor }))
  )
  console.log('PASS block offsets, styled text, line breaks, split fragments, both overflow modes and missing IDs')
  const ribbon = []
  for (const width of [779, 780]) {
    await page.setViewportSize({ width, height: 850 })
    await page.waitForTimeout(250)
    ribbon.push(
      await page.evaluate(async () => {
        const { visibleTabs } = await import('ky/src/ui/shell/ribbon/custom.js')
        const { atlas } = await import('ky/src/ui/shell/ribbon/toolMap.js')
        const { commandPaths } = await import('ky/src/ui/shell/ribbon/paths.js')
        const p = __ky.prefs
        p.noteStrip = 'top'
        p.ribbonTab = 'home'
        p.ribbon.order.home = ['h_para', 'h_font']
        p.ribbon.hidden = ['list_alpha']
        __ky.emit('ribbon')
        const tabs = visibleTabs(),
          before = JSON.stringify(tabs)
        const paths = commandPaths(tabs, p)
        atlas(tabs, 'home', p, () => {})
        const grid = document.querySelector('.va-grid')
        const result = {
          notes: !!document.querySelector('.ribbon [data-g=h_notes]'),
          listed: [...grid.querySelectorAll('.va-reveal')].some(x => x.textContent.startsWith('ביאורים')),
          first: grid.querySelector('.va-reveal').textContent.trim().split(' ')[0],
          numbering: !!grid.querySelector('[data-action=list_hebg]'),
          hidden: !!grid.querySelector('[data-action=list_alpha]') || paths.has('list_alpha'),
          unchanged: before === JSON.stringify(tabs)
        }
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        return result
      })
    )
    await page.keyboard.press('Escape')
  }
  console.log(JSON.stringify({ results, ribbon }))
  assert.deepEqual(results, {
    hits: ['שָׁלוֹם'],
    formatOnly: 1,
    other: 0,
    draft: true,
    first: ['legacy'],
    retained: 1,
    second: ['legacy'],
    saves: 1,
    stored: ['legacy']
  })
  for (const [i, r] of ribbon.entries())
    assert.deepEqual(r, {
      notes: i === 0,
      listed: i === 0,
      first: 'פסקה',
      numbering: true,
      hidden: false,
      unchanged: true
    })
  console.log('PASS search by document style, template migration retry, ribbon and tool map consistency at 779/780px')
})
