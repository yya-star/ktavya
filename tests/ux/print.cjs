const assert = require('node:assert/strict')
const { buildModules } = require('./build-modules.cjs')

async function run() {
  const { module: load } = await buildModules()
  const { newDocMeta } = await load('doc/model')
  const { schema } = await load('doc/schema')
  const { docState } = await load('ctx/doc')
  const { services } = await load('ctx/services')
  const { userPrefs } = await load('ctx/prefs')
  const { editorHooks } = await load('ctx/editor')
  const { usesWritingPages, previewUsesWritingPages, printCurrent } = await load('ui/pages/printmode')
  const { columnDraft } = await load('ui/dialogs/columns')
  const { EditorState, TextSelection } = global.KYDependencies
  const meta = newDocMeta()
  docState.tab = { meta }
  userPrefs.prefs = { uxPrint: true, colAutoAlign: false }
  services.ui = { printBook: () => 'book' }
  services.leaflet = { print: () => 'leaflet' }
  for (const active of [true, false]) {
    services.pageWrite = { active }
    for (const printLayout of [true, false]) {
      for (const plPaginate of [undefined, 'basic', 'template']) {
        for (const printMode of ['current', 'book']) {
          Object.assign(meta.settings, { printLayout, plPaginate, printMode })
          const writing = printLayout ? !plPaginate : active && printMode === 'current'
          assert.equal(usesWritingPages(), writing)
          userPrefs.prefs.uxPrint = true
          assert.equal(previewUsesWritingPages(), writing)
          if (!writing) assert.equal(printCurrent(), 'book')
          userPrefs.prefs.uxPrint = false
          assert.equal(previewUsesWritingPages(), printLayout && !plPaginate)
          if (!writing) assert.equal(printCurrent(), 'book')
        }
      }
    }
  }
  userPrefs.prefs.uxPrint = true
  Object.assign(meta.settings, { printLayout: true, plPaginate: undefined, printMode: 'current' })
  services.pageWrite.active = true
  for (const kind of ['word', 'leaflet']) {
    meta[kind] = {}
    assert.equal(usesWritingPages(), false)
    assert.equal(previewUsesWritingPages(), false)
    assert.equal(printCurrent(), kind === 'leaflet' ? 'leaflet' : 'book')
    delete meta[kind]
  }

  let saves = 0
  userPrefs.savePrefs = () => saves++
  editorHooks.metaChanged = () => {}
  const para = (id, cols) => schema.nodes.paragraph.create({ id, cols }, schema.text('בדיקה'))
  const doc = schema.nodes.doc.create(null, [para('one', 4), para('two', null)])
  docState.view = {
    state: EditorState.create({ doc }),
    dispatch(tr) {
      this.state = this.state.apply(tr)
    },
    focus() {}
  }
  const original = JSON.stringify(meta)
  const canceled = columnDraft()
  canceled.stage({ scope: 'doc', cols: 3, gap: 8, rule: true })
  canceled.setAutoAlign(true)
  assert.equal(JSON.stringify(meta), original)
  assert.equal(userPrefs.prefs.colAutoAlign, false)
  assert.equal(saves, 0)
  const draft = columnDraft()
  const values = { scope: 'doc', cols: 2, gap: 6, rule: true }
  draft.stage(values)
  Object.assign(values, { scope: 'body', cols: 3, gap: 2, rule: false })
  draft.stage(values)
  draft.setAutoAlign(true)
  const notes = {
    dirty: () => true,
    apply: () => {
      meta.systems[0].pwCols = 3
    }
  }
  for (const invalid of [
    { scope: 'st:missing', cols: 2 },
    { scope: 'sel', cols: 2 },
    { scope: 'body', cols: 12 }
  ]) {
    const errors = []
    const failed = columnDraft(message => errors.push(message))
    failed.stage({ scope: 'doc', cols: 5 })
    failed.stage(invalid)
    failed.setAutoAlign(true)
    assert.equal(failed.commit(notes), false)
    assert.equal(errors.length, 1)
    assert.equal(JSON.stringify(meta), original)
    assert.equal(docState.view.state.doc, doc)
    assert.equal(userPrefs.prefs.colAutoAlign, false)
    assert.equal(saves, 0)
  }
  assert.equal(draft.commit(notes), true)
  assert.equal(meta.layout.body.columns, 2)
  assert.equal(meta.layout.body.colGap, 6)
  assert.equal(meta.layout.body.colRule, true)
  assert.equal(meta.styles.para[meta.settings.defaultStyle || 'body'].cols, 3)
  assert.equal(docState.view.state.doc.firstChild.attrs.cols, 4)
  assert.equal(meta.systems[0].pwCols, 3)
  assert.equal(userPrefs.prefs.colAutoAlign, true)
  assert.equal(saves, 1)
  const view = docState.view
  view.dispatch(view.state.tr.setSelection(TextSelection.create(doc, 2, doc.firstChild.nodeSize + 1)))
  const section = columnDraft()
  section.stage({ scope: 'sel', cols: 2 })
  assert.ok(section.commit({ dirty: () => false }))
  const nodes = []
  view.state.doc.forEach(n => nodes.push(n.type.name))
  assert.deepEqual(nodes, ['section_break', 'paragraph', 'section_break', 'paragraph'])
  console.log('UX print: 24 output combinations, legacy preview, Word, leaflet, draft, columns, notes, selection')
}

run().catch(e => {
  console.error(e)
  process.exitCode = 1
})
