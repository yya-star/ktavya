// שמירת Word – כשאי אפשר לקרוא את פרטי הקובץ השמירה האוטומטית לא כותבת; אחרי כתיבה קוראים בחזרה ומשווים בתים
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { saveCurrent } = await import('ky/src/io/fileops/save.js')
const errs = []
const oe = console.error
console.error = (...a) => {
  errs.push(a.join(' '))
  oe(...a)
}
const o = {}
const { blob } = exportDOCX(
  S.nodes.doc.create(null, [S.nodes.paragraph.create({ id: newId() }, S.text('שורה'))]),
  newDocMeta('w'),
  {}
)
await F.openWord(new File([await blob.arrayBuffer()], 'a.docx'))
await w(1000)
const tab = app.tab
o.word = !!tab.meta.word
// קובץ מדומה: statFail – קריאת הפרטים נכשלת; corrupt – אחרי הכתיבה הקובץ מחזיר תוכן אחר
let disk = new Uint8Array([1, 2, 3]),
  writes = 0,
  statFail = false,
  corrupt = false,
  armed = false
const handle = {
  name: 'x.docx',
  getFile: async () => {
    if (statFail) throw new Error('stat')
    const b = corrupt && armed ? new Uint8Array([9, 9]) : disk
    return {
      lastModified: 1,
      size: armed && corrupt ? disk.length : b.length,
      arrayBuffer: async () => b.slice().buffer
    }
  },
  createWritable: async () => ({
    write: async t => {
      disk = new Uint8Array(await new Blob([t]).arrayBuffer())
      writes++
      armed = true
    },
    close: async () => {}
  })
}
tab.handle = handle
tab.fileStamp = { lastModified: 1, size: 3 }
// כמו בפתיחה אמיתית: חתימת התוכן של הקובץ (בלעדיה שמירה אוטומטית לא דורסת)
const { sha256 } = await import('ky/src/io/fileops/content.js')
tab.wordHash = await sha256(disk)
// 1. קריאת הפרטים נכשלת – שמירה אוטומטית לא כותבת
statFail = true
tab.dirty = true
o.statFailStops = (await saveCurrent(tab, { quiet: true })) === null && writes === 0 && tab.dirty === true
// 2. רגיל – נכתב, אומת, מסומן כשמור
statFail = false
o.normalSaves =
  (await saveCurrent(tab, { quiet: true })) === 'file' &&
  writes === 1 &&
  tab.dirty === false &&
  tab.fileStamp?.size === disk.length
// 3. התוכן שנקרא אחרי הכתיבה שונה – לא מסומן כשמור
armed = false
corrupt = true
tab.dirty = true
o.corruptNotSaved = (await saveCurrent(tab, { quiet: true })) === null && writes === 2 && tab.dirty === true
document.querySelectorAll('.toast').forEach(t => t.remove())
o.errs = errs.length ? errs.slice(0, 3).join(' | ') : 0
return o
