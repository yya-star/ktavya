// מסמך Word עם סיסמה לפתיחה: פתיחה של שתי ההצפנות של Word, סיסמה שגויה, שמירה שמשאירה את הסיסמה, טיוטה בלי הסיסמה,
// לשונית ששוחזרה, קביעה, החלפה והסרה, וקובץ פגום או בהצפנה לא מוכרת
const { docState } = await import('ky/src/ctx/doc.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const { runCommand } = await import('ky/src/commands.js')
const F = await import('ky/src/io/fileops.js')
const ST = await import('ky/src/io/storage.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { saveCurrent } = await import('ky/src/io/fileops/save.js')
const { readContent } = await import('ky/src/io/fileops/foreign.js')
const { restoreDraftTab } = await import('ky/src/io/fileops/restore.js')
const { latestDraft } = await import('ky/src/io/fileops/drafts.js')
const { sealedFile, openSealed } = await import('ky/src/io/sealed/read.js')
const { makeWordLock, sealDocx } = await import('ky/src/io/sealed/write.js')
const { writeCompound } = await import('ky/src/io/doc/cfbwrite.js')
const { compoundFile } = await import('ky/src/io/doc/cfb.js')
const { WORD_OFF } = await import('ky/src/word/wordmode/off.js')
const { parseBytes } = await import('ky/src/ui/shell/findfolder.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const until = async test => {
  for (let i = 0; i < 200 && !test(); i++) await w(50)
  return !!test()
}
const o = {}
const PASS = 'אבגד1',
  LOCK = 'הגנה בסיסמה',
  ASK = 'קובץ מוגן בסיסמה'
const fromB64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0))
const disk = { bytes: fromB64(window.SEALED.agile), stamp: 1 }
const handle = {
  name: 'סודי.docx',
  isSameEntry: async x => x === handle,
  getFile: async () => new File([disk.bytes], 'סודי.docx', { lastModified: disk.stamp }),
  createWritable: async () => {
    let next = null
    return {
      write: async blob => (next = new Uint8Array(await blob.arrayBuffer())),
      close: async () => {
        disk.bytes = next
        disk.stamp++
      },
      abort: async () => {}
    }
  }
}
const textOf = doc => doc.textBetween(0, doc.content.size, '|')
/** מה שבקובץ: האם הוא מוצפן, והטקסט שנפתח בסיסמה הזאת */
const inFile = async password => {
  const sealed = sealedFile(disk.bytes),
    plain = sealed ? await openSealed(sealed, password) : disk.bytes
  return [!!sealed, plain && textOf((await readDocx(plain.slice().buffer, { word: true })).doc)]
}
const dlg = title => [...document.querySelectorAll('.dlg')].find(d => d.querySelector('h2').textContent === title)
const fill = async (title, values, label) => {
  if (!(await until(() => dlg(title)))) throw new Error('אין חלון ' + title + JSON.stringify(o))
  const box = dlg(title)
  box.querySelectorAll('input').forEach((x, i) => (x.value = values[i] ?? ''))
  ;[...box.querySelectorAll('.dlg-foot .btn')].find(b => b.textContent === label).click()
  await w(50)
  return box
}
const gone = title => until(() => !dlg(title))
const type = text => docState.view.dispatch(docState.view.state.tr.insertText(text, 1))

// ---------- פתיחה ----------
const before = docState.tabs.length
let opening = F.openFile(await handle.getFile(), handle)
let box = await fill(ASK, ['לא נכון'], 'פתיחה')
o.wrong = [await until(() => /שגויה/.test(box.textContent)), docState.tabs.length - before]
await fill(ASK, [PASS], 'פתיחה')
await opening
const { tab } = docState
o.opened = [textOf(docState.view.state.doc), !!tab.meta.word, tab.locked, tab.dirty, tab.handle === handle]
opening = F.openFile(new File([fromB64(window.SEALED.standard)], 'ישן.docx'))
await fill(ASK, [PASS], 'פתיחה')
await opening
o.standard = [textOf(docState.view.state.doc), docState.tab.locked]
await F.closeTab(docState.tab, { force: true })
opening = F.openFile(await handle.getFile())
await fill(ASK, [], 'ביטול')
await opening
o.cancelled = docState.tabs.length
const reading = readContent(await handle.getFile())
await fill(ASK, [PASS], 'פתיחה')
o.inserted = textOf((await reading).doc)
o.search = (await parseBytes('סודי.docx', disk.bytes)).problem
F.switchTab(tab)

// ---------- שמירה: הסיסמה נשארת, ואינה בטיוטה או בהעדפות ----------
o.allowed = !WORD_OFF.has('doc_password')
type('עוד ')
o.saved = [await saveCurrent(tab), tab.dirty, await inFile(PASS), await inFile('אחר')]
type('ועוד ')
o.again = [await saveCurrent(tab, { quiet: true }), (await inFile(PASS))[1].slice(0, 12)]
const draft = await latestDraft(tab.docId)
const everywhere = JSON.stringify(draft) + JSON.stringify(userPrefs.prefs) + JSON.stringify({ ...localStorage })
o.draft = [draft.locked, everywhere.includes(PASS), 'lock' in draft]
// הנעילה שבזיכרון אינה הסיסמה עצמה
o.memory = JSON.stringify(Object.keys(tab.lock))

// ---------- אחרי הפעלה מחדש ----------
await F.closeTab(tab, { force: true })
const back = restoreDraftTab(tab.docId, draft)
Object.assign(back, { handle, fileName: 'סודי.docx', wordHash: draft.wordHash, fileStamp: draft.fileStamp })
F.addTab(back)
type('אחרי ')
const same = disk.stamp
o.quiet = [await saveCurrent(back, { quiet: true }), disk.stamp === same]
let saving = saveCurrent(back)
await fill(ASK, [PASS], 'פתיחה')
o.restored = [await saving, await inFile(PASS)]

// ---------- החלפה, הסרה וקביעה ----------
runCommand('doc_password')
await fill(LOCK, ['ב', 'ב'], 'החלפת הסיסמה')
await gone(LOCK)
await saveCurrent(back)
o.changed = [await inFile('ב'), (await inFile(PASS))[1]]
runCommand('doc_password')
await fill(LOCK, [], 'הסרת ההגנה')
await gone(LOCK)
await saveCurrent(back)
o.removed = [await inFile(), back.locked]
runCommand('doc_password')
box = await fill(LOCK, [], 'הגנה')
o.empty = [...box.querySelectorAll('[role=alert]')].map(x => x.textContent)
await fill(LOCK, [PASS, PASS], 'הגנה')
await gone(LOCK)
await saveCurrent(back)
o.set = await inFile(PASS)

// ---------- קובץ גדול, קובץ פגום והצפנה שאינה מוכרת ----------
{
  const lock = await makeWordLock(PASS),
    big = new Uint8Array(8000001).map((_, i) => i * 7 + (i >> 9)),
    back = await openSealed(sealedFile(await sealDocx(big, lock)), PASS)
  o.big = back.length === big.length && back.every((x, i) => x === big[i])
  const broken = sealedFile(disk.bytes)
  broken.data[100] ^= 1
  o.broken = await openSealed(broken, PASS).catch(e => e.message)
  const parts = { EncryptionInfo: new Uint8Array(900), תיקייה: { EncryptedPackage: new Uint8Array(5000).fill(3) } }
  const read = compoundFile(writeCompound(parts))
  o.compound = [read('EncryptionInfo').length, read('EncryptedPackage').every(x => x === 3), read('אין')]
  const other = F.openFile(new File([writeCompound(parts)], 'אחר.docx'))
  box = await fill(ASK, [PASS], 'פתיחה')
  await until(() => /לא מכיר/.test(box.textContent))
  o.unknown = box.querySelector('[role=alert]').textContent
  await fill(ASK, [], 'ביטול')
  await other
}
await ST.store.versions(back.docId)
back.dirty = false
userPrefs.prefs.keptDrafts = []
return o
