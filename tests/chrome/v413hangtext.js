// הזחה תלויה לפי הטקסט: מסוף דיבור המתחיל או מתו לבחירה. בעורך, בעימוד בשני המנועים, ובקובץ Word
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { hangStart } = await import('ky/src/doc/hangindent.js')
const { runCommand } = await import('ky/src/commands.js')
const { TextSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const voc = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים'.split(' ')
const words = n => Array.from({ length: n }, (_, i) => voc[i % voc.length]).join(' ')
const P = (id, attrs, text) => S.nodes.paragraph.create({ id, lead: 0, lastCenter: false, ...attrs }, S.text(text))
const v = app.view
const at = (id, where = 1) => {
  let found = 0
  v.state.doc.descendants((n, pos) => {
    if (n.attrs.id === id) found = pos + where
  })
  return found
}
// הטקסט, והמילה שמתחתיה השורות אמורות להתחיל
const TEXT = { colon: 'ראשון שני: שלישי ', lead: 'ראשון שני שלישי ', none: 'ראשון שני שלישי ' }
v.dispatch(
  v.state.tr.replaceWith(0, v.state.doc.content.size, [
    P('colon', { indent2: 'to::' }, TEXT.colon + words(60)),
    P('lead', { indent2: 'lead', lead: 2 }, TEXT.lead + words(60)),
    P('none', { indent2: 'to::' }, TEXT.none + words(40)),
    P('late', { indent2: 'to::' }, words(30) + ': ' + words(20)),
    P('wide', { indent2: 'lead', lead: 9 }, words(50)),
    P('second', { indent2: true }, words(50)),
    P('box', { indent2: 'to::', border: 'box' }, TEXT.colon + words(40)),
    P('long', { indent2: 'to::' }, TEXT.colon + words(900))
  ])
)
await wait(700)

// כמה כל שורה רחוקה מתחילת הפסקה, וכמה רחוקה המילה השלישית. parts – הקופסאות של הפסקה בעמודים
function lines(parts) {
  const out = []
  let word = null
  for (const p of parts) {
    const box = p.getBoundingClientRect(),
      zoom = box.width / p.offsetWidth,
      cs = getComputedStyle(p),
      edge = box.right - (parseFloat(cs.borderRightWidth) || 0) * zoom,
      walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT),
      range = document.createRange(),
      rows = []
    for (let n; (n = walker.nextNode());) {
      if (n.parentElement.closest('.pw-w')) continue
      const k = word == null ? n.data.indexOf('שלישי') : -1
      if (k >= 0) {
        range.setStart(n, k)
        range.setEnd(n, k + 1)
        word = (edge - range.getBoundingClientRect().right) / zoom
      }
      range.selectNodeContents(n)
      for (const r of range.getClientRects()) {
        if (r.width < 1) continue
        const y = (r.top + r.bottom) / 2,
          row = rows.find(x => Math.abs(x.y - y) < 6 * zoom)
        if (row) row.x = Math.min(row.x, (edge - r.right) / zoom)
        else rows.push({ y, x: (edge - r.right) / zoom })
      }
    }
    out.push(...rows.map(r => r.x))
  }
  return { out, word }
}
function report(find) {
  const r = {}
  for (const id of ['colon', 'lead', 'box', 'long']) {
    const { out, word } = lines(find(id)),
      bad = out.slice(1).filter(x => Math.abs(x - word) > 1.5)
    r[id] = bad.length ? { word, bad: bad.slice(0, 4), of: out.length } : out.length > 2 && word - out[0] > 20
  }
  for (const id of ['none', 'late', 'wide']) {
    const { out } = lines(find(id))
    r[id] = out.length > 1 && out.every(x => Math.abs(x - out[0]) < 1.5)
  }
  // ההזחה הקיימת נשארת בשורה השנייה בלבד
  const { out } = lines(find('second'))
  r.second = out[1] - out[0] > 10 && out.slice(2).every(x => Math.abs(x - out[0]) < 1.5)
  return r
}
const inEditor = id => [v.dom.querySelector(`[data-bid="${id}"]`)]
o.editor = report(inEditor)
// הקלדה לפני התו מזיזה את השורות איתו, ומחיקתו מבטלת את ההזחה
v.dispatch(v.state.tr.insertText('עוד ', at('colon')))
await wait(300)
o.typed = report(inEditor).colon
v.dispatch(v.state.tr.delete(at('colon', 14), at('colon', 15)))
await wait(300)
const gone = lines(inEditor('colon')).out
o.charGone = gone.every(x => Math.abs(x - gone[0]) < 1.5)
v.dispatch(v.state.tr.insertText(':', at('colon', 14)))

async function book(engine, cols) {
  const meta = structuredClone(app.meta),
    was = app.prefs.layoutEngine
  app.prefs.layoutEngine = engine
  meta.layout.body.columns = cols
  const m = document.createElement('div'),
    out = document.createElement('div')
  m.style.cssText = 'position:absolute;left:-30000px;top:0'
  out.style.cssText = 'position:absolute;left:0;top:0'
  document.body.append(m, out)
  await layoutDocument(v.state.doc, meta, m, out)
  app.prefs.layoutEngine = was
  const r = report(id => [...out.querySelectorAll(`.flow-piece p[data-bid="${id}"]`)])
  r.split = out.querySelectorAll('.flow-piece p[data-bid="long"]').length > 1
  m.remove()
  out.remove()
  return r
}
o.lines = await book('lines', 1)
o.previous = await book('book', 1)
const two = await book('lines', 2)
o.columns = { colon: two.colon, long: two.long, split: two.split }

// בדף גמרא, בין הפירושים: ההזחה נמדדת מהטור של הגוף ולא מקצה הדף
{
  const { example } = await import('ky/src/doc/examples.js')
  const e = example('gemara'),
    m = document.createElement('div'),
    out = document.createElement('div'),
    kids = []
  e.doc.forEach(n =>
    kids.push(n.type.name === 'paragraph' ? n.type.create({ ...n.attrs, indent2: 'lead', lead: 2 }, n.content) : n)
  )
  m.style.cssText = 'position:absolute;left:-30000px;top:0'
  document.body.append(m, out)
  await layoutDocument(S.nodes.doc.create(null, kids), e.meta, m, out)
  const starts = [...out.querySelector('p.hang-indent').querySelectorAll('.ln')].map(l =>
    parseFloat(l.style.paddingInlineStart)
  )
  o.gemara = starts[1] - starts[0] > 20 && starts.slice(1, 8).every(x => x === starts[1])
  m.remove()
  out.remove()
}

// חלון הפסקה: הבחירה, התו והחזרה ל"ללא"
const indentOf = id => v.state.doc.nodeAt(at(id, 0)).attrs.indent2
const openDialog = async id => {
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, at(id))))
  runCommand('para_dialog')
  await wait(300)
  const dlg = [...document.querySelectorAll('.dlg')].at(-1)
  return { dlg, select: dlg.querySelector('select[aria-label="הזחה מיוחדת"]') }
}
const press = async dlg => {
  dlg.querySelector('.dlg-foot .btn.pri').click()
  await wait(200)
}
{
  const { dlg, select } = await openDialog('none')
  const field = dlg.querySelector('[aria-label="התו שההזחה מתחילה אחריו"]')
  o.shown = [select.value, field.value, field.hidden]
  field.value = '-'
  field.dispatchEvent(new Event('change', { bubbles: true }))
  await press(dlg)
  o.char = indentOf('none')
  const again = await openDialog('none')
  again.select.value = 'lead'
  again.select.dispatchEvent(new Event('change', { bubbles: true }))
  o.fieldHidden = again.dlg.querySelector('[aria-label="התו שההזחה מתחילה אחריו"]').hidden
  await press(again.dlg)
  o.byLead = indentOf('none')
}
runCommand('indent_none')
o.cleared = indentOf('none')

// Word: הזחה תלויה קבועה ברוחב הטקסט, ובפתיחה חזרה ברושם – הבחירה עצמה
const { exportDOCX } = await import('ky/src/io/export/docx.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const buf = await exportDOCX(v.state.doc, app.meta).blob.arrayBuffer()
const xml = new XMLSerializer().serializeToString(await zipParts(buf)('word/document.xml'))
const hanging = text =>
  +(
    xml
      .split('</w:p>')
      .find(p => p.includes(text))
      ?.match(/w:hanging="(\d+)"/)?.[1] || 0
  )
o.wordHanging = [hanging('שני: שלישי') > 400, hanging('שני: שלישי') < 3000]
const back = await readDocx(buf)
o.back = []
back.doc.forEach(n => n.textContent.includes('שלישי') && o.back.push([n.attrs.indent2, n.attrs.firstIndent]))

o.find = [
  hangStart('א: ב', 'to::', 0),
  hangStart('א ב', 'to::', 0),
  hangStart('א ב:', 'to::', 0),
  hangStart('אב גד', 'lead', 2),
  hangStart('אב גד', 'lead', 0),
  hangStart('אב גד', true, 2)
]
return o
