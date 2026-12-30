// הקלדה: תיקון אוטומטי (כל החלפה היא צעד ביטול משלה, ולא באמצע מילה), עיצוב בזמן ההקלדה, מצב דריסה וחלון התיקון האוטומטי
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { runCommand } = await import('ky/src/commands.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const T = await import('ky/src/editor/typing/prefs.js')
const { serializeTab, parseFile, checkPrefs } = await import('ky/src/io/storage.js')
const { TextSelection } = await import('prosemirror-state')
const w = ms => new Promise(r => setTimeout(r, ms))
await app.file.newDoc('plain')
await w(400)
const v = app.view,
  out = {}

// הקלדה כמו של משתמש: כל תו עובר דרך המטפלים של העורך, ו־Enter דרך המקשים
const press = (key, view = v) =>
  view.dom.dispatchEvent(new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true }))
const type = (text, view = v) => {
  for (const ch of text) {
    if (ch === '\n') {
      press('Enter', view)
      continue
    }
    const { from, to } = view.state.selection
    if (!view.someProp('handleTextInput', f => f(view, from, to, ch))) view.dispatch(view.state.tr.insertText(ch))
  }
}
const setDoc = (...paras) => {
  const nodes = paras.map(p => S.nodes.paragraph.create({}, typeof p === 'string' ? (p ? S.text(p) : null) : p))
  v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, nodes))
  // ההקלדה שאחרי המסמך החדש היא צעד ביטול משלה
  v.dispatch(v.state.tr.setSelection(TextSelection.atEnd(v.state.doc)).setMeta('closeHistory$', true))
  v.focus()
}
const show = doc =>
  doc.children
    .map(n => (n.isTextblock ? n.textContent : '<' + n.type.name + (n.attrs.kind ? ':' + n.attrs.kind : '') + '>'))
    .join(' | ')
const text = () => show(v.state.doc)
const typed = (input, start = '') => {
  setDoc(start)
  type(input)
  return text()
}

// ----- תיקון אוטומטי -----
out.correct = {
  word: typed('אמר שלומ לכולם'),
  notInside: typed('הבנתיים בנתייםה נגמר'),
  several: typed('אלה אם כן בא '),
  punctuation: typed('שאל לםה? ואמר (תודה) משהוא.'),
  symbols: typed('(c) (r) (tm) f(c) סוף... המשך-->'),
  moreDots: typed('ועוד.... '),
  latin: typed('Teh cat adn teh dog '),
  enter: typed('כלשהוא\nהבא')
}
// ביטול: קודם חוזר מה שהוקלד, ואחר כך ההקלדה עצמה
setDoc('')
type('אמר שלומ ')
const undo = []
for (let i = 0; i < 2; i++) {
  undo.push(text())
  runCommand('undo')
}
undo.push(text())
runCommand('redo')
runCommand('redo')
undo.push(text())
out.undo = undo
setDoc('')
type('כמה (c)')
runCommand('undo')
type(' פעמים ')
out.undoStays = text()

// העיצוב והעוגן של הביאור נשארים
const bold = S.marks.bold.create(),
  anchor = S.marks.anchor.create({ nid: 'n1' })
setDoc([S.text('א '), S.text('שלומ', [anchor, bold])])
type(' ')
const last = v.state.doc.firstChild.children.map(n => [n.text, n.marks.map(m => m.type.name).join('+')])
setDoc([S.text('של', [anchor]), S.text('ומ')])
type(' ')
out.marks = { kept: last, partAnchor: text() }

// ----- אותיות לועזיות -----
const off = typed('THe end. new line ')
T.saveTyping({ caps2: true, sentence: true })
out.latin = { off, on: typed('hello THe USA end. new line www.a.com ') }
T.saveTyping({ caps2: false, sentence: false })

// ----- עיצוב בזמן ההקלדה -----
const links = () => {
  const found = []
  v.state.doc.descendants(n => {
    const m = n.isText && n.marks.find(x => x.type.name === 'link')
    if (m) found.push([n.text, m.attrs.href])
  })
  return found
}
out.dashOff = typed('ירושלים - עיר 1/2 "word" ')
typed('ראו www.example.com. וכן name@example.com ויקרא א.ב ')
out.links = links()
runCommand('undo')
typed('https://example.com/a\n')
out.linkEnter = [links(), text()]
runCommand('undo')
out.rule = {
  line: typed('---\nהמשך'),
  double: typed('===\n'),
  notInText: typed('א ---\n')
}
setDoc('')
type('---\n')
runCommand('undo')
out.rule.undo = text()
// חיבור שנעול לעריכה: Enter לא מתקן בו דבר
setDoc('שלומ')
v.setProps({ editable: () => false })
v.dom.tabIndex = 0
v.dom.focus()
const { handleKey } = await import('ky/src/commands/keys.js')
handleKey(v, new KeyboardEvent('keydown', { key: 'Enter' }))
out.locked = [v.hasFocus(), text()]
v.setProps({ editable: () => true })
v.dom.removeAttribute('tabindex')
T.saveTyping({ dash: true, fractions: true, quotes: true, link: false, rule: false })
out.formats = {
  dash: typed('ירושלים - עיר -5 א-ב '),
  bullets: typed('פתיחה\n- פריט'),
  fractions: typed('כ־1/2 או 1/4 ו 3/4. ו 11/2 וגם 1/25 '),
  quotes: typed('He said "good day" and \'it\' don\'t, והרמב"ם אמר "שלום" '),
  linkOff: (typed('www.example.com '), links()),
  ruleOff: typed('---\n')
}
T.saveTyping({ dash: false, fractions: false, quotes: false, link: true, rule: true })
T.saveTyping({ correct: false })
out.switchedOff = typed('שלומ (c) ')
T.saveTyping({ correct: true })

// ----- בתוך ביאור, והביטול של החיבור מחזיר את מה שהוקלד -----
setDoc('גוף הטקסט')
runCommand('note:' + app.meta.systems.find(s => s.role === 'foot').id)
await w(300)
const inner = app.activeInner?.innerView
type('ראו שלומ וסוף', inner)
out.note = [v.state.doc.textContent]
runCommand('undo')
runCommand('undo')
out.note.push(v.state.doc.textContent)
runCommand('note_close')
await w(100)

// ----- מצב דריסה -----
const over = (input, at) => {
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, at)))
  type(input)
  return text()
}
setDoc('אבגד')
press('Insert')
out.overtype = { keyOff: over('שש', 1) }
T.saveTyping({ insertKey: true })
const mode = () => {
  const b = document.querySelector('.st-typing')
  return b.hidden ? 'מוסתר' : b.textContent
}
out.overtype.shown = mode()
press('Insert')
out.overtype.on = mode()
setDoc('אבגד')
out.overtype.replaces = over('שש', 1)
setDoc('אב')
out.overtype.pastEnd = over('123', 2)
setDoc('בָּרָא')
out.overtype.nikud = over('ש', 1)
const note = S.nodes.note.create({ id: 'k1', sys: 's1' }, S.text('ביאור'))
setDoc([S.text('אב', [S.marks.anchor.create({ nid: 'k1' })]), note, S.text('גד')])
over('שת', 1)
type('ר')
out.overtype.note = v.state.doc.firstChild.children.map(n => [
  n.isText ? n.text : n.type.name + ':' + n.textContent,
  n.marks.map(m => m.type.name).join()
])
document.querySelector('.st-typing').click()
out.overtype.click = mode()
setDoc('אבגד')
out.overtype.off = over('שש', 1)
T.saveTyping({ insertKey: false })
out.overtype.hidden = mode()

// ----- החלון: הוספה, עריכה, מחיקה, חיפוש וחזרה לרשימה המובנית -----
runCommand('autocorrect')
for (let i = 0; i < 40 && !document.querySelector('.autocorrect-dlg'); i++) await w(50)
const dlg = document.querySelector('.autocorrect-dlg'),
  field = name => dlg.querySelector('[aria-label="' + name + '"]'),
  button = (name, root = dlg) => [...root.querySelectorAll('button')].find(b => b.textContent === name),
  row = key => dlg.querySelector('tr[data-key="' + key + '"]')
const fill = (name, value) => {
  field(name).value = value
  field(name).dispatchEvent(new Event('input', { bubbles: true }))
}
const count = () => dlg.querySelectorAll('tbody tr').length
const before = count()
fill('מה מקלידים', 'רמבם')
fill('במה להחליף', 'רמב״ם')
button('הוספה').click()
const added = [count() - before, row('רמבם')?.textContent.startsWith('רמבםרמב״ם')]
button('עריכה', row('רמבם')).click()
fill('במה להחליף', 'הרמב״ם')
button('שמירה').click()
fill('חיפוש ברשימה', 'רמב')
const found = [...dlg.querySelectorAll('tbody tr')].map(r => r.dataset.key)
fill('חיפוש ברשימה', '')
button('מחיקה', row('teh')).click()
const removed = !row('teh')
button('הוספה').click()
const stays = count()
document.querySelector('.dlg-x').click()
out.dialog = { before, added, found, removed, emptyIgnored: stays === before, used: typed('כתב רמבם, teh ') }
const stored = JSON.parse(JSON.stringify(userPrefs.prefs.typing))
out.stored = { added: stored.added, removed: stored.removed }
out.validPrefs = JSON.stringify(checkPrefs({ typing: stored }).prefs?.typing ?? null) === JSON.stringify(stored)
const sent = T.correctionsText()
out.importText = [
  T.parseCorrections(sent).length === T.corrections().length,
  T.parseCorrections('א\tב\nשורה בלי הפרדה\nג => ד\nה=ו\n\n')
]
// מקש שהוקלד לתוך מרכאות מתאים גם אחרי שהן הפכו לגרשיים
T.saveCorrections([...T.corrections(), ['ע"י', 'על ידי'], ["וכו'", 'וכולי']])
out.quotesInKey = typed('נכתב ע"י אדם וכו\' ')
T.saveTyping({ added: {}, removed: [] })
out.reset = T.corrections().length === before

// השמירה לא משתנה: בקובץ אין דבר מההעדפות
setDoc('סוף')
out.file =
  !JSON.stringify(serializeTab(app.tab, v.state)).includes('typing') &&
  !!parseFile(JSON.stringify(serializeTab(app.tab, v.state)))
return out
