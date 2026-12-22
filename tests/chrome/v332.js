// טאב לסוף שורה בפסקה של כמה שורות, ביטול מספור אוטומטי במצב Word, זיהוי קובץ שהשתנה אחרי הפעלה מחדש, ואזהרה על הערות מגיה בהערות שוליים
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId, textStamp } = await import('ky/src/util.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const errs = []
const oe = console.error
console.error = (...a) => {
  errs.push(a.join(' '))
  oe(...a)
}
const o = {}
// טאב לסוף שורה: המספר נשאר בשורה האחרונה של הפסקה, עם קו מנקד ברוחב שנשאר
const long = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const mk = t => S.nodes.paragraph.create({ id: newId(), tabs: '150:end:dot' }, S.text(t))
app.prefs.writeLayout = 'flow'
F.addTab(F.makeTab(S.nodes.doc.create(null, [mk('קצר\t5'), mk(long + long + '\t34')]), newDocMeta('ט')))
app.ui.setView('write')
await w(1500)
const ps = [...app.view.dom.querySelectorAll('p')]
const lh = parseFloat(getComputedStyle(ps[0]).lineHeight)
const tw = p => p.querySelector('.tabch.last')?.getBoundingClientRect().width || 0
o.shortTab = tw(ps[0]) > 40
o.longTab = tw(ps[1]) > 5
o.longLines = Math.round(ps[1].getBoundingClientRect().height / lh)
o.noOverflow = ps.every(p => p.scrollWidth <= p.clientWidth + 1)
// מספור אוטומטי במצב Word: ביטול ראשון מחזיר את "1. " כטקסט, השני מוחק אותו
const { blob } = exportDOCX(
  S.nodes.doc.create(null, [
    S.nodes.paragraph.create({ id: newId() }, S.text('שורה ראשונה')),
    S.nodes.paragraph.create({ id: newId() })
  ]),
  newDocMeta('w'),
  {}
)
await F.openWord(new File([await blob.arrayBuffer()], 'a.docx'))
await w(1500)
const v = app.view
o.word = !!app.meta.word
const last = () => v.state.doc.lastChild
v.dispatch(v.state.tr.setSelection(v.state.selection.constructor.atEnd(v.state.doc)).insertText('1.'))
const at = v.state.selection.from
const handled = v.someProp('handleTextInput', f => f(v, at, at, ' '))
await w(200)
o.list = !!handled && last().textContent === '' && !!(last().attrs.wnum || last().type.name !== 'paragraph')
const { undo } = await import('prosemirror-history')
undo(app.view.state, app.view.dispatch)
await w(200)
o.undo1 = last().textContent === '1. '
undo(app.view.state, app.view.dispatch)
await w(200)
o.undo2 = last().textContent === ''
// קובץ שהשתנה מחוץ לעורך אחרי הפעלה מחדש (אין lastWritten, יש חתימה מהטיוטה)
let disk = 'ישן',
  wrote = null
const handle = {
  name: 'x.ktav',
  getFile: async () => ({ text: async () => disk, lastModified: 1, size: disk.length }),
  createWritable: async () => ({
    write: async t => {
      wrote = typeof t === 'string' ? t : await new Blob([t]).text()
      disk = wrote
    },
    close: async () => {}
  })
}
const tab = F.makeTab(S.nodes.doc.create(null, [mk('בדיקה')]), newDocMeta('ט'), { handle, textSig: textStamp('ישן') })
const { saveCurrent } = await import('ky/src/io/fileops/save.js')
disk = 'שונה'
const r1 = await saveCurrent(tab, { quiet: true })
o.changedStops = r1 === null && wrote === null
disk = 'ישן'
await saveCurrent(tab, { quiet: true })
o.sameWrites = !!wrote && tab.lastWritten === wrote
document.querySelectorAll('.toast').forEach(t => t.remove())
// הערת מגיה בתוך הערת שוליים: הקובץ נכתב, ובדוח יש אזהרה
const meta = newDocMeta('c')
meta.settings.comments = [{ id: 'c1', text: 'לבדוק', author: 'מגיה', time: Date.now() }]
const foot = meta.systems.find(s => s.role === 'foot') || meta.systems[0]
const note = S.nodes.note.create({ id: newId('n'), sys: foot.id }, [
  S.text('הערה '),
  S.text('מוערת', [S.marks.comment.create({ id: 'c1' })])
])
const ex = exportDOCX(
  S.nodes.doc.create(null, [S.nodes.paragraph.create({ id: newId() }, [S.text('טקסט '), note])]),
  meta,
  {}
)
o.warn = ex.report.some(x => x.includes('LibreOffice'))
const ex2 = exportDOCX(
  S.nodes.doc.create(null, [
    S.nodes.paragraph.create({ id: newId() }, [S.text('טקסט', [S.marks.comment.create({ id: 'c1' })])])
  ]),
  meta,
  {}
)
o.noWarn = !ex2.report.some(x => x.includes('LibreOffice'))
o.errs = errs.length ? errs.slice(0, 3).join(' | ') : 0
return o
