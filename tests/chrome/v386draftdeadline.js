const { app } = await import('ky/src/ctx.js')
const { store } = await import('ky/src/io/storage.js')
const { latestDraft, draftTiming } = await import('ky/src/io/fileops/drafts.js')
// זמנים קצרים במקום חצי דקה ועשר דקות
Object.assign(draftTiming, { pause: 1200, minute: 350 })
await app.file.newDoc('plain')
const wait = ms => new Promise(r => setTimeout(r, ms))
await wait(600)
const v = app.view
const type = t => v.dispatch(v.state.tr.insertText(t, 1))
type('base')
await wait(2000)
const id = app.tab.docId
const count = async () => {
  const d = await latestDraft(id)
  return d ? { base: d.json.includes('base'), chars: d.json.split('קָ').length - 1 } : null
}
const base = await count()
for (let i = 0; i < 32; i++) {
  type('קָ')
  await wait(200)
}
const mid = await count()
await wait(2200)

const after = await count()
return { before: base.chars, savedDuringTyping: mid.base && mid.chars > 0, after: after.chars }
