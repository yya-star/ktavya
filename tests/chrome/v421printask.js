// אזהרה לפני הדפסה של מסמך Word שיש בו פריט שלא מוצג: בכל דרכי ההדפסה, רק כשהוא בעמודים שמודפסים, ולא כשהכול מוצג
const { docState } = await import('ky/src/ctx/doc.js')
const { services } = await import('ky/src/ctx/services.js')
const { runCommand } = await import('ky/src/commands.js')
const F = await import('ky/src/io/fileops.js')
const { events } = await import('ky/src/ctx/events.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { TextSelection } = await import('prosemirror-state')
const w = ms => new Promise(r => setTimeout(r, ms))
const until = async test => {
  for (let i = 0; i < 200 && !test(); i++) await w(50)
  return test()
}
let printed = 0,
  marked = []
window.print = () => {
  printed++
  // העמודים שבהם הציור חסר: בדפי הכתיבה הציון שם ומוסתר, ובעמודים לפי תבנית במקומו תו בלי ציור
  marked = [...document.getElementById('print-root').children]
    .filter(n => n.tagName !== 'STYLE')
    .flatMap((n, i) => (/תמונה או אובייקט|\u2063/.test(n.textContent.replace(/\s+/g, ' ')) ? [i + 1] : []))
  window.dispatchEvent(new Event('afterprint'))
}
const ask = () => [...document.querySelectorAll('.dlg')].find(d => d.getAttribute('aria-label') === 'לפני ההדפסה')
const press = (root, label) => [...root.querySelectorAll('.btn')].find(b => b.textContent === label).click()
// מה נשאל, והאם הודפס אחרי התשובה
const through = async (start, answer = 'להדפיס בכל זאת') => {
  printed = 0
  start()
  await until(() => printed || ask())
  const asked = ask()?.querySelector('.dlg-body').textContent || ''
  if (ask()) press(ask(), answer)
  await (answer === 'ביטול' ? w(600) : until(() => printed))
  await w(200)
  return [asked, printed && marked]
}
const options =
  (key, ranges, label = 'הדפסה') =>
  async () => {
    runCommand('print_options')
    const box = await until(() => document.querySelector('.dlg.print-options'))
    if (key) {
      const t = box.querySelector('.print-template')
      t.value = key
      t.dispatchEvent(new Event('change'))
    }
    await until(() => !/מחשב/.test(box.querySelector('.po-status').textContent))
    if (ranges) {
      const field = box.querySelector('input[type=text]')
      field.value = ranges
      field.dispatchEvent(new Event('input'))
    }
    press(box, label)
  }
const out = {}
await F.openFile(new File([Uint8Array.from(atob(window.FIXW['notes4.docx']), c => c.charCodeAt(0))], 'notes4.docx'))
await w(1200)
const MARK = '[תמונה או אובייקט]'
const view = () => docState.view
// המסמך עצמו, בלי הציור והתיבה שיש בו
const tr = view().state.tr
view().state.doc.descendants((n, pos) => {
  const at = n.isText ? n.text.indexOf(MARK) : -1
  if (at >= 0) tr.delete(tr.mapping.map(pos + at), tr.mapping.map(pos + at + MARK.length))
  else if (n.type.name === 'word_object') tr.delete(tr.mapping.map(pos), tr.mapping.map(pos + n.nodeSize))
})
// הפסקה האחרונה נמשכת לעמוד שלישי
tr.insertText(' מלה'.repeat(450), TextSelection.atEnd(tr.doc).from)
view().dispatch(tr)
await w(600)
out.clean = { usual: await through(() => services.ui.print()), template: await through(options('mb')) }

const inNote = () => {
  let at = 0
  view().state.doc.descendants((n, pos) => {
    if (n.type.name === 'note' && n.attrs.sys === 's4' && !at) at = pos + 1
  })
  const $at = view().state.doc.resolve(at)
  return $at.parent.inlineContent ? at : TextSelection.near($at).from
}
const end = () => TextSelection.atEnd(view().state.doc).from
view().dispatch(view().state.tr.insertText(MARK, end()))
view().dispatch(view().state.tr.insertText(MARK, inNote()))
view().dispatch(view().state.tr.insert(end(), S.nodes.word_object.create({ key: 'x', label: 'תיבה' })))
await w(800)
out.pages = services.pageWrite.pages.length
out.usual = await through(() => services.ui.print())
out.cancelled = await through(() => services.ui.print(), 'ביטול')
out.template = await through(options('mb'))
out.firstPage = await through(options('', '1'))
// הפסקה האחרונה נמשכת על עמודים 2–3, והציור שלה ב־3
out.middle = await through(options('', '2'))
out.last = await through(options('', '3'))
out.afterCancel = [await through(options('', '1'), 'ביטול'), await through(() => services.ui.print())]

// תמונה שאי אפשר להציג נספרת עם הציורים ולא עם תיבות הטקסט
const before = view().state.doc.content.size
view().dispatch(view().state.tr.insert(end(), S.nodes.word_object.create({ key: 'y', label: '[תמונה]', lost: true })))
await w(600)
out.lost = (await through(() => services.ui.print(), 'ביטול'))[0]
view().dispatch(view().state.tr.delete(end() - (view().state.doc.content.size - before), end()))
await w(600)

// תצוגה מקדימה: השאלה באה כשמדפיסים ממנה, ולא כשהיא נפתחת
await options('', '', 'תצוגה מקדימה')()
const preview = await until(() => document.querySelector('.pp-dlg'))
await until(() => !preview.querySelector('.dlg-foot .pri').disabled)
out.previewOpens = !ask()
out.preview = await through(() => preview.querySelector('.dlg-foot .pri').click())

// תצוגת העימוד שליד המסמך
const { userPrefs } = await import('ky/src/ctx/prefs.js')
userPrefs.prefs.wordLayout = true
events.emit('word-layout')
const ready = events.once('word-layout-ready', 20000)
document.querySelector('.wb-layout').click()
await ready
out.sideView = await through(() => document.querySelector('.wl-print').click())
document.querySelector('.wb-layout').click()

// הטקסט המסומן בלבד: בלי מספרי עמודים
const select = (from, to) =>
  view().dispatch(view().state.tr.setSelection(TextSelection.create(view().state.doc, from, to)))
const { printSelection } = await import('ky/src/ui/pages/printselection.js')
select(end() - 19, end())
out.selection = await through(printSelection)
return out
