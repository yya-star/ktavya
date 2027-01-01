// חיפוש בכל קובצי התיקייה, מול המפעיל עצמו: קובצי רושם ו־Word, תיקייה פנימית, קובץ פגום וקובץ נעול שלא עוצרים,
// חיבור פתוח עם שינוי שלא נשמר, עצירה באמצע, פתיחה של תוצאה, ובלי מפעיל האפשרות לא מופיעה.
// usage: node v411findfolder.js <KtavYad.html>   (דרוש go)
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
const w = ms => new Promise(r => setTimeout(r, ms))
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ky411f-')),
  home = path.join(root, 'home'),
  book = path.join(root, 'ספר'),
  inner = path.join(book, 'פרקים'),
  build = path.join(root, 'build'),
  bin = path.join(build, process.platform === 'win32' ? 'ktsrv.exe' : 'ktsrv')
for (const d of [home, build, inner]) fs.mkdirSync(d, { recursive: true })
const go = path.join(__dirname, '../../source/windows-exe-go')
for (const n of fs.readdirSync(go))
  if (/\.(go|mod|sum|png|ico)$/.test(n)) fs.copyFileSync(path.join(go, n), path.join(build, n))
fs.copyFileSync(process.argv[2], path.join(build, 'KtavYad.html'))
try {
  execFileSync('go', ['build', '-o', bin, '.'], {
    cwd: build,
    stdio: 'pipe',
    env: { ...process.env, CGO_ENABLED: '0' }
  })
} catch (e) {
  console.log(JSON.stringify({ skip: 'go build failed: ' + String(e.message).split('\n')[0] }))
  process.exit(0)
}
const env = {
  ...process.env,
  KTAVYA_HOME_BASE: home,
  KTAVYA_PORT: String(47960 + Math.floor(Math.random() * 20)),
  KTAVYA_GRACE_MS: '1500',
  KTAVYA_FIRST_MS: '60000'
}
const start = args =>
  new Promise((res, rej) => {
    const p = spawn(bin, ['--serve-only', ...args], { env })
    let out = ''
    p.stdout.on('data', d => {
      const m = (out += d).match(/KTAVYA_URL=(\S+)/)
      if (m) res({ p, url: m[1] })
    })
    p.on('exit', c => rej(Error('exit ' + c + ' ' + out)))
  })
const write = (dir, name, ...texts) => {
  const file = path.join(dir, name + '.ktav'),
    content = texts.map(text => ({ type: 'paragraph', content: [{ type: 'text', text }] }))
  fs.writeFileSync(
    file,
    JSON.stringify({
      format: 'ktav-yad',
      version: 1,
      docId: 'd-' + name,
      meta: { title: name },
      doc: { type: 'doc', content }
    })
  )
  return file
}
;(async () => {
  const out = {}
  const first = write(book, 'א', 'תפוז ראשון', 'בלי כלום')
  write(inner, 'ב', 'שורה אחרת', 'כאן תפוז וגם תפוז')
  write(book, 'ג', 'אין כאן')
  write(root, 'בחוץ', 'תפוז שלא בתיקייה')
  fs.writeFileSync(path.join(book, 'פגום.docx'), 'PK לא קובץ')
  fs.writeFileSync(path.join(book, 'קטוע.ktav'), '{"format":"ktav-yad","doc":')
  fs.writeFileSync(path.join(book, 'נעול.ktav'), JSON.stringify({ format: 'ktav-yad-locked' }))
  fs.writeFileSync(path.join(book, 'רשימה.txt'), 'תפוז')
  fs.copyFileSync(path.join(__dirname, '../shared/notes-foreign.docx'), path.join(inner, 'מסמך.docx'))
  // קישור תיקייה אל מחוץ לספר: ב־Windows junction, שלא דורש הרשאה
  const outside = path.join(root, 'אחר')
  fs.mkdirSync(outside)
  write(outside, 'סוד', 'תפוז סודי')
  fs.symlinkSync(outside, path.join(book, 'קישור'), 'junction')
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-component-update'],
    headless: true,
    defaultViewport: { width: 1300, height: 800 },
    userDataDir: path.join(root, 'chrome')
  })
  const p = (await browser.pages())[0],
    errs = []
  p.on('dialog', d => d.accept().catch(() => {}))
  p.on('pageerror', e => errs.push(String(e).slice(0, 150)))
  let slow = 0,
    reads = 0
  await p.setRequestInterception(true)
  p.on('request', async r => {
    if (r.url().endsWith('/api/folder/read')) {
      reads++
      if (slow) await w(slow)
    }
    r.continue().catch(() => {})
  })
  const until = async test => {
    for (let i = 0; i < 100; i++) {
      if (await p.evaluate(test)) return true
      await w(100)
    }
    return false
  }
  const s = await start([first])
  await p.goto(s.url, { waitUntil: 'domcontentloaded' })
  await p.waitForSelector('.ProseMirror')
  await until(async () => (await import('ky/src/ctx.js')).app.tab?.meta.title === 'א')

  const choose = scope =>
    p.evaluate(async scope => {
      const { app } = await import('ky/src/ctx.js')
      app.ui.find(true)
      const select = document.querySelector('.findbar select[title="היקף החיפוש"]')
      select.value = scope
      select.dispatchEvent(new Event('change'))
      return [...select.options].some(o => o.value === scope)
    }, scope)
  const type = text =>
    p.evaluate(text => {
      const q = document.querySelector('.findbar input[type=text]')
      q.value = text
      q.dispatchEvent(new Event('input'))
    }, text)
  const look = () =>
    p.evaluate(() => ({
      count: document.querySelector('.findbar .fcount').textContent,
      list: [...document.querySelectorAll('.findbar .fres > *')].map(x => x.textContent)
    }))
  const finished = () =>
    until(() => {
      const t = document.querySelector('.findbar .fcount').textContent
      return /קבצים$|בקובץ אחד$|לא נמצא/.test(t) && !/^נבדקו/.test(t) && !document.querySelector('.findbar .fstop')
    })
  const search = async text => {
    // החיפוש מתחיל זמן קצר אחרי ההקלדה. בלי לנקות, הסיכום של החיפוש הקודם נראה כמו סיום של החדש
    await p.evaluate(() => (document.querySelector('.findbar .fcount').textContent = ''))
    await type(text)
    await w(300)
    await finished()
    return look()
  }

  out.refused = await p.evaluate(async () => {
    const { diskApi } = await import('ky/src/io/disk.js')
    const { app } = await import('ky/src/ctx.js')
    const from = app.tab.handle.path,
      dir = from.slice(0, -'א.ktav'.length),
      slash = dir.at(-1)
    const tries = [
      ['list', from, ''],
      ['read', from, dir + 'ג.ktav'],
      ['list', dir + 'ג.ktav', ''],
      ['read', from, dir + 'רשימה.txt'],
      ['read', from, dir + '..' + slash + 'בחוץ.ktav'],
      ['read', from, dir + 'קישור' + slash + 'סוד.ktav'],
      ['open', from, dir + 'קישור' + slash + 'סוד.ktav']
    ]
    const answers = []
    for (const [what, path, file] of tries)
      answers.push(
        await diskApi('/api/folder/' + what, { path, file }).then(
          () => 200,
          e => e.status
        )
      )
    return answers
  })
  reads = 0
  out.offered = await choose('folder')
  out.empty = { ...(await look()), reads }
  out.all = await search('תפוז')
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT })
  const before = reads
  out.again = { ...(await search('תפוז וגם')), readAgain: reads - before }

  // שינוי שעוד לא נשמר בחיבור הפתוח, וחיפוש שלא מתחיל שוב מעצמו בגלל השינוי
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    app.view.dispatch(app.view.state.tr.insertText('תפוז חדש ', 1))
  })
  await w(400)
  out.notRestarted = (await look()).count
  out.unsaved = (await search('תפוז חדש')).list

  // פתיחה של תוצאה שנייה מקובץ בתיקייה הפנימית: הקובץ נפתח, התוצאה מסומנת, והרשימה נשארת
  const openResult = n =>
    p.evaluate(async n => {
      const rows = [...document.querySelectorAll('.findbar .fres button:not(.fstop)')]
      rows.at(n).click()
      return rows.length
    }, n)
  const marked = () =>
    until(async () => {
      const { app } = await import('ky/src/ctx.js')
      const { findKey } = await import('ky/src/ui/shell/find.js')
      return findKey.getState(app.view.state).cur >= 0
    })
  const where = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const { findKey } = await import('ky/src/ui/shell/find.js')
      const f = findKey.getState(app.view.state),
        hit = f.hits[f.cur]
      return {
        file: app.tab.handle?.path.split(/[\\/]/).slice(-2).join('/'),
        cur: f.cur,
        text: hit && app.view.state.doc.textBetween(hit.from, hit.to),
        scope: document.querySelector('.findbar select[title="היקף החיפוש"]').value,
        tabs: app.tabs.length
      }
    })
  await search('תפוז')
  const list = (await look()).list
  await openResult(-1)
  await until(async () => (await import('ky/src/ctx.js')).app.tab?.meta.title === 'ב')
  await marked()
  await w(500)
  out.opened = { ...(await where()), sameList: JSON.stringify((await look()).list) === JSON.stringify(list) }
  // אחרי שינוי בחיבור המקומות שסומנו כבר לא נכונים, ו"החלף הכול" לא נוגע בהם
  out.replace = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    app.view.dispatch(app.view.state.tr.insertText('xx', 1))
    const text = app.view.state.doc.textContent
    document.querySelectorAll('.findbar input[type=text]')[1].value = 'לימון'
    ;[...document.querySelectorAll('.findbar button')].find(b => b.textContent === 'החלף הכול').click()
    return app.view.state.doc.textContent === text
  })
  await w(300)
  await finished()
  // מהתיקייה הפנימית החיפוש ממשיך בתיקייה שבה התחיל
  out.stillWhole = (await search('ראשון')).list
  await openResult(0)
  await marked()
  await w(400)
  out.back = await where()

  // תוצאה במסמך Word
  const word = await p.evaluate(async () => {
    const { diskApi } = await import('ky/src/io/disk.js')
    const { app } = await import('ky/src/ctx.js')
    const { readDocx } = await import('ky/src/io/docx.js')
    const { files } = await diskApi('/api/folder/list', { path: app.tab.handle.path })
    const file = files.find(f => f.name === 'מסמך.docx').path
    const { b64 } = await diskApi('/api/folder/read', { path: app.tab.handle.path, file })
    const { doc } = await readDocx(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer, { word: true })
    let text = ''
    doc.descendants(n => {
      if (!text && n.isText && n.text.trim().length > 3) text = n.text.trim().split(' ')[0]
    })
    return text
  })
  await search(word)
  await p.evaluate(() => {
    const rows = [...document.querySelectorAll('.findbar .fres > *')],
      head = rows.findIndex(x => x.textContent.startsWith('מסמך.docx'))
    rows[head + 1].click()
  })
  await until(async () => (await import('ky/src/ctx.js')).app.tab?.handle?.name === 'מסמך.docx')
  await marked()
  await w(600)
  const at = await where()
  out.word = { ...at, text: at.text === word }

  // עצירה באמצע, והחלפה של מה שמחפשים באמצע
  for (let i = 0; i < 12; i++) write(inner, 'ת' + String(i).padStart(2, '0'), 'לימון ' + i)
  slow = 250
  await type('לימון')
  await until(() => /^נבדקו .* [2-9] תוצאות$/.test(document.querySelector('.findbar .fcount').textContent))
  await p.evaluate(() => document.querySelector('.findbar .fstop').click())
  const halted = await look(),
    readsThen = reads
  await w(900)
  out.stopped = {
    told: /נעצר אחרי \d+ מתוך \d+ קבצים$/.test(halted.count),
    some: halted.list.length > 0 && halted.list.length < 24,
    same: JSON.stringify(await look()) === JSON.stringify(halted),
    quiet: reads === readsThen
  }
  await type('לימון 1')
  await w(700)
  slow = 0
  out.changed = (await search('לימון 11')).list.slice(0, 2)

  // בלי המפעיל, ובחיבור שאינו קובץ – אין אפשרות כזו
  out.hidden = await p.evaluate(async () => {
    const { disk } = await import('ky/src/io/disk.js')
    const { app } = await import('ky/src/ctx.js')
    const select = document.querySelector('.findbar select[title="היקף החיפוש"]')
    const has = () => {
      app.ui.find(true)
      return [[...select.options].some(o => o.value === 'folder'), select.value]
    }
    const handle = app.tab.handle
    app.tab.handle = null
    const noFile = has()
    app.tab.handle = handle
    const file = has()
    disk.on = false
    const noServer = has()
    disk.on = true
    return { noFile, file, noServer }
  })
  out.errors = errs
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
  if (s.p.exitCode === null) s.p.kill()
  await new Promise(done => (s.p.exitCode === null ? s.p.once('exit', done) : done()))
  try {
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
  } catch {} // Chrome עוד מחזיק לפעמים קובץ בתיקייה הזמנית
})().catch(e => {
  console.error(e)
  process.exit(1)
})
