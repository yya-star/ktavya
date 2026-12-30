const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newDocMeta, FORMAT_VERSION } = await import('ky/src/doc/model.js')
const N = S.nodes

const { noteBackspace, graphemeDelete } = await import('ky/src/editor/notes/keys.js')
const { EditorState, TextSelection } = await import('prosemirror-state')
const { idPlugin } = await import('ky/src/editor/plugins.js')
const { services } = await import('ky/src/ctx/services.js')
const { driveStore } = await import('ky/src/io/disk.js')
const { listTargets } = await import('ky/src/doc/targets.js')
await app.file.newDoc('plain')
app.meta.settings.graphemeDelete = true
const para = N.paragraph.create({ id: 'x' }, [S.text('אב'), S.text('ָ', [S.marks.bold.create()]), S.text('֑ג')])
const doc = N.doc.create(null, para)
function remove(pos, cmd) {
  let state = EditorState.create({ doc, selection: TextSelection.create(doc, pos) })
  cmd(state, tr => (state = state.apply(tr)))
  return state.doc.textContent
}
const forward = remove(2, graphemeDelete),
  backward = remove(5, noteBackspace)
let state = EditorState.create({ doc, plugins: [idPlugin] })
state = state.apply(state.tr.insertText('x', 2))
state = state.apply(state.tr.insert(state.doc.content.size, para))
const distinct = state.doc.firstChild.attrs.id !== state.doc.lastChild.attrs.id
const note = (id, c) => N.note.create({ sys: 's1', id }, c)
const nested = N.doc.create(
  null,
  N.heading.create({ id: 'title', level: 1 }, note('outer', note('inside', S.text('מפרש'))))
)
const targets = listTargets(nested, app.meta).map(x => x.id)
const err = new TypeError('secret_file_88')
err.stack = 'privatePath_88'
services.logError(err, 'command privateTitle_88')
const { errorReport } = await import('ky/src/ui/shell/errreport.js')
errorReport()
const diag =
  [...document.querySelectorAll('textarea[readonly]')].find(el => el.value.includes('TypeError'))?.value || ''
let partial = false
try {
  await driveStore.restoreBooks.call(
    {
      putDraft: async d => {
        if (d.docId === 'b') throw Error()
      },
      addVersion: async () => 2
    },
    [
      { draft: { docId: 'a' }, versions: [{}] },
      { draft: { docId: 'b' }, versions: [] }
    ]
  )
} catch (e) {
  partial =
    e.message.includes('1 מתוך 2') && e.message.includes('טיוטות שנשמרו: 1') && e.message.includes('גרסאות שנשמרו: 1')
}
return { forward, backward, distinct, targets, privacy: diag.includes('TypeError') && !diag.includes('_88'), partial }
