// הפס הצהוב שמופיע בשמירה הראשונה, וההסרה שלו, לא מזיזים את מה שעל המסך: השורה שכותבים בה נשארת במקומה,
// גם בגוף, גם בהערה שבתחתית החלון וגם בכתיבה על הדף. מעבר בין לשוניות לא גולל
const { app } = await import('ky/src/ctx.js')
const { docState } = await import('ky/src/ctx/doc.js')
const { runCommand } = await import('ky/src/commands.js')
const { saveCurrent } = await import('ky/src/io/fileops/save.js')
const { openNoteById } = await import('ky/src/editor/notes/find.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const until = async ok => {
  for (let i = 0; i < 100 && !ok(); i++) await wait(100)
  return ok()
}
const F = app.file,
  o = {}
/** קובץ חדש בכל שמירה ראשונה, כמו שנבחר בחלון השמירה @param {string} name */
const file = name => {
  let data = ''
  const handle = {
    kind: 'file',
    name,
    isSameEntry: async h => h === handle,
    getFile: async () => new File([data], name),
    createWritable: async () => {
      let written = ''
      return {
        write: async d => (written = d instanceof Blob ? await d.text() : d),
        close: async () => (data = written),
        abort: async () => {}
      }
    },
    queryPermission: async () => 'granted',
    requestPermission: async () => 'granted'
  }
  return handle
}
let files = 0
window.showSaveFilePicker = async () => file('x' + ++files + '.ktav')
const bar = document.querySelector('.word-bar'),
  editor = document.querySelector('.editor-pane'),
  book = document.querySelector('.pages-pane')
const text = n => 'מילים אקראיות לבדיקה '.repeat(n).trim()
const P = (...content) => ({ type: 'paragraph', content })
const words = n => ({ type: 'text', text: text(n) })
const fresh = async () => {
  app.prefs.ktavBar = true
  await F.newDoc()
  await wait(300)
  const { schema } = docState.view.state,
    note = (id, n) => ({ type: 'note', attrs: { id, sys: app.meta.systems[0].id }, content: [words(n)] }),
    doc = schema.nodeFromJSON({
      type: 'doc',
      content: Array.from({ length: 40 }, (_, i) => P(words(12), note('n' + i, 6), { type: 'text', text: ' סוף' }))
    }),
    { state } = docState.view
  docState.view.dispatch(state.tr.replaceWith(0, state.doc.content.size, doc.content))
  await wait(600)
}
// המקום של השורה שכותבים בה, ואם היא כולה בתוך החלון
const look = (node, pane) => {
  const r = node.getBoundingClientRect(),
    q = pane.getBoundingClientRect()
  return { top: r.top, seen: r.top >= q.top - 1 && r.bottom <= q.bottom + 1 }
}
const moves = async (node, pane, act) => {
  const before = look(node(), pane),
    hidden = !bar.offsetHeight
  await act()
  await wait(250)
  const after = look(node(), pane)
  return {
    bar: hidden === !!bar.offsetHeight,
    moved: Math.round(after.top - before.top),
    seen: [before.seen, after.seen]
  }
}
const save = () => saveCurrent(docState.tab)
/** מביא את האלמנט לתחתית החלון @param {Element} node @param {Element} pane */
const toBottom = async (node, pane) => {
  pane.scrollTop += node.getBoundingClientRect().bottom - pane.getBoundingClientRect().bottom + 4
  await wait(300)
}

const view = app.ui.writeLayout
for (const mode of ['pages', 'flow']) {
  // גוף, בתחתית החלון
  app.ui.setView('write')
  await fresh()
  view(mode)
  await wait(600)
  const para = () => docState.view.dom.querySelectorAll('p')[20]
  await toBottom(para(), editor)
  const r = (o[mode] = { body: await moves(para, editor, save) })
  r.close = await moves(para, editor, async () => bar.querySelector('.wb-close').click())
  // הערה, בתחתית החלון
  await fresh()
  openNoteById('n20')
  await wait(500)
  const note = () => docState.activeInner?.innerView.dom || document.querySelector('.pf-row')
  await toBottom(note(), editor)
  r.note = await moves(note, editor, save)
  // מעבר ללשונית שיש בה פס, מלשונית שאין בה: רק הפס מופיע
  const tab = docState.tab
  await fresh()
  F.switchTab(tab)
  await wait(600)
  r.tab = [!!bar.offsetHeight, Math.round(editor.scrollTop)]
}

// כתיבה על הדף: חלונית העמודים
app.ui.setView('write')
await fresh()
runCommand('view_onpage')
await until(() => document.querySelectorAll('.pages-wrap .ln').length > 40)
const line = () => document.querySelectorAll('.pages-wrap .ln')[30]
await wait(600)
await toBottom(line(), book)
o.onpage = await moves(line, book, save)
return o
