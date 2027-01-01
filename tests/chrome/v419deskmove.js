// שולחן הביאורים (ui/notes/deskmove.js): סימון כמה ביאורים והעברתם יחד לסוג אחר, ובחירת מקום אחר לביאור. הטקסט לא משתנה,
// וביטול אחד מחזיר הכול
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const model = await import('ky/src/doc/model.js')
const { undo } = await import('prosemirror-history')
const wait = ms => new Promise(r => setTimeout(r, ms))
const N = S.nodes,
  note = (id, sys, ...kids) => N.note.create({ id, sys }, kids.length ? kids : [S.text('עלה ' + id)]),
  P = (id, ...kids) => N.paragraph.create({ id }, kids)
const doc = N.doc.create(null, [
  P(
    'p',
    S.text('ענף ועלה'),
    note('a', 's1'),
    S.text(' בגינה '),
    S.text('לי', [S.marks.bold.create()]),
    S.text('ד שער.')
  ),
  P(
    'q',
    S.text('פרח'),
    note('b', 's2'),
    S.text(' קטן על אבן'),
    note('c', 's1', S.text('שער '), note('d', 's2')),
    S.text(' לבנה')
  ),
  P('r', S.text('בדרך אל'), note('e', 's1'), S.text(' הנחל'))
])
F.addTab(F.makeTab(doc, model.newDocMeta('בדיקה')))
app.prefs.deskSys = ''
app.ui.setView('notes')
await wait(700)
const $ = s => document.querySelector(s),
  card = id => $(`.desk-card[data-nid="${id}"]`),
  pick = (id, shiftKey = false) =>
    card(id)
      .querySelector('.desk-pick')
      .dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey })),
  bar = () => $('.desk-move'),
  // כל פסקה: הטקסט שלה, והציון במקומו עם הסוג שלו
  body = () => {
    const out = []
    app.view.state.doc.forEach(p => {
      let t = ''
      p.forEach(c => (t += c.isText ? c.text : `[${c.attrs.id}:${c.attrs.sys}]`))
      out.push(t)
    })
    return out
  },
  back = () => undo(app.view.state, app.view.dispatch),
  words = () => [...document.querySelectorAll('.desk-place-text .w')]
const o = { start: body(), hiddenBar: bar().classList.contains('hidden') }

pick('a')
pick('c', true)
o.range = bar().querySelector('[role=status]').textContent
const moveTo = id => {
  const s = bar().querySelector('select')
  s.value = id
  s.dispatchEvent(new Event('change'))
}
const before = app.view.state.doc.textContent
moveTo('s2')
await wait(150)
o.together = body()
o.editor = card('a').querySelector('.note-editor').dataset.sys
o.sameText = app.view.state.doc.textContent === before
o.pickFocus = document.activeElement === card('a').querySelector('.desk-pick')
o.cleared = [bar().classList.contains('hidden'), document.querySelectorAll('.desk-pick:checked').length]
back()
await wait(150)
o.oneUndo = body().join() === o.start.join()

// הסימון נשמר כשהסינון מסתיר ביאור, והפס אומר כמה מוסתרים
pick('a')
const q = $('.desk-q')
q.value = 'פרח'
q.dispatchEvent(new Event('input'))
await wait(300)
o.filtered = bar().querySelector('[role=status]').textContent
q.value = ''
q.dispatchEvent(new Event('input'))
await wait(300)
;[...bar().querySelectorAll('button')].at(-1).click()
o.none = bar().classList.contains('hidden')

// מקום אחר: באותה פסקה, אחרי מילה שחלקה מודגש
card('a').querySelector('.desk-place-btn').click()
o.words = words().map(w => w.textContent)
words()
  .find(w => w.textContent === 'ליד')
  .click()
await wait(150)
o.sameBlock = body()[0]
o.focus = document.activeElement === card('a').querySelector('.desk-place-btn')
back()
await wait(150)
o.placeUndo = body().join() === o.start.join()

// מקום אחר: בפסקה הבאה, במקלדת. הביאור שבתוכו עובר איתו
card('c').querySelector('.desk-place-btn').click()
const key = k =>
  $('.desk-place-text').dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
;[...document.querySelectorAll('.desk-place-foot button')][1].click()
key('ArrowLeft')
key('Enter')
await wait(150)
o.nextBlock = body()
o.inner = app.view.state.doc.textBetween(0, app.view.state.doc.content.size).includes('עלה d')
o.order = [...document.querySelectorAll('.desk-card')].map(c => c.dataset.nid).join('')
back()
await wait(150)

// הציון עצמו לא עושה דבר, ו־Esc סוגר
card('b').querySelector('.desk-place-btn').click()
words()
  .find(w => w.classList.contains('own'))
  .click()
o.own = [!!$('.desk-place'), body().join() === o.start.join()]
key('Escape')
o.closed = !$('.desk-place') && $('.desk-pane:not(.hidden)') !== null
return o
