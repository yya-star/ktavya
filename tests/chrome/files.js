// קבצים: שמירה בשם ושמירה (דרך File System Access מדומה), אימות הכתיבה, שינוי מבחוץ, שמירה אוטומטית,
// פתיחה מחדש של הקובץ (התוכן וההגדרות זהים), פתיחת txt/md/html, קובץ פגום → חילוץ טקסט, טיוטות, גיבוי ושחזור, ייצוא HTML/TXT/MD
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const { example } = await import('ky/src/doc/examples.js')
const S = await import('ky/src/io/storage.js')
const { runCommand } = await import('ky/src/commands.js')
const out = {}
const T = async (k, f) => {
  try {
    out[k] = await f()
  } catch (e) {
    out[k] = 'THROW ' + (e.stack || e.message).split('\n').slice(0, 2).join(' ')
  }
}
// קובץ מדומה בזיכרון
const disk = {}
const mkHandle = name => ({
  kind: 'file',
  name,
  async getFile() {
    return new File([disk[name] ?? ''], name)
  },
  async createWritable() {
    let buf = ''
    return {
      async write(d) {
        buf += typeof d === 'string' ? d : await new Blob([d]).text()
      },
      async close() {
        disk[name] = buf
      }
    }
  },
  async queryPermission() {
    return 'granted'
  },
  async requestPermission() {
    return 'granted'
  }
})
let nextName = 'בדיקה.ktav'
window.showSaveFilePicker = async () => mkHandle(nextName)
window.showOpenFilePicker = async () => [mkHandle(nextName)]
const downloads = []
const realDl = HTMLAnchorElement.prototype.click
HTMLAnchorElement.prototype.click = function () {
  downloads.push(this.download)
}
const toasts = () => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | ')
const e = example('writing')
F.addTab(F.makeTab(e.doc, e.meta))
await w(500)
const orig = app.view.state.doc,
  origMeta = JSON.stringify(app.meta.systems)
await T('saveAs', async () => {
  await F.saveAs()
  await w(300)
  const t = disk['בדיקה.ktav'] || ''
  const p = S.parseFile(t)
  return {
    written: t.length > 1000,
    generator: /כתביא/.test(t),
    format: JSON.parse(t).format,
    eq: p.doc.eq(orig),
    fileName: app.tab.fileName,
    toast: /נשמר ואומת/.test(toasts())
  }
})
await T('save', async () => {
  app.view.dispatch(app.view.state.tr.insertText('תוספת ', 3))
  await w(100)
  const before = disk['בדיקה.ktav']
  await F.save()
  await w(300)
  return { changed: disk['בדיקה.ktav'] !== before, has: disk['בדיקה.ktav'].includes('תוספת'), dirty: app.tab.dirty }
})
await T('external', async () => {
  disk['בדיקה.ktav'] = disk['בדיקה.ktav'].replace('תוספת', 'שינוי מבחוץ')
  app.view.dispatch(app.view.state.tr.insertText('עוד ', 3))
  // שמירה ידנית כשהקובץ השתנה מבחוץ: שאלה (עותק נפרד / דריסה / ביטול). בוחרים ביטול – הקובץ לא נדרס
  const saving = F.save()
  let dlg = null
  for (let i = 0; i < 40 && !dlg; i++) {
    await w(100)
    dlg = [...document.querySelectorAll('.dlg')].find(d => /השתנה מחוץ/.test(d.textContent))
  }
  ;[...(dlg?.querySelectorAll('button') || [])].find(b => b.textContent.trim() === 'ביטול')?.click()
  await saving
  await w(300)
  return { kept: disk['בדיקה.ktav'].includes('שינוי מבחוץ'), toast: !!dlg }
})
await T('autosave', async () => {
  const n = 'אוטומטי.ktav'
  nextName = n
  await F.saveAs()
  await w(200)
  app.view.dispatch(app.view.state.tr.insertText('אוטו ', 3))
  app.tab.dirty = true
  await F.autoSaveAll()
  await w(300)
  return { written: (disk[n] || '').includes('אוטו'), dirty: app.tab.dirty, prefDefault: app.prefs.autosaveMin ?? 5 }
})
await T('reopen', async () => {
  const t = disk['אוטומטי.ktav']
  const p = S.parseFile(t)
  const n0 = app.tabs.length
  nextName = 'אוטומטי.ktav'
  // אותו docId פתוח בלי שינויים → מחליף את הלשונית; לכן משנים את docId כדי לפתוח לשונית חדשה
  const j = JSON.parse(t)
  j.docId = 'd_reopen_test'
  await F.openText(JSON.stringify(j), 'פתוח.ktav')
  await w(300)
  return {
    newTab: app.tabs.length - n0,
    eq: app.view.state.doc.eq(p.doc),
    systems: JSON.stringify(app.meta.systems) === origMeta,
    title: app.meta.title
  }
})
await T('plain', async () => {
  const r = {}
  for (const [n, t] of [
    ['a.txt', 'שורה ראשונה\n\nשורה שנייה'],
    ['b.md', '# כותרת\n\nפסקה **מודגשת**\n\n- פריט'],
    ['c.html', '<h1>כותרת</h1><p>פסקה <b>מודגשת</b></p>']
  ]) {
    const n0 = app.tabs.length
    await F.openText(t, n)
    await w(200)
    const d = app.view.state.doc
    const types = []
    d.forEach(x => types.push(x.type.name))
    r[n] = { tab: app.tabs.length - n0, types, text: d.textContent }
  }
  return r
})
await T('corrupt', async () => {
  await F.openText(
    '{"format":"ktav-yad","doc":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"טקסט שניצל"}]}]',
    'שבור.ktav'
  )
  await w(200)
  const d = [...document.querySelectorAll('.dlg')].at(-1)
  const title = d?.getAttribute('aria-label')
  const b = d && [...d.querySelectorAll('button')].find(x => /חילוץ/.test(x.textContent))
  b && b.click()
  await w(300)
  return { title, salvaged: app.view.state.doc.textContent.includes('טקסט שניצל') }
})
await T('drafts', async () => {
  await F.saveDraft(app.tab)
  const all = await S.store.allDrafts()
  runCommand('library')
  await w(400)
  const d = [...document.querySelectorAll('.dlg')].at(-1)
  const rows = d ? d.querySelectorAll('button').length : 0
  for (const x of document.querySelectorAll('.dlg-back')) x.remove()
  return { n: all.length >= 3, dialogRows: rows > 3 }
})
await T('backup', async () => {
  const A = await import('ky/src/io/archive.js')
  let text = null
  const orig = S.downloadText
  downloads.length = 0
  await A.backup()
  await w(300)
  return { downloaded: downloads.some(x => /גיבוי/.test(x) && /\.kybackup$/.test(x)) }
})
await T('exports', async () => {
  const X = await import('ky/src/io/export.js')
  const ex = example('writing')
  const S2 = app.view.state.schema
  const tbl = S2.nodes.table.create(null, [
    S2.nodes.table_row.create(null, [
      S2.nodes.table_header.create(null, S2.nodes.paragraph.create(null, S2.text('א'))),
      S2.nodes.table_header.create(null, S2.nodes.paragraph.create(null, S2.text('ב')))
    ]),
    S2.nodes.table_row.create(null, [
      S2.nodes.table_cell.create(null, S2.nodes.paragraph.create(null, S2.text('1'))),
      S2.nodes.table_cell.create(null, S2.nodes.paragraph.create(null, S2.text('2')))
    ])
  ])
  const doc = S2.nodes.doc.create(null, [...ex.doc.content.content.slice(0, 3), tbl])
  const html = X.exportHTML(doc, ex.meta),
    txt = X.exportText(doc, ex.meta),
    md = X.exportText(doc, ex.meta, true)
  return {
    html: [/<html/i.test(html), /<table/.test(html), /dir="rtl"|direction:\s*rtl/.test(html), html.length > 2000],
    txt: [txt.includes('פסקה 1'), !/</.test(txt)],
    md: [/^# /m.test(md), /\| *א *\| *ב *\|/.test(md), /\|\s*-+/.test(md), /\[\^/.test(md)]
  }
})
HTMLAnchorElement.prototype.click = realDl
return out
