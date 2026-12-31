// ביאורים בטורים בפריסת הדפסה: מערכת בשני טורים – הבלוק בטורים, העמודים בגובה שווה (בלי גלישה),
// כל הביאורים מוצגים, וביאור ארוך מתחלק בין עמודים; הערות שוליים בטורים גם בקובץ Word
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { sampleDoc } = await import('ky/src/doc/sample.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { noteColsOf } = await import('ky/src/doc/model.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const d = sampleDoc()
PL.applyNewDocLayout(d.meta)
d.meta.settings.printLayout = true
const s1 = d.meta.systems.find(x => x.id === 's1')
s1.pwCols = 2
const N = schema.nodes
const paras = []
let notes = 0
for (let i = 0; i < 40; i++) {
  const len = i % 9 === 4 ? 30 : 2 + (i % 4)
  notes++
  paras.push(
    N.paragraph.create({ id: newId() }, [
      schema.text('פסקה ' + (i + 1) + ' בגוף החיבור עם טקסט רגיל שממלא שורה או שתיים בעמוד. '.repeat(2)),
      N.note.create(
        { id: newId('n'), sys: 's1' },
        schema.text('ביאור ' + (i + 1) + ' ' + 'מילים בביאור הזה '.repeat(len))
      )
    ])
  )
}
F.addTab(F.makeTab(d.doc.type.create(d.doc.attrs, paras), d.meta))
document.querySelectorAll('.dlg').forEach(x => x.closest('.dlg-wrap,.overlay')?.remove())
app.prefs.writeLayout = 'pages'
app.ui.setView('split')
await w(300)
app.ui.setView('write')
await Promise.race([new Promise(r => app.once('pagewrite', r)), w(8000)])
await w(2500)
const blocks = [...document.querySelectorAll('.pw-notes>.pw-sys[data-sys="s1"]')]
o.cols = blocks.length ? getComputedStyle(blocks[0]).columnCount : null
// בלוק עם כמה ביאורים מתפרס על שני טורים
o.twoColumns = blocks.some(
  b => new Set([...b.querySelectorAll('.pw-row')].map(r => Math.round(r.getBoundingClientRect().left / 20))).size >= 2
)
// גובה כל עמוד (בין הרווחים שבין העמודים) – שווה בכל העמודים המלאים
const ends = [...document.querySelectorAll('.pw-end')]
const hs = []
for (let k = 1; k < ends.length - 1; k++)
  hs.push(
    ends[k].querySelector('.pw-foot').getBoundingClientRect().bottom -
      ends[k - 1].querySelector('.pw-gap').getBoundingClientRect().bottom
  )
o.pages = ends.length > 3
o.sameHeight = hs.length > 1 && Math.max(...hs) - Math.min(...hs) < 2
const shown = new Set(
  [...document.querySelectorAll('.pw-notes [data-nid], .pw-notes .pw-row[data-id]')].map(
    e => e.dataset.nid || e.dataset.id
  )
)
o.allShown = shown.size >= notes || document.querySelectorAll('.pw-notes .pw-row').length >= notes
o.split = document.querySelectorAll('.pw-notes .pw-clip').length > 0
// טור אחד = כמו קודם
o.oneCol =
  noteColsOf(d.meta, { role: 'main' }) === 1 && noteColsOf({ settings: { footCols: 2 } }, { role: 'foot' }) === 2
return o
