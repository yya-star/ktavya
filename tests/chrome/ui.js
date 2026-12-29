// ממשק בלחיצות אמיתיות: מצבי תצוגה F5–F8, חלונית צד (✕, Ctrl+\, לשונית שליפה, שורת המצב), סרגל העמודים
// (תבנית, זום, התאמה, שני עמודים, סנכרון, מעבר לעמוד, שורת מידע), סרגל גישה מהירה, לשוניות + וסגירה, פלטת פקודות F2
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { runCommand } = await import('ky/src/commands.js')
window.__ce = []
{
  const ce = console.error
  console.error = (...a) => {
    window.__ce.push(a.map(x => (x && x.stack ? x.stack.split('\n').slice(0, 3).join(' | ') : String(x))).join(' '))
    ce(...a)
  }
}
window.print = () => {
  window.__printed = (window.__printed || 0) + 1
}
const out = {}
const T = async (k, f) => {
  try {
    out[k] = await f()
  } catch (e) {
    out[k] = 'THROW ' + e.message
  }
}
const vis = s => {
  const e = document.querySelector(s)
  return !!(e && e.getClientRects().length && getComputedStyle(e).display !== 'none' && !e.classList.contains('hidden'))
}
const key = (k, o = {}) => {
  const t = document.activeElement || document.body
  t.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o }))
}
const e = example('mb-left')
addTab(makeTab(e.doc, e.meta))
await w(500)
await T('views', async () => {
  const r = {}
  app.view.focus()
  for (const [k, name] of [
    ['F5', 'write'],
    ['F6', 'split'],
    ['F7', 'pages'],
    ['F8', 'notes']
  ]) {
    key(k)
    await w(700)
    r[k] = [
      app.prefs.view,
      vis('.paper') || vis('.ProseMirror'),
      vis('.pages-wrap') || vis('.pages'),
      vis('.desk-card') || vis('.notesdesk')
    ]
  }
  key('F8')
  await w(500)
  r.back = app.prefs.view
  for (const name of ['view_write', 'view_split', 'view_pages', 'view_notes']) {
    runCommand(name)
    await w(400)
    r[name] = app.prefs.view
  }
  app.ui.setView('split')
  await w(1500)
  return r
})
await T('side', async () => {
  const r = {}
  app.prefs.outline = true
  app.ui.setView('split')
  await w(300)
  const x = document.querySelector('.outline .ol-close')
  r.hasX = !!x
  if (x) {
    x.click()
    await w(300)
    r.afterX = app.prefs.outline
  }
  app.view.focus()
  key('\\', { ctrlKey: true })
  await w(300)
  r.ctrlBackslash = app.prefs.outline
  const h = document.querySelector('.side-handle')
  r.handle = !!h
  if (h) {
    h.click()
    await w(400)
    r.afterHandle = app.prefs.outline
    h.click()
    await w(400)
    r.afterHandle2 = app.prefs.outline
  }
  const sb = [...document.querySelectorAll('.statusbar button, .status button')].find(b =>
    b.textContent.includes('חלונית')
  )
  r.statusBtn = !!sb
  if (sb) {
    sb.click()
    await w(300)
    r.afterStatus = app.prefs.outline
  }
  if (!app.prefs.outline) {
    runCommand('outline')
    await w(200)
  }
  runCommand('outline')
  await w(200)
  r.cmd = app.prefs.outline
  runCommand('outline')
  await w(200)
  const tabs = [...document.querySelectorAll('.outline button')]
    .filter(b => !b.classList.contains('ol-close'))
    .slice(0, 5)
    .map(b => b.textContent.trim())
  r.sideTabs = tabs
  return r
})
await T('pageshead', async () => {
  app.ui.setView('pages')
  await w(2500)
  const r = {}
  const head = document.querySelector('.pages-head')
  if (!head) return 'nohead'
  const sel = head.querySelector('select')
  r.tplOptions = sel ? sel.options.length : 0
  // זום ידני (ברירת המחדל – התאמה לרוחב החלונית), כדי שההגדלה, ההקטנה וההתאמה יימדדו מאותה נקודה
  app.pv.setZoom(0.6)
  const z = head.querySelector('.zoomv')
  const zb = z?.textContent
  ;[...head.querySelectorAll('button')].find(b => b.title === 'הגדלה')?.click()
  await w(200)
  r.zoomIn = [zb, z?.textContent]
  ;[...head.querySelectorAll('button')].find(b => b.title === 'הקטנה')?.click()
  await w(200)
  r.zoomBack = z?.textContent
  ;[...head.querySelectorAll('button')].find(b => b.title === 'התאמה לרוחב')?.click()
  await w(200)
  r.fitChanged = z?.textContent !== zb
  const sp = [...head.querySelectorAll('button')].find(b => b.title === 'עמודים זה לצד זה')
  sp?.click()
  await w(300)
  r.spread = document.querySelector('.pages-wrap')?.classList.contains('spread')
  sp?.click()
  await w(200)
  const sy = [...head.querySelectorAll('button')].find(b => b.title?.startsWith('סנכרון'))
  sy?.click()
  await w(200)
  r.sync = sy?.classList.contains('on')
  sy?.click()
  ;[...head.querySelectorAll('button')].find(b => b.title?.startsWith('הדפסה'))?.click()
  await w(300)
  r.print = window.__printed || 0
  const info = head.querySelector('.info')?.textContent || document.querySelector('.pages-foot .info')?.textContent
  r.info = /\d/.test(info || '')
  const pi = head.querySelector('.page-jump input')
  if (pi) {
    pi.value = '2'
    head.querySelector('.page-jump').requestSubmit()
    await w(400)
    r.jump = true
  }
  if (sel) {
    sel.value = 'gemara'
    sel.dispatchEvent(new Event('change'))
    await w(3000)
    r.tplChanged =
      JSON.stringify(app.meta.layout).includes('gemara') ||
      app.meta.template === 'gemara' ||
      app.meta.layout?.template === 'gemara'
    r.pagesAfter = document.querySelectorAll('.pages-wrap article.page').length > 0
  }
  const more = [...head.querySelectorAll('button')].find(b => b.title === 'אפשרויות תצוגת העמודים')
  if (more) {
    more.click()
    await w(200)
    const it = [...document.querySelectorAll('.menu button, .menu [role=menuitem], .menu div')].find(x =>
      x.textContent.includes('למטה')
    )
    it?.click()
    await w(200)
    r.infoBottom = vis('.pages-foot .info')
    more.click()
    await w(200)
    ;[...document.querySelectorAll('.menu button, .menu [role=menuitem], .menu div')]
      .find(x => x.textContent.includes('למעלה'))
      ?.click()
    await w(200)
  }
  return r
})
await T('quick', async () => {
  const q = [...document.querySelectorAll('.qa button, .quick button, .qat button')]
  const r = { n: q.length, titles: q.map(b => (b.title || '').split(' ')[0]) }
  const before = app.view.state.doc
  const S = app.view.state.schema
  app.view.dispatch(app.view.state.tr.insertText('זמני', 1))
  await w(600)
  q.find(b => (b.title || '').startsWith('ביטול'))?.click()
  await w(200)
  r.undo = app.view.state.doc.eq(before)
  q.find(b => (b.title || '').startsWith('ביצוע'))?.click()
  await w(200)
  r.redo = !app.view.state.doc.eq(before)
  return r
})
await T('tabs', async () => {
  const n0 = app.tabs.length
  const plus = document.querySelector('.newtab')
  plus?.click()
  await w(500)
  const d = document.querySelector('.dlg')
  const b = d && [...d.querySelectorAll('button')].find(x => x.classList.contains('pri'))
  b && b.click()
  await w(500)
  const n1 = app.tabs.length
  for (const d of document.querySelectorAll('.dlg-back')) d.remove()
  const tabsEl = [...document.querySelector('.doctabs').children]
  const r = { plus: n1 - n0, tabEls: tabsEl.length >= n1 }
  const x = [...document.querySelectorAll('.doctabs .dt-x')].at(-1)
  r.hasClose = !!x
  if (x) {
    x.click()
    await w(500)
    for (const d of document.querySelectorAll('.dlg-back')) d.remove()
    r.closed = n1 - app.tabs.length
  }
  return r
})
await T('palette', async () => {
  app.view.focus()
  key('F2')
  await w(300)
  const p = document.querySelector('.palette input, .pal input')
  const r = { open: !!p }
  if (p) {
    p.value = 'הדגשה'
    p.dispatchEvent(new Event('input'))
    await w(200)
    r.items = document.querySelectorAll('.pl-item').length
    key('Escape')
    p.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await w(200)
  }
  r.closed = !vis('.palette')
  return r
})
// בדיקת התאימות שומרת על תמונת הסרגל הישן. ברירת המחדל החדשה נבדקת ב־ux-navigation.
app.prefs.uxNavigation = false
app.emit('ribbon')
await T('ribbonTabs', async () => {
  const r = {}
  for (const t of document.querySelectorAll('.rtab')) {
    t.click()
    await w(80)
    // אחרי החלון של "קובץ" הלשונית הפעילה עדיין "בית" – לחיצה עליה מקפלת את הרצועה
    if (document.querySelector('.ribbon.collapsed')) {
      t.click()
      await w(80)
    }
    // מראה אופיס: "קובץ" נפתח כחלון מלא – סופרים את הכפתורים שבו וסוגרים
    const bs = document.querySelector('.backstage')
    r[t.textContent.trim()] = bs
      ? bs.querySelectorAll('button[data-cmd]').length
      : [...document.querySelectorAll('.rgroup button')].filter(b => b.getClientRects().length).length
    bs?.querySelector('.bs-back').click()
  }
  return r
})
out.consoleErrors = window.__ce
return out
