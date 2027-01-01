// עותק של מסמך Word פתוח לעימוד (word/wordlayout/copy.js): כל סגנון הערה הוא מערכת, המספור של Word הוא תווית, שום מילה לא חסרה,
// והמסמך, ההיסטוריה, הסימון "לא נשמר", הלשוניות והטיוטות לא משתנים. פסקה שלא נערכה היא אותו אובייקט גם בעותק הבא
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { LayoutCopy, missing, sourceId } = await import('ky/src/word/wordlayout/copy.js')
const { layoutDocument, engineLog } = await import('ky/src/layout/choose.js')
const { drawAll } = await import('ky/src/ui/pages/linepages.js')
const { store } = await import('ky/src/io/storage.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
await F.openFile(new File([b64(window.FIXW['notes4.docx'])], 'notes4.docx'))
await wait(1200)
const { tab } = app,
  source = () => ({ doc: app.view.state.doc, meta: tab.meta, wordPkg: tab.wordPkg })
const drafts = async () => JSON.stringify((await store.allDrafts()).map(d => [d.docId, d.time]).sort())
const still = async () => ({
  doc: JSON.stringify(app.view.state.doc.toJSON()),
  meta: JSON.stringify(tab.meta),
  state: app.view.state,
  dirty: tab.dirty,
  tabs: app.tabs.length,
  drafts: await drafts()
})
// אותו מצב בדיוק של העורך: גם היסטוריית הביטול לא השתנתה
const before = await still()
const maker = new LayoutCopy(),
  copy = await maker.make(source())
const after = await still()
// הציון של ציור בהערה הוא טקסט במסמך, ובעותק המקום שלו ריק
const MARK = /\[תמונה או אובייקט\]|\u2063\u2060*/g
const words = doc => {
  const list = []
  doc.descendants(n => {
    if (n.isText) list.push(...n.text.replace(MARK, '').split(/\s+/).filter(Boolean))
  })
  return list.sort().join(' ')
}
const out = { untouched: Object.fromEntries(Object.keys(before).map(k => [k, before[k] === after[k]])) }
out.systems = copy.meta.systems.map(s => [s.id, s.name, s.role, s.markFmt])
out.sections = copy.meta.layout.sections.filter(s => s.systems.length).map(s => [s.title, s.position, s.systems.join()])
const bySys = {}
copy.doc.descendants(n => {
  if (n.type.name === 'note') bySys[n.attrs.sys] = (bySys[n.attrs.sys] || 0) + 1
})
out.notes = bySys
// התווית היא זו שהעורך מציג
const labels = [],
  shown = []
app.view.state.doc.descendants(n => {
  if (n.attrs.wl) labels.push([n.attrs.id, n.attrs.wl.split('|')[1]])
})
copy.doc.descendants(n => {
  if (n.isTextblock && n.firstChild?.type.name === 'list_mark')
    shown.push([n.attrs.id, n.firstChild.attrs.li.label, n.attrs.indent, n.attrs.firstIndent, n.attrs.wl])
})
out.labels = {
  same: JSON.stringify(labels) === JSON.stringify(shown.map(x => x.slice(0, 2))),
  list: shown.map(x => x.slice(1))
}
// תיבת הטקסט היא אובייקט במסמך, ובעותק הטקסט שלה
const boxes = []
app.view.state.doc.descendants(n => {
  if (n.type.name === 'word_object' && !n.attrs.src && !n.attrs.lost) boxes.push(...n.attrs.label.split(/\s+/))
})
out.words = words(copy.doc) === [...words(app.view.state.doc).split(' '), ...boxes].sort().join(' ')
out.missing = missing(app.view.state.doc)
const ids = doc => {
  const list = []
  doc.descendants(n => {
    if (n.attrs.id) list.push(sourceId(n.attrs.id))
  })
  return list.join()
}
out.ids = ids(copy.doc) === ids(app.view.state.doc)
const page = copy.meta.layout.page,
  mine = tab.meta.layout.page
out.page = ['w', 'h', 'top', 'bottom', 'inner', 'outer'].every(k => page[k] === mine[k])
// עריכה של פסקה אחת
app.view.dispatch(app.view.state.tr.insertText('חדש ', 3))
const next = await maker.make(source())
out.kept = copy.doc.children.filter((n, i) => n === next.doc.child(i)).length === copy.doc.childCount - 1
// העימוד: כל התבניות במנוע השורות, וכל הערה וכל פסקה נמצאות בעמודים
const root = document.createElement('div')
root.style.cssText = 'position:fixed;top:0;right:-30000px;width:2400px;visibility:hidden'
document.body.append(root)
out.layout = {}
for (const template of ['regular', 'mb', 'sa', 'gemara', 'parallel', 'classic']) {
  const { doc, meta } = await maker.make({ ...source(), template })
  const pages = document.createElement('div'),
    was = engineLog.why.length
  const r = await layoutDocument(doc, meta, root, pages, { lazy: () => true })
  drawAll(r)
  const text = r.els.map(e => e.textContent).join(' ')
  const lost = []
  doc.descendants(n => {
    const m = n.isText && /(?:הערה|סיום|פסקה|תא|תיבה)\d+/.exec(n.text)
    if (m && !new RegExp(m[0] + '(?!\\d)').test(text)) lost.push(m[0])
  })
  out.layout[template] = { pages: r.pages.length > 1, lost, fallback: engineLog.why.slice(was) }
}
root.remove()
return out
