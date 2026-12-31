// רשימת גופנים בקבוצות (מוטמעים / עבריים / כל השפות, מתוך fonts.js של המפעיל), סגנונות (בשימוש / עוד, סגנון חדש מהפסקה – גם במסמך Word ונשמר ל־styles.xml),
// רשימות Word חדשות (מספור, רמות ב־Tab, Enter בפריט ריק, התחלה מחדש) ונשמרות ל־numbering.xml, ותווי תבליט לפי גופן.
const puppeteer = require('puppeteer-core')
const fs = require('fs'),
  path = require('path')
;(async () => {
  const html = process.argv[2]
  const dir = '/tmp/ky212-' + Date.now()
  fs.mkdirSync(dir, { recursive: true })
  fs.copyFileSync(html, dir + '/KtavYad.html')
  fs.writeFileSync(
    dir + '/fonts.js',
    'window.__kySysFonts=[{"f":"DejaVu Sans","he":true},{"f":"Lato","he":false},{"f":"David","he":true,"n":"דוד"},{"f":"Zz Hebrew Test","he":true,"n":"בדיקה"}];'
  )
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud212-' + Date.now()
  })
  const p = await b.newPage()
  await p.setViewport({ width: 1400, height: 1000 })
  const errs = []
  p.on('pageerror', e => errs.push(String(e)))
  await p.goto(require('url').pathToFileURL(path.resolve(dir, 'KtavYad.html')).href)
  await new Promise(r => setTimeout(r, 3000))
  const fx = fs.readFileSync(path.join(__dirname, '../fixtures/wordmode/wordstyles.docx')).toString('base64')
  const r = await p.evaluate(async fx => {
    const { app } = await import('ky/src/ctx.js')
    const { runCommand } = await import('ky/src/commands.js')
    const F = await import('ky/src/io/fileops.js')
    const w = ms => new Promise(r => setTimeout(r, ms))
    const { TextSelection } = await import('prosemirror-state')
    const out = {}
    const groups = s =>
      [...s.querySelectorAll('optgroup')].map(g => g.label + ': ' + [...g.children].map(o => o.textContent).join(', '))
    out.fonts = groups(document.querySelector('.ribbon select[data-k=font]'))
    const { bulletChar } = await import('ky/src/word/wordimport.js')
    out.bullets = [
      ['', 'Symbol'],
      ['', 'Symbol'],
      ['', 'Symbol'],
      ['', 'Wingdings'],
      ['', 'Wingdings'],
      ['o', 'Courier New'],
      ['–', 'Arial']
    ]
      .map(([c, f]) => bulletChar(c, f))
      .join(' ')
    // בורר הסגנון ברצועה קיים במראה הקלאסי (במראה אופיס – גלריית הסגנונות)
    app.prefs.look = 'classic'
    app.applyTheme()
    app.emit('ribbon')
    await w(200)
    const sel = () => document.querySelector('.ribbon select[data-k=styles]')
    const v0 = app.view
    v0.dispatch(v0.state.tr.setSelection(TextSelection.atEnd(v0.state.doc)))
    v0.focus()
    document.execCommand('insertText', false, 'פסקה לבדיקה')
    const newStyle = async name => {
      runCommand('style_new')
      await w(250)
      const inp = document.querySelector('.dlg input[type=text]')
      inp.value = name
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
      await w(300)
    }
    await newStyle('הסגנון שלי')
    out.newStyle = app.meta.styles.para[app.view.state.selection.$from.parent.attrs.style]?.name
    sel().dispatchEvent(new MouseEvent('mousedown'))
    out.styles = groups(sel())
    // Word
    const bin = atob(fx),
      u = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i)
    await F.openWord(new File([u], 't.docx'))
    await w(400)
    sel().dispatchEvent(new MouseEvent('mousedown'))
    out.wordStyles = groups(sel())
    const v = app.view
    v.dispatch(v.state.tr.setSelection(TextSelection.atStart(v.state.doc)))
    await newStyle('חדש בוורד')
    v.dispatch(v.state.tr.setSelection(TextSelection.atEnd(v.state.doc)))
    v.focus()
    const key = async k => {
      document.activeElement.dispatchEvent(
        new KeyboardEvent('keydown', { key: k, code: k, bubbles: true, cancelable: true })
      )
      await w(60)
    }
    const type = async s => {
      document.execCommand('insertText', false, s)
      await w(60)
    }
    await key('Enter')
    await type('פריט ראשון')
    runCommand('list_num')
    await w(100)
    await key('Enter')
    await type('פריט שני')
    await key('Enter')
    await key('Tab')
    await type('תת פריט')
    await key('Enter')
    await key('Enter')
    await type('פריט שלישי')
    await key('Enter')
    await type('פריט רביעי')
    runCommand('list_restart')
    await w(100)
    await key('Enter')
    await key('Enter')
    await type('אחרי הרשימה')
    await key('Enter')
    await type('תבליט')
    runCommand('list_bullet')
    await w(100)
    const lab = []
    v.state.doc.descendants(n => {
      if (!n.isTextblock) return true
      lab.push((n.attrs.wl ? n.attrs.wl.split('|')[1] : '-') + ' ' + n.textContent)
      return false
    })
    out.lists = lab.slice(-7)
    const { writeWordDocx } = await import('ky/src/word/wordmode.js')
    const res = await writeWordDocx(v.state.doc, app.meta, app.tab.wordPkg)
    const { zipParts } = await import('ky/src/io/docx.js')
    const rd = zipParts(res.bytes.buffer)
    const t = async n => new TextDecoder().decode(await rd(n, true))
    const sx = await t('word/styles.xml'),
      nx = await t('word/numbering.xml'),
      dx = await t('word/document.xml')
    out.saved = {
      newStyleInStyles: /<w:name w:val="חדש בוורד"\/>/.test(sx),
      pStyleUsed: /<w:pStyle w:val="Ktavya[^"]+"\/>/.test(dx),
      newAbstract: (nx.match(/<w:abstractNum w:abstractNumId="1\d\d\d"/g) || []).length,
      abstractBeforeNum: nx.lastIndexOf('<w:abstractNum ') < nx.search(/<w:num\b/),
      restartOverride: /<w:startOverride w:val="1"\/>/.test(nx),
      numPr: (dx.match(/<w:numId w:val="\d+"\/>/g) || []).length >= 5
    }
    out.errors = app.errors.length
    return out
  }, fx)
  console.log(JSON.stringify(r, null, 1))
  if (errs.length) console.log('ERRORS', errs)
  fs.rmSync(dir, { recursive: true, force: true })
  await b.close()
})()
