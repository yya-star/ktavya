// מחברות: שינוי שם של דף, מקטע ומחברת, העברה של קובץ בגרירה ובתפריט, קישור במקום העברה, הבאה של קובץ מקושר, וביטול.
// הדף הפתוח נשאר פתוח, מה שנכתב בו נשמר, והשמירה הבאה הולכת למקום החדש. קובץ באותו שם לא נדרס.
// usage: node v423notebookmoves.js <KtavYad.html>   (דרוש go)
const { fs, path, root, book, picked, write, start } = require('./shared-notebooks.js')
;(async () => {
  const out = {}
  const a = path.join(book, 'ברכות'),
    b = path.join(book, 'שבת')
  write(a, 'א', 'ראשון')
  write(a, 'ב', 'שני')
  write(b, 'א', 'אחר באותו שם')
  const far = path.join(root, 'רחוק')
  fs.mkdirSync(far)
  const linked = write(far, 'קובץ', 'ממקום אחר')
  const { p, errs, until, shot, rows, press, title, close } = await start()
  const ls = d =>
    fs
      .readdirSync(d)
      .filter(n => !n.startsWith('.') && !n.startsWith('~$'))
      .sort()
  const text = file =>
    JSON.parse(fs.readFileSync(file, 'utf8'))
      .doc.content.map(x => x.content?.[0]?.text || '')
      .join('|')
  const tab = name =>
    p.evaluateHandle(n => [...document.querySelectorAll('.nb-tab')].find(x => x.textContent === n), name)
  const row = name =>
    p.evaluateHandle(
      n => [...document.querySelectorAll('.nb-row')].find(x => x.querySelector('.nb-t').textContent === n),
      name
    )
  const shows = list =>
    until(
      l => JSON.stringify([...document.querySelectorAll('.nb-row .nb-t')].map(x => x.textContent)) === l,
      JSON.stringify(list)
    )
  const goTo = async name => (await tab(name)).click()
  const answer = async value => {
    await p.waitForSelector('.dlg input')
    await p.$eval('.dlg input', (x, v) => (x.value = v), value)
    await p.evaluate(() => document.querySelector('.dlg .btn.pri').click())
  }
  const undo = async () => {
    await p.evaluate(() =>
      [...document.querySelectorAll('.toast button')]
        .filter(x => x.textContent === 'ביטול')
        .at(-1)
        .click()
    )
  }
  const said = t => until(x => [...document.querySelectorAll('.toast')].some(y => y.textContent.includes(x)), t)
  // הגרירה עצמה, עם אירועים של הדפדפן
  const dragTo = (from, to) =>
    p.evaluate(
      (x, y) => {
        const dataTransfer = new DataTransfer()
        const send = (node, type) =>
          node.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer }))
        send(x, 'dragstart')
        send(y, 'dragover')
        send(y, 'drop')
        send(x, 'dragend')
      },
      from,
      to
    )
  try {
    await p.$eval('.side-ic[data-pane=notebook]', x => x.click())
    await until(() => document.querySelector('.nb-start'))
    fs.writeFileSync(picked, book)
    await press('פתיחת תיקייה')
    await shows(['א', 'ב'])

    // שינוי שם של דף פתוח שיש בו שינוי שעוד לא נשמר
    await (await row('א')).click()
    await title('א')
    await p.evaluate(() => window.app.view.dispatch(window.app.view.state.tr.insertText('חדש ', 1)))
    await (await row('א')).click({ button: 'right' })
    await press('שינוי שם הקובץ')
    await answer('פתיחה')
    await shows(['ב', 'פתיחה'])
    out.renamed = [
      ls(a),
      text(path.join(a, 'פתיחה.ktav')),
      await p.evaluate(() => [window.app.tab.fileName, window.app.tab.meta.title])
    ]
    // שם תפוס: מספר, ולא דריסה
    await (await row('פתיחה')).click({ button: 'right' })
    await press('שינוי שם הקובץ')
    await answer('ב')
    await shows(['ב', 'ב 2'])
    out.taken = [ls(a), text(path.join(a, 'ב.ktav'))]
    await undo()
    await shows(['ב', 'פתיחה'])

    // סדר: הדף השני לפני הראשון, וביטול של העברה מחזיר גם את הסדר
    await dragTo(await row('פתיחה'), await row('ב'))
    await shows(['פתיחה', 'ב'])
    await dragTo(await row('פתיחה'), await tab('שבת'))
    await p.waitForSelector('.menu')
    await shot('moves-ask')
    await press('להעביר לכאן את הקובץ')
    await shows(['ב'])
    out.moved = [ls(a), ls(b), await p.evaluate(() => window.app.tab.handle.path.split(/[\\/]/).slice(-2))]
    // מה שנכתב אחרי ההעברה נשמר במקום החדש
    await p.evaluate(() => window.app.view.dispatch(window.app.view.state.tr.insertText('עוד ', 1)))
    await until(() => !window.app.tab.dirty)
    out.savedThere = [text(path.join(b, 'פתיחה.ktav')), ls(a)]
    await undo()
    await shows(['פתיחה', 'ב'])
    out.back = [ls(a), ls(b), text(path.join(a, 'פתיחה.ktav'))]

    // רק קישור
    await dragTo(await row('ב'), await tab('שבת'))
    await p.waitForSelector('.menu')
    await press('רק לקשר')
    await said('נשאר במקומו')
    await goTo('שבת')
    await shows(['א', 'ב'])
    out.linkOnly = [ls(a), await p.$$eval('.nb-link .nb-t', l => l.map(x => x.textContent))]

    // שם של מקטע: הדף הפתוח, הסדר והקישור ממשיכים לעבוד
    await (await tab('ברכות')).click({ button: 'right' })
    await press('שינוי שם המקטע')
    await answer('ברכות ראשון')
    await until(() => [...document.querySelectorAll('.nb-tab')].some(x => x.textContent === 'ברכות ראשון'))
    out.section = [ls(book), await p.evaluate(() => window.app.tab.handle.path.split(/[\\/]/).slice(-2))]
    out.linkFollowed = await p.$$eval('.nb-link', l => l.map(x => !x.classList.contains('off')))
    await goTo('ברכות ראשון')
    await shows(['פתיחה', 'ב'])

    // קובץ מקושר עובר אל המחברת, וחוזר
    fs.writeFileSync(picked, linked)
    await p.click('.nb-group .nb-add')
    await until(() => document.querySelector('.nb-link'))
    await p.click('.nb-link', { button: 'right' })
    await press('העברת הקובץ עצמו לכאן')
    await p.waitForSelector('.dlg')
    out.ask = await p.$eval('.dlg .dlg-body', x => x.textContent)
    await p.evaluate(() =>
      [...document.querySelectorAll('.dlg .btn')].find(x => x.textContent === 'העברת הקובץ').click()
    )
    await until(() => !document.querySelector('.nb-link'))
    out.brought = [ls(far), await rows()]
    await undo()
    await until(() => document.querySelector('.nb-link'))
    out.returned = [ls(far), ls(path.join(book, 'ברכות ראשון'))]

    // שם המחברת
    await p.click('.nb-book')
    await press('שינוי שם המחברת')
    await answer('שיעורי ערב')
    await until(() => document.querySelector('.nb-book')?.textContent === 'שיעורי ערב')
    await shows(['פתיחה', 'ב', 'קובץ'])
    await p.evaluate(() => window.app.view.dispatch(window.app.view.state.tr.insertText('סוף ', 1)))
    await until(() => !window.app.tab.dirty)
    out.book = [fs.existsSync(book), text(path.join(root, 'שיעורי ערב', 'ברכות ראשון', 'פתיחה.ktav'))]
    out.other = text(path.join(root, 'שיעורי ערב', 'שבת', 'א.ktav'))
    out.errors = errs
  } catch (e) {
    out.failed = String(e).slice(0, 300)
    out.errors = errs
    await shot('moves-failed')
  }
  console.log(JSON.stringify(out, null, 1))
  await close()
})()
