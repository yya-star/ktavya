// הגהה: הדלקת בדיקת האיות בכל העורכים, המעבר לתפריט של הדפדפן (הצעות איות), שפת הטקסט המסומן ו"בלי בדיקת איות"
// (עורך, דפים, שמירה, docx הלוך ושוב), והקראה בקול עם קולות מדומים: קול עברי, מהירות, השהיה, ביאור שלא מוקרא, ובלי קול – הסבר
const { docState } = await import('ky/src/ctx/doc.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const { runCommand, commands } = await import('ky/src/commands.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const ST = await import('ky/src/io/storage.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { openNoteById, closeNote } = await import('ky/src/editor/notes.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { TextSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const t = s => S.text(s)
const P = (kids, a = {}) => S.nodes.paragraph.create({ id: newId(), ...a }, kids)
const note = S.nodes.note.create({ id: 'nq1', sys: 's4' }, t('תוכן ההערה כאן'))
const meta = PL.applyNewDocLayout(M.newDocMeta('הגהה'))
F.addTab(
  F.makeTab(
    S.nodes.doc.create(null, [
      P([t('משפט ראשון. משפט שני'), note, t(' עם הערה.')]),
      P([t('תנא דבי אליהו')]),
      P([t('Some English words')])
    ]),
    meta
  )
)
await w(500)
const view = docState.view
const find = word => {
  let at = null
  view.state.doc.descendants((n, pos) => {
    if (at == null && n.isText && n.text.includes(word)) at = pos + n.text.indexOf(word)
  })
  return at
}
const put = (from, to = from) =>
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from, to)))

// ---------- איות ----------
openNoteById('nq1')
await w(200)
const attrs = () => [...document.querySelectorAll('.ProseMirror')].map(e => e.getAttribute('spellcheck'))
o.off = attrs()
runCommand('spellcheck')
await w(50)
o.on = attrs()
o.explained = /לחיצה ימנית/.test(document.querySelector('.toast')?.textContent || '')
// איפה מוסיפים עברית: בדפדפן – בהגדרות שלו, ובחלון של רושם – בהגדרות Windows
const where = () => {
  const text =
    [...document.querySelectorAll('.toast')].map(t => t.textContent).find(t => t.includes('אם אין סימון')) || ''
  return [text.includes('הגדרות הדפדפן'), text.includes('לשפות של Windows')]
}
o.inBrowser = where()
o.active = commands.get('spellcheck').active()
closeNote(docState.activeInner)
await w(100)
const right = (shiftKey = false) => {
  const r = view.coordsAtPos(find('דבי') + 1)
  const e = new MouseEvent('contextmenu', {
    bubbles: true,
    cancelable: true,
    shiftKey,
    clientX: r.left,
    clientY: (r.top + r.bottom) / 2
  })
  view.dom.querySelectorAll('p')[1].dispatchEvent(e)
  return e.defaultPrevented
}
put(1)
o.ours = right()
await w(60)
const item = [...document.querySelectorAll('.menu *')].find(
  x => x.children.length === 0 && x.textContent === 'הצעות איות'
)
o.entry = item?.closest('button,.mi')?.textContent
item?.click()
await w(60)
o.browserMenu = [right(), right(true), right()] // הלחיצה הבאה לדפדפן, Shift תמיד לדפדפן, ואחר כך שוב התפריט שלנו
document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
document.querySelector('.menu')?.remove()

// ---------- שפה ----------
const langs = doc => {
  const out = []
  doc.descendants(n => {
    const m = n.isText && n.marks.find(m => m.type.name === 'lang')
    if (m) out.push([n.text, m.attrs.code])
  })
  return out
}
put(find('תנא') + 1)
runCommand('lang_none')
put(find('English'), find('English') + 7)
runCommand('lang_en')
o.langs = langs(view.state.doc)
o.isOn = [commands.get('lang_en').active(view.state), commands.get('lang_none').active(view.state)]
o.dom = [...view.dom.querySelectorAll('[data-lang]')].map(e => [e.textContent, e.lang, e.getAttribute('spellcheck')])
o.undo = (undo(view.state, view.dispatch), langs(view.state.doc))
runCommand('redo')
const saved = ST.parseFile(JSON.stringify(ST.serializeTab(docState.tab, view.state)))
o.saved = [saved.doc.eq(view.state.doc), saved.copyOnly]
const back = await readDocx(
  await exportDOCX(view.state.doc, docState.meta, { modes: { s4: 'footnote' } }).blob.arrayBuffer()
)
o.docx = langs(back.doc)
runCommand('clear_format')
o.afterClear = langs(view.state.doc)
runCommand('lang_clear')
o.cleared = langs(view.state.doc)
// שפה של סגנון נכתבת על כל ריצה, ובפתיחה לא נעשית סימון על הטקסט
docState.meta.styles.para.body.lang = 'none'
o.styleOnly = langs(
  (await readDocx(await exportDOCX(view.state.doc, docState.meta, { modes: {} }).blob.arrayBuffer())).doc
)
delete docState.meta.styles.para.body.lang

// ---------- הקראה ----------
const said = []
let voices = []
let current = null
Object.defineProperty(window, 'speechSynthesis', {
  configurable: true,
  value: {
    getVoices: () => voices,
    addEventListener() {},
    speak: u => {
      said.push([u.text, u.rate])
      current = u
    },
    cancel: () => (current = null)
  }
})
window.SpeechSynthesisUtterance = class {
  constructor(text) {
    this.text = text
  }
}
put(1)
runCommand('read_aloud')
await w(1800)
o.noVoice = document.querySelector('.dlg h2')?.textContent
document.querySelector('.dlg .btn.pri')?.click()
await w(60)
voices = [
  { name: 'English voice', lang: 'en-US' },
  { name: 'קול עברי', lang: 'he-IL' }
]
runCommand('read_aloud')
await w(100)
const bar = () => document.querySelector('.read-bar')
o.voice = [...bar().querySelectorAll('.read-voice option')].map(x => x.textContent)
o.counter = bar().querySelector('.read-count').textContent
o.highlighted = CSS.highlights.has('ky-reading') && [...CSS.highlights.get('ky-reading')][0].toString()
current.onend()
current.onend()
o.said = said.map(x => x[0])
runCommand('read_aloud') // השהיה
await w(60)
o.paused = [bar().querySelector('.read-play').textContent, current]
runCommand('read_aloud')
await w(60)
o.resumed = said.at(-1)[0]
const speed = bar().querySelector('select')
speed.value = '1.5'
speed.dispatchEvent(new Event('change'))
o.speed = [said.at(-1), userPrefs.prefs.readSpeed]
runCommand('read_aloud_stop')
await w(60)
o.stopped = [!bar(), CSS.highlights.has('ky-reading')]
said.length = 0
put(find('דבי'), find('דבי') + 3)
runCommand('read_aloud')
await w(60)
current.onend()
o.selection = [said.map(x => x[0]), !bar()]

// אותה הודעה בחלון של רושם
document.querySelectorAll('.toast').forEach(t => t.remove())
const { installWindowFrame } = await import('ky/src/ui/shell/windowframe.js')
installWindowFrame({ own: false, act: async () => ({}), post() {} })
runCommand('spellcheck')
if (!commands.get('spellcheck').active()) runCommand('spellcheck')
await w(50)
o.inWindow = where()
return o
