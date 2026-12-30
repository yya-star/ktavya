// מרווחים בין מילים, אותיות ופסקאות: בפסקה, בסגנון ובמדור של ביאורים; בעורך ובשני המנועים; בלי שורות שחורגות מהרוחב
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const model = await import('ky/src/doc/model.js')
const mine = await import('ky/src/doc/mylayout.js')
const { DOMSerializer, DOMParser: PM } = await import('prosemirror-model')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { hintAttrs } = await import('ky/src/doc/wordhints.js')
const { apply } = await import('ky/src/ui/dialogs/bytype.js')
const { spacingCss, cleanWordSpace } = await import('ky/src/doc/spacing.js')
const { paraDialog } = await import('ky/src/ui/dialogs/paragraph.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const { prefs } = app,
  was = { ...prefs },
  o = {}
const text = Array.from({ length: 30 }, () => 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף').join(' '),
  para = (id, attrs, note) =>
    S.nodes.paragraph.create({ id, ...attrs }, [
      S.text(text),
      S.nodes.note.create({ id: 'n' + id, sys: 's1' }, S.text(note))
    ]),
  doc = S.nodes.doc.create(null, [
    para('a', {}, text),
    para('b', { wordSpace: 180 }, 'קצר'),
    para('c', { track: 40 }, 'קצר')
  ])

o.css = [
  {},
  { track: 20 },
  { wordSpace: 100 },
  { wordSpace: 160 },
  { wordSpace: 60 },
  { track: 20, wordSpace: 200 }
].map(a => spacingCss(a).join(';'))
o.clean = [null, '', 100, 20, 900, 130.4, 'x'].map(cleanWordSpace)
// העתקה והדבקה, קובץ, ורמז לקובץ Word
{
  const box = document.createElement('div')
  box.append(DOMSerializer.fromSchema(S).serializeFragment(doc.content))
  o.paste = PM.fromSchema(S)
    .parse(box)
    .children.map(n => n.attrs.wordSpace)
  o.json = S.nodeFromJSON(JSON.parse(JSON.stringify(doc.toJSON()))).eq(doc)
  o.hint = hintAttrs(doc.child(1).attrs)
}
const host = document.createElement('div'),
  out = document.createElement('div')
host.style.cssText = 'position:absolute;left:-30000px;top:0'
out.style.cssText = 'position:absolute;left:0;top:0;z-index:99999'
document.body.append(host, out)
try {
  for (const engine of ['lines', 'book']) {
    Object.assign(prefs, { layoutEngine: engine, linesSides: 'on' })
    const measure = async change => {
      const meta = model.newDocMeta('א')
      model.switchTemplate(meta, 'regular')
      change?.(meta)
      const r = await layoutDocument(doc, meta, host, out, {})
      const height = id =>
        [...out.querySelectorAll('.flow-piece')]
          .filter(e => e.dataset.flowId === id)
          .reduce((a, e) => a + e.getBoundingClientRect().height, 0)
      const over = [...out.querySelectorAll('.flow-piece p, .flow-note')].some(e => e.scrollWidth > e.clientWidth + 2)
      return { a: height('a'), b: height('b'), c: height('c'), note: height('na'), over, engine: r.engine || 'book' }
    }
    const base = await measure(),
      style = await measure(m => (m.styles.para.body.wordSpace = 180)),
      notes = await measure(m => m.layout.sections.forEach(s => s.systems.includes('s1') && (s.wordSpace = 200))),
      tight = await measure(m => (m.styles.para.body.wordSpace = 60))
    o[engine] = {
      engine: base.engine,
      paragraph: base.b > base.a && base.c > base.a,
      style: Math.abs(style.a - base.b) < 1 && style.b === base.b,
      notes: notes.note > base.note && Math.abs(notes.a - base.a) < 1,
      tight: tight.a < base.a,
      over: [base, style, notes, tight].some(x => x.over)
    }
  }
} finally {
  host.remove()
  out.remove()
  for (const k of Object.keys(prefs)) if (!(k in was)) delete prefs[k]
  Object.assign(prefs, was)
}
// תבנית אישית שומרת את המרווחים של המדורים, וערך חריג מוסר
{
  const meta = model.newDocMeta('א'),
    [one, two] = meta.layout.sections
  Object.assign(one, { wordSpace: 130, track: 15 })
  two.wordSpace = 5000
  const [x, y] = mine.checkRecord(JSON.parse(JSON.stringify(mine.layoutToRecord(meta, 'א')))).layout.sections
  o.saved = [x.wordSpace, x.track, y.wordSpace ?? null]
}
// "עיצוב לפי סוג תוכן": הטקסט הראשי עם ביטול העיצוב הידני, כל הביאורים יחד, וחזרה לרגיל
addTab(makeTab(doc, model.newDocMeta('ב')))
await wait(400)
{
  const st = app.meta.styles.para.body,
    secs = () =>
      app.meta.layout.sections.filter(s => s.systems.length && s.position !== 'hidden').map(s => s.wordSpace ?? null)
  apply('body', { wordSpace: '140', spaceAfter: '9', manual: true })
  o.body = [st.wordSpace, st.spaceAfter, app.view.state.doc.child(1).attrs.wordSpace]
  apply('notes', { wordSpace: '120' })
  o.notes = [...new Set(secs())]
  apply('notes', { wordSpace: '100' })
  o.usual = [...new Set(secs())]
  const p = document.querySelector('.ProseMirror p')
  o.editor = parseFloat(getComputedStyle(p).wordSpacing) > 0
}
// חלון הפסקה: רווח של שורה אחת נשמר בנקודות
{
  paraDialog()
  await wait(200)
  const q = s => document.querySelector('.dlg ' + s),
    set = (e, v) => ((e.value = v), e.dispatchEvent(new Event('change', { bubbles: true })))
  set(q('select[aria-label^="יחידת המידה"]'), 'line')
  const before =
    q('[aria-label="לפני"]') ||
    q('.office-para-gap input') ||
    [...document.querySelectorAll('.dlg input[step="0.25"]')][0]
  set(before, '1')
  set(q('[aria-label^="רווח בין מילים"]'), '125')
  const ok = [...document.querySelectorAll('.dlg button')].find(b => b.classList.contains('pri'))
  ok.click()
  await wait(150)
  const { attrs } = app.view.state.doc.firstChild,
    st = app.meta.styles.para.body
  o.dialog = [Math.abs(attrs.spaceBefore - st.size * st.lh) < 0.02, attrs.wordSpace]
}
return o
