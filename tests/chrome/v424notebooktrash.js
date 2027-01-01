// מחברות: מחיקה של דף לסל המיחזור וביטול. מה שנכתב ועוד לא נשמר נכנס לקובץ לפני המחיקה, הלשונית נסגרת,
// וביטול מחזיר את הקובץ, את מקומו ברשימה ואת הלשונית. לקובץ מקושר אין מחיקה. ב־Windows הקובץ נמצא בסל האמיתי.
// usage: node v424notebooktrash.js <KtavYad.html>   (דרוש go)
const { goTests, fs, path, root, book, picked, trash, write, start } = require('./shared-notebooks.js')
;(async () => {
  const out = { go: goTests() }
  const dir = path.join(book, 'ברכות')
  write(dir, 'א', 'ראשון')
  write(dir, 'ב', 'שני')
  const linked = write(root, 'רחוק', 'ממקום אחר')
  const { p, errs, until, shot, press, title, stuck, close } = await start()
  const ls = d =>
    fs
      .readdirSync(d)
      .filter(n => !n.startsWith('.') && !n.startsWith('~$') && !n.startsWith('Roshem-Recovery-'))
      .sort()
  const text = file => JSON.parse(fs.readFileSync(file, 'utf8')).doc.content[0].content[0].text
  const shows = list =>
    until(
      l => JSON.stringify([...document.querySelectorAll('.nb-row .nb-t')].map(x => x.textContent)) === l,
      JSON.stringify(list)
    )
  const row = name =>
    p.evaluateHandle(
      n => [...document.querySelectorAll('.nb-row')].find(x => x.querySelector('.nb-t').textContent === n),
      name
    )
  const labels = () => p.$$eval('.menu .mi', l => l.map(x => x.textContent))
  const undo = () =>
    p.evaluate(() =>
      [...document.querySelectorAll('.toast button')]
        .filter(x => x.textContent === 'ביטול')
        .at(-1)
        .click()
    )
  const type = t => p.evaluate(x => window.app.view.dispatch(window.app.view.state.tr.insertText(x, 1)), t)
  const openFiles = () => p.evaluate(() => window.app.tabs.filter(t => t.handle).map(t => t.fileName))
  try {
    await p.$eval('.side-ic[data-pane=notebook]', x => x.click())
    await until(() => document.querySelector('.nb-start'))
    fs.writeFileSync(picked, book)
    await press('פתיחת תיקייה')
    await shows(['א', 'ב'])
    await (await row('א')).click()
    await title('א')
    await type('חדש ')
    await (await row('א')).click({ button: 'right' })
    out.menu = await labels()
    await shot('trash-menu')
    // אות שהוקלדה בזמן המחיקה לא יוצרת את הקובץ מחדש
    await p.evaluate(() => {
      const send = window.fetch
      window.fetch = async (...a) => {
        const r = await send(...a)
        if (/trash/.test(String(a[0]?.url || a[0]))) {
          window.fetch = send
          window.typedLate = true
          window.app.view.dispatch(window.app.view.state.tr.insertText('מאוחר ', 1))
        }
        return r
      }
    })
    await press('מחיקה מהמחשב')
    await shows(['ב'])
    await new Promise(done => setTimeout(done, 500))
    out.typedLate = await p.evaluate(() => window.typedLate)
    out.deleted = [ls(dir), await openFiles()]
    out.bin = process.platform === 'win32' || text(path.join(trash, 'א.ktav')) === 'חדש ראשון'
    out.said = await p.$$eval('.toast', l => l.some(x => x.textContent.includes('בסל המיחזור')))
    await undo()
    await shows(['א', 'ב'])
    await title('א')
    out.back = [ls(dir), text(path.join(dir, 'א.ktav')), await openFiles()]

    // בינתיים נוצר קובץ באותו שם: שניהם נשארים
    await (await row('ב')).click({ button: 'right' })
    await press('מחיקה מהמחשב')
    await shows(['א'])
    write(dir, 'ב', 'אחר')
    await undo()
    await shows(['א', 'ב', 'ב 2'])
    out.both = [text(path.join(dir, 'ב.ktav')), text(path.join(dir, 'ב 2.ktav'))]

    fs.writeFileSync(picked, linked)
    await p.click('.nb-group .nb-add')
    await until(() => document.querySelector('.nb-link'))
    await p.click('.nb-link', { button: 'right' })
    out.linkMenu = await labels()
    out.errors = errs
  } catch (e) {
    out.failed = [String(e).slice(0, 300), String(e.stack).match(/v42\d\w+\.js:\d+/g), await stuck()]
    out.errors = errs
    await shot('trash-failed')
  }
  console.log(JSON.stringify(out, null, 1))
  await close()
})()
