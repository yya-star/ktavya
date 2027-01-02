// מפתח עניינים ורשימת איורים במסמך Word, מול המפעיל עצמו (tests/fixtures/wordmode/make_index.py): עדכון, אפשרויות, הסרה והוספה,
// עם מספרי העמודים של המנוע. usage: node v446wordindex.js <KtavYad.html>   (דרוש go)
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
const w = ms => new Promise(r => setTimeout(r, ms))
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ky446-')),
  home = path.join(root, 'home'),
  build = path.join(root, 'build'),
  bin = path.join(build, process.platform === 'win32' ? 'ktsrv.exe' : 'ktsrv')
for (const d of [home, build]) fs.mkdirSync(d, { recursive: true })
const go = path.join(__dirname, '../../source/windows-exe-go')
for (const n of fs.readdirSync(go))
  if (/\.(go|mod|sum|png|ico)$|^word-pages/.test(n)) fs.copyFileSync(path.join(go, n), path.join(build, n))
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
  KTAVYA_PORT: String(48010 + Math.floor(Math.random() * 15)),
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
const out = {}
;(async () => {
  const file = path.join(root, 'מסמך.docx')
  fs.copyFileSync(path.join(__dirname, '../fixtures/wordmode/index.docx'), file)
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
  const until = async test => {
    for (let i = 0; i < 200; i++) {
      if (await p.evaluate(test)) return true
      await w(100)
    }
    return false
  }
  const s = await start([file])
  await p.goto(s.url, { waitUntil: 'domcontentloaded' })
  await p.waitForSelector('.ProseMirror')
  await until(async () => !!(await import('ky/src/ctx.js')).app.meta?.word)
  // ההעדפות נטענות מהמפעיל אחרי פתיחת הקובץ
  await w(1500)
  await p.click('[data-write=word]')
  out.drawn = await until(() => !!document.querySelector('.wp-sheet canvas'))
  const run = id => p.evaluate(async id => (await import('ky/src/commands.js')).runCommand(id), id)
  /** השורות של המפתח או של הרשימה, הקוד של השדה, והמקטעים: כמה טורים ואיפה נגמרים */
  const field = (kind = 'INDEX') =>
    p.evaluate(async kind => {
      const { app } = await import('ky/src/ctx.js'),
        { findTocs } = await import('ky/src/word/wordmode/tocRows.js'),
        { sectionsOf } = await import('ky/src/word/wordmode/sectionList.js'),
        { columnsOf } = await import('ky/src/word/wordmode/sections.js'),
        { doc } = app.view.state,
        [found] = findTocs(doc, app.tab.wordPkg, RegExp('^\\s*' + kind)),
        sections = sectionsOf(doc, app.tab.wordPkg, app.meta).map(
          s => columnsOf(s.xml).n + (/continuous/.test(s.xml) ? 'c' : '')
        )
      return [found?.instr.trim(), ...(found?.paras || []).map(x => x.node.textContent), sections.join(' ')]
    }, kind)
  const changes = async (act, kind) => {
    const before = JSON.stringify(await field(kind))
    await act()
    for (let i = 0; i < 100 && JSON.stringify(await field(kind)) === before; i++) await w(100)
    await w(700) // צעד ביטול נפרד
    return field(kind)
  }
  /** הסמן בפסקה, בתחילתה */
  const goTo = text =>
    p.evaluate(async text => {
      const { app } = await import('ky/src/ctx.js'),
        { TextSelection } = await import('prosemirror-state'),
        { state } = app.view
      let at = 0
      state.doc.descendants((n, pos) => {
        if (!at && n.isTextblock && n.textContent.startsWith(text)) at = pos + 1
      })
      app.view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, at)))
    }, text)
  /** החלון נפתח, נקבעות בו הבחירות ונלחץ הכפתור. מוחזר מה שהיה בו */
  const dialog = async (id, { selects = [], checks = [], press }) => {
    await run(id)
    await p.waitForSelector('.ref-dialog')
    return p.evaluate(
      ({ selects, checks, press }) => {
        const box = document.querySelector('.ref-dialog'),
          lists = [...box.querySelectorAll('select')],
          boxes = [...box.querySelectorAll('input[type=checkbox]')],
          was = [...lists.map(x => x.value), ...boxes.map(x => x.checked)]
        selects.forEach((v, i) => {
          if (v == null) return
          lists[i].value = v
          lists[i].dispatchEvent(new Event('change'))
        })
        checks.forEach((v, i) => boxes[i].checked !== v && boxes[i].click())
        const all = [...box.querySelectorAll('button')]
        all.find(b => b.textContent === press).click()
        return was
      },
      { selects, checks, press }
    )
  }
  /** הקובץ השמור: השדות והמקטעים */
  const saved = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js'),
        { writeWordDocx } = await import('ky/src/word/wordmode.js'),
        { zipParts } = await import('ky/src/io/docx/parts.js'),
        { bytes } = await writeWordDocx(app.view.state.doc, app.tab.meta, app.tab.wordPkg),
        xml = new TextDecoder().decode(await zipParts(bytes.slice().buffer)('word/document.xml', true)),
        count = re => (xml.match(re) || []).length
      return {
        fields: [count(/"begin"/g), count(/"separate"/g), count(/"end"/g)],
        index: /INDEX[^<]*/.exec(xml)?.[0],
        marks: count(/ XE "/g),
        cols: [...xml.matchAll(/<w:cols\b[^>]*>/g)].map(m => /w:num="(\d+)"/.exec(m[0])?.[1] || '1').join(''),
        bold: /<w:b\/>.{0,120}?<w:t[^>]*>(\d+)</.exec(xml)?.[1],
        valid: !new DOMParser().parseFromString(xml, 'application/xml').querySelector('parsererror')
      }
    })
  out.old = await field()
  out.original = await saved()
  // טקסט שנכתב באותה פסקה עם תחילת השדה: בעדכון הוא נשאר, כי הפסקה לא נכתבת שוב
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    let at = 0
    app.view.state.doc.descendants((n, pos) => {
      if (n.isTextblock && n.textContent === 'לפני המפתח') at = pos + 1
    })
    app.view.dispatch(app.view.state.tr.insertText('מעט ', at))
  })
  await w(700)
  await goTo('ערך ישן')
  out.updated = await changes(() => dialog('index_insert', { press: 'עדכון' }).then(was => (out.options = was)))
  out.saved = await saved()
  out.undone = await changes(() => run('undo'))
  out.chosen = await changes(() => dialog('index_insert', { selects: ['3', '1'], checks: [true], press: 'עדכון' }))
  out.chosenSaved = await saved()
  out.back = await changes(() => run('undo'))
  // כשמסירים, הפסקה נכתבת מהקובץ, ולכן קודם מבקשים לשמור
  await dialog('index_insert', { press: 'הסרה' })
  await w(500)
  out.touched = [
    await p.evaluate(() => [...document.querySelectorAll('.toast')].at(-1)?.textContent),
    (await field()).length
  ]
  await run('undo')
  await w(700)
  out.removed = await changes(() => dialog('index_insert', { press: 'הסרה' }))
  out.removedSaved = await saved()
  await goTo('סוף')
  out.added = await changes(() => dialog('index_insert', { press: 'הוספה' }))
  out.addedSaved = await saved()
  out.again = await changes(() => dialog('index_insert', { selects: ['1'], press: 'עדכון' }))
  out.gone = await changes(() => dialog('index_insert', { press: 'הסרה' }))
  out.goneSaved = await saved()
  await goTo('סוף')
  out.single = await changes(() => dialog('index_insert', { selects: ['1'], press: 'הוספה' }))
  out.wider = await changes(() => dialog('index_insert', { selects: ['2'], press: 'עדכון' }))
  // רשימת איורים: עדכון, הסרה והוספה
  await goTo('איור ישן')
  out.figures = [await field('TOC')]
  out.figures.push(await changes(() => dialog('figures_toc', { press: 'עדכון' }), 'TOC'))
  await goTo('איור 1')
  out.figures.push(await changes(() => dialog('figures_toc', { press: 'הסרה' }), 'TOC'))
  await goTo('שם הספר')
  out.figures.push(await changes(() => dialog('figures_toc', { checks: [false], press: 'הוספה' }), 'TOC'))
  out.figuresSaved = await saved()
  // ערך וכיתוב שנוספו כאן נכנסים גם הם
  await goTo('סוף')
  await p.evaluate(async () => {
    const { markHere } = await import('ky/src/editor/indexmarks.js'),
      { captionPlace, setCaption } = await import('ky/src/commands/captions.js')
    markHere({ term: 'אבן', sub: 'קטנה', see: null, bold: false, italic: false })
    setCaption(captionPlace(), { label: 'איור', body: 'חדש', above: false, fmt: 'num', chap: false })
  })
  await goTo('איור 1')
  out.figures.push(await changes(() => dialog('figures_toc', { press: 'עדכון' }), 'TOC'))
  await goTo('גשר, 2')
  out.fresh = await changes(() => dialog('index_insert', { press: 'עדכון' }))
  out.errors = errs
  await browser.close()
  s.p.kill()
  await w(300)
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 })
  console.log(JSON.stringify(out))
  process.exit(0)
})().catch(e => {
  console.log(JSON.stringify({ ...out, error: String(e).slice(0, 300) }))
  process.exit(1)
})
