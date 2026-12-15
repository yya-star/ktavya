// ייבוא קובצי Word אמיתיים משלושה מקורות (תבנית Word דרך python-docx, LibreOffice, pandoc) וקובץ בעבודת יד
// עם מבנים של Word: פקדי תוכן, שדות, קישורים, שינויים במעקב, תיבת טקסט, הערת שוליים, נוסחה, טבלה מקוננת, מיזוג לגובה, תמונה בתא.
// כל קובץ עובר דרך הממשק: פתיחה → תצוגה מקדימה → המרה לעותק כתביא → העורך.
const { app } = await import('ky/src/ctx.js')
const { readDocx } = await import('ky/src/io/docx.js')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
// מסמכי Word נפתחים במצב תאימות כברירת מחדל; הבדיקה הזו בודקת את מסלול ההמרה (תצוגה מקדימה → עותק כתביא)
app.prefs.docxOpen = 'convert'
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
const summary = d => {
  const o = { blocks: [], tables: [], notes: [], images: 0, breaks: 0 }
  d.forEach(n => {
    if (n.type.name === 'table') {
      o.tables.push(
        n.content.content.map(r =>
          r.content.content.map(
            c =>
              (c.type.name === 'table_header' ? 'H:' : '') +
              c.textContent +
              (c.attrs.colspan > 1 ? '*' + c.attrs.colspan : '') +
              (c.attrs.rowspan > 1 ? '^' + c.attrs.rowspan : '')
          )
        )
      )
      o.blocks.push('table')
    } else if (n.type.name === 'image') {
      o.images++
      o.blocks.push('image' + (n.attrs.caption ? ':' + n.attrs.caption : ''))
    } else if (n.type.name === 'page_break') {
      o.breaks++
      o.blocks.push('page_break')
    } else
      o.blocks.push(
        n.type.name +
          (n.attrs.level ? n.attrs.level : '') +
          (n.type.name.endsWith('list')
            ? ':' +
              (n.attrs.kind || '') +
              ':' +
              n.childCount +
              (n.attrs.cont ? ':cont' : '') +
              (n.attrs.order > 1 ? ':from' + n.attrs.order : '')
            : '') +
          ' ' +
          n.textContent.slice(0, 60)
      )
  })
  d.descendants(n => {
    if (n.type.name === 'note') {
      o.notes.push(n.attrs.sys + ':' + n.textContent)
      return false
    }
    if (n.type.name === 'image' && !o.blocks.includes('image')) o.images++
  })
  return o
}
const out = {}
for (const [name, data] of Object.entries(window.FIX || {})) {
  const r = {}
  try {
    const x = await readDocx(b64(data).buffer)
    r.read = summary(x.doc)
    r.warnings = x.warnings
    r.title = x.title
    r.counts = x.counts
  } catch (e) {
    r.read = 'ERR ' + e.message
  }
  const before = app.tabs.length
  try {
    await F.openFile(new File([b64(data)], name))
  } catch (e) {
    r.open = 'ERR ' + e.message
  }
  await wait(400)
  const pv = document.querySelector('dialog.docx-preview')
  const err = [...document.querySelectorAll('dialog')].find(d => /לא ניתן לפתוח/.test(d.textContent))
  r.errorDialog = err ? err.textContent.slice(0, 160) : null
  r.preview = !!pv
  if (pv) {
    ;[...pv.querySelectorAll('button')].find(b => /המרה/.test(b.textContent)).click()
    await wait(600)
  }
  r.newTab = app.tabs.length - before
  r.editorSame =
    r.newTab === 1 &&
    typeof r.read === 'object' &&
    JSON.stringify(summary(app.view.state.doc).blocks) === JSON.stringify(r.read.blocks)
  for (const d of document.querySelectorAll('dialog')) d.close()
  out[name] = r
}
return out
