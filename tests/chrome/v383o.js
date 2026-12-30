// פתיחת חיבור גדול מאוד כשחלונית העימוד פתוחה: החיבור נפתח עם התוכן שלו, וגם הטיוטה נשמרת עם התוכן
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const wait = (ms = 300) => new Promise(r => setTimeout(r, ms))
const out = {}
const text = 'מילים לבדיקה של חיבור גדול מאוד. '.repeat(30)
// חיבור נחשב גדול מאוד מ־700 אלף תווים
const size = 760
const book = id =>
  JSON.stringify({
    format: 'ktav-yad',
    version: 1,
    docId: id,
    meta: { title: id },
    doc: {
      type: 'doc',
      content: [
        ...Array.from({ length: size }, (_, i) => ({
          type: 'paragraph',
          attrs: { id: id + i },
          content: [{ type: 'text', text }]
        }))
      ]
    }
  })
const full = size * text.length
// תצוגת הדפים נשארה פתוחה מהחיבור הקודם
await F.newDoc('plain')
app.ui.writeLayout('pages')
app.ui.setView('split')
await wait(900)
const before = app.tab
await F.openText(book('big'), 'big.ktav')
await wait()
out.editor = app.view.state.doc.textContent.length === full
out.tab = app.tab.state.doc.textContent.length === full
out.previous = before.state.doc.textContent.length < 100
out.view = [app.prefs.view, app.prefs.writeLayout]
await F.saveDraft(app.tab)
out.draft = (await F.latestDraft(app.tab.docId)).json.length > full
out.errors = app.errors.length
return out
