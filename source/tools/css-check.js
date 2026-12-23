// בדיקה שסידור מחדש של קבצי העיצוב לא שינה כלום במסך.
// משווה שתי בניות של KtavYad.html: מריץ כל פקודה רשומה (כמו tests/chrome/cmds.js) בערכה בהירה וכהה,
// ובכל מצב משווה את העיצוב המחושב (כל התכונות, כולל ::before/::after) של כל האלמנטים בדף.
// משתני CSS (--x) לא נכללים: הסדר שלהם ברשימה משתנה עם סדר הכללים, וההשפעה שלהם נבדקת דרך התכונות שמשתמשות בהם.
// שימוש: node tools/css-check.js <לפני.html> <אחרי.html>   (CHROME = נתיב לדפדפן; puppeteer-core מ־tests/chrome)
const path = require('path'),
  fs = require('fs')
const puppeteer = require(path.join(__dirname, '../../tests/chrome/node_modules/puppeteer-core'))
const args = process.argv.slice(2),
  ci = args.indexOf('--classes')
// --classes <קובץ>: רק איסוף צירופי המחלקות שמופיעים יחד על אלמנט (בכל המצבים) – css-topics.py משתמש בהם
const CLASSES = ci >= 0 ? path.resolve(args.splice(ci, 2)[1]) : null
// --comatch <סלקטורים.json> <קובץ>: זוגות כללים (מ־css-topics.py --dump07) שחלים על אותו אלמנט באחד המצבים
const mi = args.indexOf('--comatch'),
  COMATCH =
    mi >= 0
      ? args
          .splice(mi, 3)
          .slice(1)
          .map(f => path.resolve(f))
      : null
const [A, B] = args.map(f => path.resolve(f))
const CHROME =
  process.env.CHROME ||
  (process.platform === 'win32'
    ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
    : '/usr/bin/google-chrome')

// רץ בתוך הדף. מחזיר { מצב: גיבוב }, או { מצב: [רשימת אלמנטים ותכונות] } כש־detail מכיל את שם המצב
const scenario = async (theme, detail, collect) => {
  const { app } = await import('ky/src/ctx.js')
  app.prefs.modules = { leaflet: true }
  const { commands, runCommand } = await import('ky/src/commands.js')
  const { example } = await import('ky/src/doc/examples.js')
  const { makeTab, addTab } = await import('ky/src/io/fileops.js')
  const { TextSelection } = await import('prosemirror-state')
  const wait = ms => new Promise(r => setTimeout(r, ms))
  window.print = () => {}
  window.alert = () => {}
  window.confirm = () => true
  window.prompt = () => null
  window.showOpenFilePicker = async () => {
    throw new DOMException('abort', 'AbortError')
  }
  window.showSaveFilePicker = window.showOpenFilePicker
  window.showDirectoryPicker = window.showOpenFilePicker
  HTMLInputElement.prototype.click = function () {}
  HTMLAnchorElement.prototype.click = function () {}
  const st = document.createElement('style')
  st.textContent =
    '*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}'
  document.head.appendChild(st)
  document.body.classList.toggle('theme-dark', theme === 'dark')
  // חיבור קצר (תחילת הדוגמה, כולל ביאורים) – כל האלמנטים בדף נבדקים בכל מצב, ובחיבור ארוך זה איטי מאוד
  const ex = example('writing'),
    d = ex.doc
  addTab(
    makeTab(
      d.copy(d.content.cut(0, d.child(0).nodeSize + d.child(1).nodeSize + d.child(2).nodeSize + d.child(3).nodeSize)),
      ex.meta
    )
  )
  await wait(1500)
  const base = app.view.state.doc
  const reset = () => {
    for (const d of document.querySelectorAll('.dlg-back,.menu,.dropdown,.palette-back,.ctxmenu,.toast')) d.remove()
    if (app.notePanel && app.notePanel.close)
      try {
        app.notePanel.close()
      } catch (e) {}
    document.body.classList.toggle('theme-dark', theme === 'dark')
    const v = app.view
    let tr = v.state.tr.replaceWith(0, v.state.doc.content.size, base.content)
    let pos = null
    tr.doc.descendants((n, p) => {
      if (pos == null && n.isTextblock && n.type.name === 'paragraph' && n.textContent.length > 20) {
        pos = p + 5
        return false
      }
    })
    tr = tr.setSelection(TextSelection.create(tr.doc, pos, pos + 6))
    v.dispatch(tr)
    v.focus()
  }
  const path = el => {
    const a = []
    for (let e = el; e && e !== document.body; e = e.parentElement)
      a.unshift(
        e.tagName.toLowerCase() +
          (e.className && typeof e.className === 'string'
            ? '.' + e.className.trim().split(/\s+/).slice(0, 3).join('.')
            : '')
      )
    return a.slice(-4).join('>')
  }
  const seen = new Set(),
    pairs = new Set()
  const snap = full => {
    for (const el of document.querySelectorAll('[class]'))
      if (el.classList.length > 1) seen.add([...el.classList].sort().join(' '))
    if (collect && collect.rules) {
      const hit = new Map()
      collect.rules.forEach(([key, sels], i) => {
        for (const sel of sels) {
          // בלי מצבים זמניים (ריחוף, מיקוד, סימון) ובלי ::before – כדי לתפוס את האלמנט בכל מצב שלו
          const q = sel
            .replace(
              /:not\(\s*:(hover|focus|focus-visible|focus-within|active|checked|disabled|enabled|placeholder-shown)\s*\)/g,
              ''
            )
            .replace(
              /::?(before|after|placeholder|selection|marker|first-line|first-letter|-webkit-[\w-]+|-moz-[\w-]+)/g,
              ''
            )
            .replace(
              /:(hover|focus-visible|focus-within|focus|active|visited|checked|disabled|enabled|placeholder-shown|indeterminate|target|invalid|valid|read-only|read-write)\b/g,
              ''
            )
          let els
          try {
            els = document.querySelectorAll(q.trim() || '*')
          } catch (e) {
            continue
          }
          for (const el of els) {
            let a = hit.get(el)
            if (!a) hit.set(el, (a = new Set()))
            a.add(i)
          }
        }
      })
      for (const a of hit.values()) {
        const l = [...a]
        for (let x = 0; x < l.length; x++)
          for (let y = x + 1; y < l.length; y++) pairs.add(collect.rules[l[x]][0] + ' ' + collect.rules[l[y]][0])
      }
    }
    if (collect) return ''
    let h = 2166136261 >>> 0
    const rows = []
    for (const el of document.querySelectorAll('body, body *')) {
      for (const pe of [null, '::before', '::after']) {
        const cs = getComputedStyle(el, pe)
        if (pe && (cs.content === 'none' || cs.content === 'normal')) continue
        let s = ''
        for (let i = 0; i < cs.length; i++) {
          const k = cs[i]
          if (k.startsWith('--')) continue
          s += k + ':' + cs.getPropertyValue(k) + ';'
        }
        if (full) rows.push([path(el) + (pe || ''), s])
        for (let i = 0; i < s.length; i++) {
          h ^= s.charCodeAt(i)
          h = Math.imul(h, 16777619) >>> 0
        }
      }
    }
    return full ? rows : h.toString(16)
  }
  const out = {}
  const take = name => {
    out[name] = snap(detail.includes(name))
  }
  take('base')
  for (const id of [...commands.keys()].sort()) {
    if (['close_tab', 'print', 'press'].includes(id)) continue
    try {
      reset()
    } catch (e) {
      out[id] = 'RESET'
      continue
    }
    if (!app.tab || !app.view) {
      out[id] = 'notab'
      continue
    }
    try {
      await Promise.race([Promise.resolve(runCommand(id)), wait(8000)])
    } catch (e) {}
    await wait(/^pl_|fill_page|press|layout/.test(id) ? 3500 : 250)
    take(id)
  }
  if (collect) return { classes: [...seen], pairs: [...pairs] }
  return out
}

async function run(browser, html, theme, detail = [], collect = false) {
  const ctx = await browser.createBrowserContext(),
    p = await ctx.newPage()
  await p.setViewport({ width: 1400, height: 1000 })
  await p.evaluateOnNewDocument(() => {
    try {
      localStorage.setItem(
        'ktav-studio-prefs',
        JSON.stringify({ writeLayout: 'flow', noteStrip: 'off', newDocLayout: 'torani' })
      )
    } catch (e) {}
  })
  await p.goto('file://' + html)
  await new Promise(r => setTimeout(r, 2500))
  const r = await p.evaluate(
    `(${scenario})(${JSON.stringify(theme)}, ${JSON.stringify(detail)}, ${JSON.stringify(collect)})`
  )
  await ctx.close()
  return r
}

;(async () => {
  process.on('unhandledRejection', e => console.log('note: ' + String((e && e.message) || e).split('\n')[0]))
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    protocolTimeout: 1800000
  })
  if (CLASSES || COMATCH) {
    const all = new Set(),
      pairs = new Set(),
      rules = COMATCH ? JSON.parse(fs.readFileSync(COMATCH[0], 'utf8')) : null
    for (const theme of ['light', 'dark']) {
      const r = await run(browser, A, theme, [], { rules })
      r.classes.forEach(c => all.add(c))
      r.pairs.forEach(c => pairs.add(c))
    }
    if (CLASSES) {
      fs.writeFileSync(CLASSES, JSON.stringify([...all].sort(), null, 1) + '\n')
      console.log(all.size + ' class combinations → ' + CLASSES)
    }
    if (COMATCH) {
      fs.writeFileSync(COMATCH[1], JSON.stringify([...pairs].sort(), null, 1) + '\n')
      console.log(pairs.size + ' rule pairs on one element → ' + COMATCH[1])
    }
    try {
      await Promise.race([browser.close(), new Promise(r => setTimeout(r, 15000))])
    } catch (e) {}
    process.exit(0)
  }
  let bad = 0
  for (const theme of ['light', 'dark']) {
    const [a, b] = await Promise.all([run(browser, A, theme), run(browser, B, theme)])
    const diff = Object.keys(a).filter(k => a[k] !== b[k])
    console.log(
      theme +
        ': ' +
        Object.keys(a).length +
        ' states, ' +
        diff.length +
        ' different' +
        (diff.length ? ': ' + diff.join(', ') : '')
    )
    if (!diff.length) continue
    bad += diff.length
    // פירוט: איזה אלמנט ואיזו תכונה (עד 5 מצבים)
    const pick = diff.slice(0, 5),
      [da, db] = await Promise.all([run(browser, A, theme, pick), run(browser, B, theme, pick)])
    for (const k of pick) {
      const ra = da[k],
        rb = db[k]
      if (!Array.isArray(ra) || !Array.isArray(rb)) {
        console.log('  ' + k + ': ' + ra + ' / ' + rb)
        continue
      }
      if (ra.length !== rb.length) console.log('  ' + k + ': element count ' + ra.length + ' vs ' + rb.length)
      let shown = 0
      for (let i = 0; i < Math.min(ra.length, rb.length) && shown < 4; i++)
        if (ra[i][1] !== rb[i][1]) {
          const pa = Object.fromEntries(
            ra[i][1]
              .split(';')
              .filter(Boolean)
              .map(x => [x.slice(0, x.indexOf(':')), x.slice(x.indexOf(':') + 1)])
          )
          const pb = Object.fromEntries(
            rb[i][1]
              .split(';')
              .filter(Boolean)
              .map(x => [x.slice(0, x.indexOf(':')), x.slice(x.indexOf(':') + 1)])
          )
          const props = Object.keys({ ...pa, ...pb })
            .filter(x => pa[x] !== pb[x])
            .slice(0, 4)
            .map(x => x + ': ' + pa[x] + ' → ' + pb[x])
          console.log('  ' + k + ' | ' + ra[i][0] + ' | ' + props.join(' ; '))
          shown++
        }
    }
  }
  try {
    await Promise.race([browser.close(), new Promise(r => setTimeout(r, 15000))])
  } catch (e) {} // ב־Windows מחיקת הפרופיל הזמני נכשלת לפעמים (קובץ נעול)
  console.log(bad ? 'DIFFERENT' : 'IDENTICAL')
  process.exit(bad ? 1 : 0)
})()
