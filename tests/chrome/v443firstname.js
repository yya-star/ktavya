// שמירה ראשונה של חיבור שלא נתנו לו שם: השם נלקח משם הקובץ, בלשונית, בכותרת הדף ובקובץ עצמו, והחיבור נשאר "שמור".
// שם שנכתב ביד, חיבור שכבר יש לו קובץ ושמירה שנכשלה או בוטלה – בלי שינוי
const { app } = await import('ky/src/ctx.js')
const { docState } = await import('ky/src/ctx/doc.js')
const { openFile } = await import('ky/src/io/fileops/open.js')
const { saveCurrent } = await import('ky/src/io/fileops/save.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const F = app.file,
  o = {}
const written = {}
let next = 'א.ktav',
  fail = false
const file = name => {
  const handle = {
    kind: 'file',
    name,
    isSameEntry: async h => h === handle,
    getFile: async () => new File([written[name] || ''], name),
    createWritable: async () => {
      if (fail) throw new Error('הדיסק מלא')
      let data = ''
      return {
        write: async d => (data = d instanceof Blob ? await d.text() : d),
        close: async () => (written[name] = data),
        abort: async () => {}
      }
    },
    queryPermission: async () => 'granted',
    requestPermission: async () => 'granted'
  }
  return handle
}
window.showSaveFilePicker = async () => {
  if (!next) throw new DOMException('', 'AbortError')
  return file(next)
}
const now = () => ({
  title: docState.tab.meta.title,
  tab: document.querySelector('.doctab.active .dt-title').textContent,
  window: document.title.replace(/ ·.*/, ''),
  dirty: docState.tab.dirty,
  file: docState.tab.fileName && JSON.parse(written[docState.tab.fileName]).meta.title
})
const type = text => docState.view.dispatch(docState.view.state.tr.insertText(text, 1))
const fresh = async () => {
  await F.newDoc()
  await wait(200)
  type('ענן קשת ')
}
await fresh()
docState.meta.layout.page.header = true
docState.meta.layout.page.headerText = 'title'
next = ''
await saveCurrent(docState.tab)
o.cancelled = now()
next = 'נחל סלע.ktav'
fail = true
await saveCurrent(docState.tab)
o.failed = now()
fail = false
await saveCurrent(docState.tab)
await wait(900)
o.first = now()
o.head = [...document.querySelectorAll('.pw-head')].map(e => e.textContent)
// מכאן השם קבוע, גם בשמירה בשם אחר
type('שמש ')
next = 'גשם.ktav'
await saveCurrent(docState.tab, { as: true })
o.again = now()
// שם שנכתב ביד
await fresh()
docState.tab.meta.title = 'שם משלי'
next = 'קובץ.ktav'
await saveCurrent(docState.tab)
o.own = now()
// נשמר בשם המוצע
await fresh()
next = 'חיבור חדש.ktav'
await saveCurrent(docState.tab)
o.same = now()
// חיבור קיים בשם הזה, שנפתח מקובץ בלי קישור אליו
const text = written['חיבור חדש.ktav']
await openFile(new File([text], 'ישן.ktav'))
await wait(300)
o.opened = docState.tab.meta.title
next = 'עותק.ktav'
await saveCurrent(docState.tab)
o.existing = now()
o.errors = app.errors.map(e => String(e.message || e))
return o
