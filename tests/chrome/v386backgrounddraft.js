const { app } = await import('ky/src/ctx.js')
const { TitleBar } = await import('ky/src/ui/shell/titlebar.js')
const { saveDraft, latestDraft, draftTiming } = await import('ky/src/io/fileops/drafts.js')
draftTiming.pause = 1200 // במקום חצי דקה
const { store } = await import('ky/src/io/storage.js')
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
await app.file.newDoc('plain')
const first = app.tab
await app.file.newDoc('plain')
const second = app.tab
await Promise.all([saveDraft(first), saveDraft(second)])
const rev = second.revision
const put = store.putDraft
let release
const gate = new Promise(r => (release = r))
let writes = 0
try {
  store.putDraft = async rec => {
    if (rec.docId === first.docId && ++writes === 1) await gate
    return put.call(store, rec)
  }
  const pending = saveDraft(first)
  const changing = TitleBar.prototype.renameTab.call({ renderTabs() {}, renderSave() {} }, first)
  const input = document.querySelector('.dlg-back input[type=text]')
  input.value = 'שינוי ברקע'
  input.closest('.dlg-back').querySelector('.pri').click()
  await changing
  const marked = first.dirty && first.draftDirty && second.revision === rev && second === app.tab
  const v = app.view
  v.dispatch(v.state.tr.insertText('עריכה פעילה', 1))
  await wait(1800)
  const independent = (await latestDraft(second.docId)).json.includes('עריכה פעילה') && writes === 1
  release()
  await pending
  for (let n = 0; n < 60 && first.draftDirty; n++) await wait(50)
  const stored = JSON.parse((await latestDraft(first.docId)).json).meta.title === 'שינוי ברקע'
  return { marked, independent, stored, writes }
} finally {
  release()
  store.putDraft = put
}
