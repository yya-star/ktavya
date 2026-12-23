// "רק בשימוש" לא מסתיר סגנונות תו בשימוש, שם המערכת על קו המפריד בתצוגת דפים, בורר גופנים עם דוגמה,
// אפשרויות הדבקה (שמירה/התאמה/טקסט בלבד), חזרה למקום הקודם (Ctrl+Alt+Z), קבצים אחרונים (נעיצה, מיון, הסרה).
// usage: node v316.js <KtavYad.html>
const puppeteer = require('puppeteer-core')
const w = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud316-' + Date.now()
  })
  const errs = [],
    out = {}
  const p = await b.newPage()
  await p.setViewport({ width: 1500, height: 900 })
  p.on('pageerror', e => errs.push(String(e).slice(0, 150)))
  p.on('dialog', d => d.accept())
  await p.goto('file://' + process.argv[2])
  await w(3000)
  const setDoc = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const { TextSelection } = await import('prosemirror-state')
      const S = app.view.state.schema,
        N = S.nodes
      const long = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
      const ps = []
      for (let i = 0; i < 20; i++)
        ps.push(
          N.paragraph.create({ id: 'p' + i }, [
            S.text(long.repeat(3)),
            N.note.create({ id: 'n' + i, sys: 's1' }, S.text('ביאור ' + i))
          ])
        )
      ps[2] = N.paragraph.create({ id: 'px' }, [
        S.text('מילה '),
        S.text('דיבור', [S.marks.dibur.create()]),
        S.text(' סוף')
      ])
      app.view.dispatch(app.view.state.tr.replaceWith(0, app.view.state.doc.content.size, ps))
      app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, 3)))
      app.view.focus()
    })
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    app.ui.setView('write')
    app.ui.writeLayout('flow')
  })
  await w(500)
  await setDoc()
  await w(300)
  // 1. חלונית סגנונות, רק בשימוש
  out.pane = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    app.ui.stylesPane ? app.ui.stylesPane() : (await import('ky/src/commands.js')).runCommand('styles_pane')
    await new Promise(r => setTimeout(r, 500))
    const cb = document.querySelector('.sp-used input')
    if (!cb) return 'no pane'
    cb.checked = true
    cb.dispatchEvent(new Event('change'))
    await new Promise(r => setTimeout(r, 200))
    const sec = [...document.querySelectorAll('.sp-sec')].map(x => x.textContent)
    const names = [...document.querySelectorAll('.sp-row .sp-kind')]
      .filter(k => k.textContent === 'a')
      .map(k => k.previousSibling.textContent)
    cb.checked = false
    cb.dispatchEvent(new Event('change'))
    return {
      sec,
      usedChars: names.length,
      allChars: [...document.querySelectorAll('.sp-row .sp-kind')].filter(k => k.textContent === 'a').length
    }
  })
  // 2. שם המערכת על קו המפריד
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    app.ui.writeLayout('pages')
  })
  await w(1500)
  out.sep = await p.evaluate(() => {
    const h = document.querySelector('.pw-shead')
    return h
      ? {
          onLine: h.classList.contains('name-on-line'),
          text: h.querySelector('.pw-sep .pw-sname')?.textContent || null,
          row: !!h.querySelector('.pw-stitle')
        }
      : null
  })
  out.sepLabelOwn = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    app.meta.systems.find(s => s.id === 's1').sepLabel = 'טקסט'
    app.metaChanged()
    await new Promise(r => setTimeout(r, 1500))
    const h = [...document.querySelectorAll('.pw-shead')].find(
      x => x.querySelector('.sep-text')?.textContent === 'טקסט'
    )
    const r = !!h && !h.classList.contains('name-on-line')
    delete app.meta.systems.find(s => s.id === 's1').sepLabel
    app.metaChanged()
    return r
  })
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    app.ui.writeLayout('flow')
  })
  await w(500)
  // 3. בורר גופנים
  out.font = await p.evaluate(async () => {
    const s = document.querySelector('.ribbon select[data-k=font]')
    s.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }))
    await new Promise(r => setTimeout(r, 400))
    const rows = [...document.querySelectorAll('.fp-row')],
      groups = document.querySelectorAll('.fp-group').length
    const sampleFont = rows.find(r => r.dataset.f)?.querySelector('.fp-sample')?.style.fontFamily || ''
    const q = document.querySelector('.fp-search')
    q.value = 'דוד'
    q.dispatchEvent(new Event('input'))
    const filtered = document.querySelectorAll('.fp-row').length
    let changed = null
    s.addEventListener('change', () => (changed = s.value), { once: true })
    document.querySelector('.fp-row').click()
    return {
      rows: rows.length,
      groups,
      sample: !!sampleFont,
      filtered,
      changed,
      closed: !document.querySelector('.fp-box')
    }
  })
  // 4. הדבקה
  out.paste = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const { TextSelection } = await import('prosemirror-state')
    const v = app.view
    const S = v.state.schema
    v.dispatch(
      v.state.tr.replaceWith(0, v.state.doc.content.size, S.nodes.paragraph.create({ id: 'a' }, S.text('התחלה. ')))
    )
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, v.state.doc.content.size - 1)))
    v.focus()
    const dt = new DataTransfer()
    dt.setData('text/html', '<p><span style="color:red"><b>מודגש</b> אדום</span></p><p>שנייה</p>')
    dt.setData('text/plain', 'מודגש אדום\nשנייה')
    v.dom.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
    await new Promise(r => setTimeout(r, 200))
    const marks = () => {
      const m = new Set()
      v.state.doc.descendants(n => {
        if (n.isText) n.marks.forEach(x => m.add(x.type.name))
      })
      return [...m].sort().join(',')
    }
    const r = { text: v.state.doc.textContent, marks: marks(), btn: !!document.querySelector('.paste-opt') }
    document.querySelector('.paste-opt').click()
    await new Promise(r => setTimeout(r, 150))
    const items = [...document.querySelectorAll('.menu .mi')]
    r.items = items.map(x => x.textContent.trim())
    items[2].click()
    await new Promise(r => setTimeout(r, 150))
    r.textOnly = { text: v.state.doc.textContent, marks: marks(), paras: v.state.doc.childCount }
    document.querySelector('.paste-opt').click()
    await new Promise(r => setTimeout(r, 150))
    ;[...document.querySelectorAll('.menu .mi')][0].click()
    await new Promise(r => setTimeout(r, 150))
    r.keep = { text: v.state.doc.textContent, marks: marks() }
    v.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true }))
    r.goneOnKey = !document.querySelector('.paste-opt')
    // הדבקה פנימית: "בלי הביאורים"
    const N = S.nodes
    v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, N.paragraph.create({ id: 'b' }, S.text('יעד '))))
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, v.state.doc.content.size - 1)))
    const dt2 = new DataTransfer()
    dt2.setData('text/html', '<p data-pm-slice="1 1 []">x</p>')
    dt2.setData('text/plain', 'x')
    r.internalItems = null
    const { PasteFilters } = await import('ky/src/editor/paste.js')
    const sl = new (await import('prosemirror-model')).Slice(
      (await import('prosemirror-model')).Fragment.from([
        S.text('טקסט'),
        N.note.create({ id: 'nn', sys: 's1' }, S.text('ביאור'))
      ]),
      0,
      0
    )
    r.internalItems = PasteFilters.variants(sl, 'טקסט', true, v.state.doc).map(
      x => x.id + ':' + x.slice.content.childCount
    )
    return r
  })
  // 5. חזרה למקום הקודם
  await setDoc()
  await w(200)
  out.nav = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const { TextSelection } = await import('prosemirror-state')
    const { runCommand } = await import('ky/src/commands.js')
    const v = app.view
    const go = pos => v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pos)))
    go(5)
    go(2000)
    go(4000)
    const r = []
    runCommand('nav_back')
    r.push(v.state.selection.head)
    runCommand('nav_back')
    r.push(v.state.selection.head)
    // אחרי עריכה לפני המקום – המקום ממופה
    go(3000)
    v.dispatch(v.state.tr.insertText('אבג', 3000))
    go(10)
    go(4500)
    v.dispatch(v.state.tr.insertText('XX', 1))
    runCommand('nav_back')
    r.push(v.state.selection.head)
    return { seq: r }
  })
  // 6. קבצים אחרונים
  out.recent = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const R = await import('ky/src/io/fileops/recent.js')
    app.prefs.recentFiles = []
    const fake = (path, name) => ({ handle: { disk: true, path, name }, meta: { title: name } })
    R.noteRecent(fake('C:\\a\\one.ktav', 'one.ktav'))
    await new Promise(r => setTimeout(r, 5))
    R.noteRecent(fake('C:\\a\\two.ktav', 'two.ktav'))
    await new Promise(r => setTimeout(r, 5))
    R.noteRecent(fake('C:\\b\\three.ktav', 'three.ktav'))
    const order1 = R.recentFiles().map(f => f.name)
    R.togglePin('C:\\a\\one.ktav')
    const order2 = R.recentFiles().map(f => f.name)
    R.noteRecent(fake('c:\\A\\TWO.ktav', 'TWO.ktav'))
    const n = R.recentFiles().length
    for (let i = 0; i < 30; i++) R.noteRecent(fake('C:\\x\\f' + i + '.ktav', 'f' + i))
    const capped = R.recentFiles().length,
      pinnedKept = R.recentFiles()[0].name
    R.forgetRecent('C:\\a\\one.ktav')
    const afterForget = R.recentFiles().some(f => f.name === 'one.ktav')
    const { runCommand } = await import('ky/src/commands.js')
    runCommand('recent_files')
    await new Promise(r => setTimeout(r, 500))
    const rows = document.querySelectorAll('.rc-row').length
    document.querySelector('.dlg-x')?.click()
    return { order1, order2, dedupe: n, capped, pinnedKept, afterForget, rows }
  })
  out.errors = errs
  console.log(JSON.stringify(out, null, 1))
  await b.close()
})()
