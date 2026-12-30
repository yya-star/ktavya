const { app } = await import('ky/src/ctx.js')
const { openPalette } = await import('ky/src/ui/shell/palette.js')
const { special } = await import('ky/src/ui/shell/ribbon/special.js')
const { settingsDialog, settingsRollback } = await import('ky/src/ui/dialogs/settings.js')
const { serializeTab, parseFile } = await import('ky/src/io/storage.js')
const wait = () => new Promise(r => setTimeout(r, 140))
const o = {}
openPalette()
await wait()
const input = document.querySelector('.palette input')
o.first = ['גודל עמוד', 'גודל דף', 'מידות דף', 'רוחב וגובה'].map(q => {
  input.value = q
  input.dispatchEvent(new Event('input'))
  return document.querySelector('.pl-item.hl')?.dataset.result
})
input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
await wait()
const page = () => app.meta.layout.page
const custom = async s => {
  s.value = '…'
  s.dispatchEvent(new Event('change'))
  await wait()
  return document.querySelector('.page-size-preview')?.closest('.dlg')
}
const apply = async (dialog, width, height) => {
  // בחלון הגדרת העמוד הרוחב והגובה בלשונית "נייר"; בהגדרות – חלון קטן שיש בו רק הם
  const own = dialog.querySelectorAll('input[data-k]'),
    [w, h] = own.length ? own : dialog.querySelectorAll('input[type=number]')
  w.value = width
  w.dispatchEvent(new Event('input'))
  h.value = height
  h.dispatchEvent(new Event('input'))
  dialog.querySelector('.dlg-foot .pri').click()
  await wait()
}
const ribbon = special('pagesize').querySelector('select')
o.custom = ribbon.lastElementChild.value === '…'
if (!o.custom) return o
const old = page().w
const d = await custom(ribbon)
o.selectionRestored = ribbon.value === page().size
await apply(d, 40, 40)
o.rejected = d.isConnected && page().w === old
await apply(d, 169, 238)
const saved = parseFile(JSON.stringify(serializeTab(app.tab, app.view.state))).meta.layout.page
o.size = [saved.w, saved.h]
settingsDialog('common')
await wait()
const settings = document.querySelector('.dlg.settings')
const picker = [...settings.querySelectorAll('select')].find(
  s => s.lastElementChild?.textContent === 'גודל מותאם אישית…'
)
await apply(await custom(picker), 178, 249)
o.live = [page().w, page().h]
const undo = [...settings.querySelectorAll('.dlg-foot button')].find(b => b.textContent.includes('ביטול כל'))
undo.click()
await wait()
o.reverted = [page().w, page().h]
const wordMeta = { word: { canResizePage: true }, layout: { page: { w: 170, h: 240 } } }
const cancel = settingsRollback(wordMeta, true)
wordMeta.word.resizePage = true
wordMeta.layout.page.w = 150
cancel()
o.wordCancel = !Object.hasOwn(wordMeta.word, 'resizePage') && wordMeta.layout.page.w === 170
o.errors = app.errors.length
return o
