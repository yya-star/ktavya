// הזחות מ־Word (w:left/w:right = תחילת/סוף השורה) נקראות ומוצגות, כולל הזחת רמות המספור; "הזחה מיוחדת" אחת
// (ללא / שורה ראשונה / תלויה / שורה שנייה עד המילה השנייה) בחלון הפסקה ובפקודות; לשונית "נפוץ" בהגדרות וחלוקת לשונית הכתיבה לנושאים.
const puppeteer = require('puppeteer-core')
const fs = require('fs'),
  path = require('path')
;(async () => {
  const html = process.argv[2]
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud214-' + Date.now()
  })
  const p = await b.newPage()
  await p.setViewport({ width: 1300, height: 1000 })
  const errs = []
  p.on('pageerror', e => errs.push(String(e)))
  await p.goto('file://' + html)
  await new Promise(r => setTimeout(r, 2500))
  const fx = fs.readFileSync(path.join(__dirname, '../fixtures/wordmode/wordstyles.docx')).toString('base64')
  const r = await p.evaluate(async fx => {
    const { app } = await import('ky/src/ctx.js')
    const { runCommand } = await import('ky/src/commands.js')
    const w = ms => new Promise(r => setTimeout(r, ms))
    const out = {}
    // הגדרות
    app.ui.settings()
    await w(300)
    out.tabs = [...document.querySelectorAll('.tab2')].map(
      t => t.textContent + (t.classList.contains('active') ? '*' : '')
    )
    out.common = [...document.querySelectorAll('.dlg .frm-sec')].map(h => h.textContent)
    ;[...document.querySelectorAll('.tab2')].find(t => t.textContent === 'כתיבה').click()
    await w(150)
    out.writeSections = [...document.querySelectorAll('.dlg .frm-sec')].map(h => h.textContent)
    ;[...document.querySelectorAll('.tab2')].find(t => /סגנונות/.test(t.textContent)).click()
    await w(150)
    out.stylesHead = [...document.querySelectorAll('.dlg table.tbl th')]
      .map(t => t.textContent)
      .filter(t => /הזחה/.test(t))
    document.querySelector('.dlg-back .btn.pri, .dlg button.pri')?.click()
    await w(150)
    // פקודות ההזחה המיוחדת שוללות זו את זו
    const at = () => {
      const n = app.view.state.selection.$from.parent
      return [n.attrs.firstIndent, n.attrs.indent2]
    }
    const seq = []
    for (const c of ['first_indent', 'indent2', 'hanging_indent', 'indent_none']) {
      runCommand(c)
      seq.push(c + ':' + JSON.stringify(at()))
    }
    out.cmds = seq
    runCommand('para_dialog')
    await w(250)
    const pl = [...document.querySelectorAll('.dlg .frm > label.l')].map(l => l.textContent)
    out.paraDialog = {
      special: pl.includes('הזחה מיוחדת'),
      oldSecondLine: pl.includes('הזחת שורה שנייה'),
      options: [...document.querySelector('.dlg select[aria-label="הזחה מיוחדת"]').options].map(o => o.textContent)
    }
    document.querySelector('.dlg-back button:last-child')?.click()
    await w(150)
    // Word: הזחות של רמות המספור (w:left) מוצגות
    const F = await import('ky/src/io/fileops.js')
    const bin = atob(fx),
      u = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i)
    await F.openWord(new File([u], 't.docx'))
    await w(600)
    out.wordIndent = [...document.querySelectorAll('.ProseMirror p[data-wn]')]
      .slice(0, 4)
      .map(e => e.dataset.wn + ' ' + getComputedStyle(e).marginRight + ' ' + getComputedStyle(e).textIndent)
    const { readDocx } = await import('ky/src/io/docx.js')
    const res = await readDocx(u.buffer.slice(0), { word: true })
    out.levels = Object.values(res.word.num.abs).map(lv =>
      Object.values(lv)
        .slice(0, 3)
        .map(L => L.ind.start + '/' + L.ind.hang)
        .join(' ')
    )
    out.errors = app.errors.length
    return out
  }, fx)
  console.log(JSON.stringify(r, null, 1))
  if (errs.length) console.log('ERRORS', errs)
  await b.close()
})()
