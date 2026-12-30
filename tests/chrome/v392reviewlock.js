// הגנה בסיסמה: הקובץ מוצפן בשמירה ונפתח רק עם הסיסמה, גרסאות נשמרות גלויות, לשונית ששוחזרה מטיוטה לא דורסת את הקובץ
// בלי הצפנה, הסרת ההגנה, וקובץ פגום
const { docState } = await import('ky/src/ctx/doc.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const { runCommand } = await import('ky/src/commands.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const ST = await import('ky/src/io/storage.js')
const L = await import('ky/src/io/filelock.js')
const { saveCurrent } = await import('ky/src/io/fileops/save.js')
const { restoreDraftTab } = await import('ky/src/io/fileops/restore.js')
const { latestDraft } = await import('ky/src/io/fileops/drafts.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const store = { text: '', stamp: 1 }
const handle = {
  name: 'סודי.ktav',
  isSameEntry: async x => x === handle,
  getFile: async () => new File([store.text], 'סודי.ktav', { lastModified: store.stamp }),
  createWritable: async () => {
    let next = ''
    return {
      write: async blob => (next = await blob.text()),
      close: async () => {
        store.text = next
        store.stamp++
      },
      abort: async () => {}
    }
  }
}
const doc = text => S.nodes.doc.create(null, [S.nodes.paragraph.create({ id: newId() }, S.text(text))])
F.addTab(F.makeTab(doc('תוכן סודי'), M.newDocMeta('סודי'), { handle, fileName: 'סודי.ktav', dirty: true }))
await w(300)
docState.tab.lastWritten = '' // הקובץ ריק, כמו שהוא היה בפתיחה
const until = async test => {
  for (let i = 0; i < 100 && !test(); i++) await w(50)
  return !!test()
}
const dlg = title => [...document.querySelectorAll('.dlg')].find(d => d.querySelector('h2').textContent === title)
const fill = async (title, values, label) => {
  if (!(await until(() => dlg(title)))) throw new Error('אין חלון ' + title + JSON.stringify(o))
  const box = dlg(title)
  box.querySelectorAll('input').forEach((x, i) => (x.value = values[i] ?? ''))
  ;[...box.querySelectorAll('.dlg-foot .btn')].find(b => b.textContent === label).click()
  await w(100)
  return box
}
const LOCK = 'הגנה בסיסמה',
  ASK = 'קובץ מוגן בסיסמה'

// ---------- קביעה ושמירה ----------
runCommand('doc_password')
let box = await fill(LOCK, ['אבגד1', 'אחר'], 'הגנה')
o.mismatch = [...box.querySelectorAll('[role=alert]')].map(x => x.textContent)
await fill(LOCK, ['אבגד1', 'אבגד1'], 'הגנה')
await until(() => !dlg(LOCK))
o.saved = await saveCurrent(docState.tab)
o.file = [!!L.lockedFile(store.text), store.text.includes('תוכן סודי'), docState.tab.dirty]
docState.view.dispatch(docState.view.state.tr.insertText('עוד ', 1))
o.again = [await saveCurrent(docState.tab), !!L.lockedFile(store.text)]
const id = docState.tab.docId
await w(200)
o.versions = (await ST.store.versions(id)).map(v => JSON.parse(v.json).format)
o.oldError = (() => {
  try {
    ST.parseFile(store.text)
  } catch (e) {
    return e.message
  }
})()

// ---------- פתיחה ----------
const draft = await latestDraft(id)
o.draft = [draft.locked, draft.json.includes('אבגד1')]
await F.closeTab(docState.tab, { force: true })
const opening = F.openFile(await handle.getFile(), handle)
box = await fill(ASK, ['לא נכון'], 'פתיחה')
o.wrong = (await until(() => /שגויה/.test(box.textContent))) && !!dlg(ASK)
await fill(ASK, ['אבגד1'], 'פתיחה')
await opening
o.opened = [docState.view.state.doc.textContent, docState.tab.locked, docState.tab.dirty]
const cancelled = F.openFile(new File([store.text], 'אחר.ktav'))
await fill(ASK, [], 'ביטול')
await cancelled
o.cancelled = docState.tabs.filter(t => t.locked).length

// ---------- אחרי הפעלה מחדש ----------
const last = await latestDraft(id)
await F.closeTab(docState.tab, { force: true })
const tab = restoreDraftTab(id, last)
Object.assign(tab, { handle, fileName: 'סודי.ktav', textSig: last.textSig })
F.addTab(tab)
docState.view.dispatch(docState.view.state.tr.insertText('אחרי ', 1))
o.quiet = [
  await saveCurrent(tab, { quiet: true }),
  !!L.lockedFile(store.text),
  document.querySelector('.alert-bar').textContent.slice(1, 25)
]
const saving = saveCurrent(tab)
await fill(ASK, ['אבגד1'], 'פתיחה')
o.restored = [await saving, !!L.lockedFile(store.text)]
o.content = ST.parseFile((await L.openLocked(L.lockedFile(store.text), 'אבגד1')).text).doc.textContent

// ---------- קובץ פגום, והסרת ההגנה ----------
{
  const broken = L.lockedFile(store.text)
  broken.data = broken.data.slice(0, 40) + (broken.data[40] === 'A' ? 'B' : 'A') + broken.data.slice(41)
  o.broken = await L.openLocked(broken, 'אבגד1')
}
runCommand('doc_password')
await fill(LOCK, [], 'הסרת ההגנה')
o.removed = [await saveCurrent(tab), !!L.lockedFile(store.text), ST.parseFile(store.text).doc.textContent]
userPrefs.prefs.keptDrafts = []
return o
