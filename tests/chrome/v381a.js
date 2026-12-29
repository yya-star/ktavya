// צורת הכתיבה לפי העימוד והגודל: דפים, ובחיבור גדול בתבנית תורנית – ברצף; ובחירה של המשתמש נשמרת. ושני הכפתורים בשורת המצב
const { app } = await import('ky/src/ctx.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const { services } = await import('ky/src/ctx/services.js')
const { newDoc } = await import('ky/src/io/fileops/open.js')
const { switchTab } = await import('ky/src/io/fileops/tabs.js')
const { checkPrefs } = await import('ky/src/io/storage.js')
const { runCommand } = await import('ky/src/commands.js')
const wait = (ms = 500) => new Promise(r => setTimeout(r, ms))
const mode = () => userPrefs.prefs.writeLayout
const button = m => document.querySelector('.status .write-seg [data-write="' + m + '"]')
const tpl = async t => {
  services.ui.setTemplate(t)
  await wait()
  return mode()
}
const o = {}

await newDoc()
await wait()
o.plain = mode()
o.buttons = [...document.querySelectorAll('.status .write-seg button')].map(b => [b.textContent, b.offsetWidth > 0])
o.pressed = [button('pages'), button('flow')].map(b => b.getAttribute('aria-pressed'))

// חיבור קטן – דפים בכל תבנית
o.small = [await tpl('mb'), await tpl('sa'), await tpl('__print')]

// חיבור גדול בתבנית תורנית – ברצף; חזרה לעימוד בסיסי ולפריסת הדפסה – דפים
const long = 'מילים רבות לחיבור גדול '.repeat(60)
const { schema } = await import('ky/src/doc/schema.js')
const fill = Array.from({ length: 80 }, (_, i) => schema.nodes.paragraph.create({ id: 'big' + i }, schema.text(long)))
app.view.dispatch(app.view.state.tr.insert(app.view.state.doc.content.size, fill))
o.template = await tpl('mb')
o.pressedFlow = button('flow').getAttribute('aria-pressed')
o.basic = await tpl('__basic')
o.again = await tpl('sa')
o.print = await tpl('__print')

// חיבור חדש בתבנית תורנית
await newDoc('gemara')
await wait()
o.gemara = mode()

// תצוגה רציפה שנשמרה בגרסה קודמת בלי שהמשתמש בחר בה לא מחייבת
const { ls } = await import('ky/src/io/disk.js')
const small = app.tab
await newDoc()
await wait()
ls.setItem('ktav-studio-view-' + small.docId, JSON.stringify({ writeLayout: 'flow' }))
switchTab(small)
await wait()
o.unchosen = mode()

// בחירה של המשתמש נשמרת לחיבור, גם אחרי החלפת תבנית ומעבר בין חיבורים, ולחיבור הבא מאותו סוג
button('pages').click()
await wait()
o.chosen = mode()
o.chosenStays = await tpl('mb')
const book = app.tab
await newDoc()
await wait()
button('flow').click()
await wait()
switchTab(book)
await wait()
o.back = mode()
await newDoc('sa')
await wait()
o.nextBook = mode()
runCommand('write_pages')
await wait()
o.shortcut = mode()

// מי שכתב תמיד ברצף ממשיך כך גם במסמך רגיל
o.migrated = checkPrefs({ prefsVer: 1, writeLayout: 'flow' }).prefs.writeDefaults
o.fresh = checkPrefs({}).prefs.writeDefaults
return o
