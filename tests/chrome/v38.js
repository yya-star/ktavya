// סולם יישור, מפת שורות מרווחות, כוס הפוכה, אות פתיחה לפי שורות, מספור סעיפים, דפים מיוחדים, תצוגה מקדימה
const puppeteer = require('puppeteer-core')
const html = process.argv[2]
const w = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud38-' + Date.now()
  })
  const p = (await b.pages())[0]
  p.on('dialog', d => d.accept())
  const errs = []
  p.on('pageerror', e => errs.push(String(e).slice(0, 160)))
  await p.setViewport({ width: 1400, height: 900 })
  // הבדיקה נבנתה על חיבור חדש בעימוד תורני
  await p.evaluateOnNewDocument(() => {
    try {
      const k = 'ktav-studio-prefs',
        o = JSON.parse(localStorage.getItem(k) || '{}')
      if (!('newDocLayout' in o)) o.newDocLayout = 'torani'
      // חלונית העימוד – הכל ובכל שינוי, כמו לפני העימוד החלקי
      if (!('paneScope' in o)) o.paneScope = 'all'
      if (!('paneRefresh' in o)) o.paneRefresh = 'auto'
      localStorage.setItem(k, JSON.stringify(o))
    } catch (e) {}
  })
  await p.goto('file://' + html)
  await w(2200)
  const r = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const { runCommand } = await import('ky/src/commands.js')
    const { TextSelection } = await import('prosemirror-state')
    const { schema } = await import('ky/src/doc/schema.js')
    const w = ms => new Promise(r => setTimeout(r, ms))
    const out = {}
    const v = app.view
    const P = (t, a = {}) => schema.nodes.paragraph.create(a, schema.text(t))
    const H = t => schema.nodes.heading.create({ level: 1 }, schema.text(t))
    const long =
      'והנה בעניין זה יש לעיין היטב בדברי הראשונים שכתבו בזה דברים ארוכים ונפלאים ובכל אופן נראה לומר שהעיקר כדברי המחבר שכתב כן בפירוש ולא חילק בין המקרים השונים שהזכירו האחרונים בספריהם '
    const loose =
      'אבגדהוזחטיכלמנסעפצקרשתאבגדהוזחטי כלמנסעפצקרשתאבגדהוזחטיכלמנ סעפצקרשתאבגדהוזחטיכלמנסעפצקר שתאבגדהוזחטיכלמנסעפצקרשתאבג דהוזחטיכלמנסעפצקרשת אבגדהוזחטיכלמנסעפצקרשתאב '
    v.dispatch(
      v.state.tr.replaceWith(0, v.state.doc.content.size, [
        H('סימן'),
        P('(א) ' + long),
        P('(ב) ' + long),
        P('הערה בלי מספר באמצע'),
        P('(ג) ' + long),
        H('סימן שני'),
        P('(א) ' + long),
        P('(ה) ' + long),
        P(long + long + long, { ending: 'goblet' }),
        P(loose.repeat(3)),
        P(long, { dropcap: 2 })
      ])
    )
    // המרת מספרים שהוקלדו
    const S = await import('ky/src/editor/seifnum.js')
    out.detect = ['(יב) טקסט', 'סעיף ג׳ טקסט', 'טו. טקסט', 'מבוא. טקסט', '12. טקסט', 'א׳ טקסט'].map(t => {
      const d = S.detectTyped(t)
      return d ? d.fmt + ':' + d.value : null
    })
    const plan = S.convertTyped()
    await w(150)
    out.plan = plan.map(x => ({ sid: x.sid, fmt: x.fmt, n: x.hits.length, gaps: x.gaps }))
    const { computeNumbering } = await import('ky/src/editor/plugins.js')
    const num = computeNumbering(v.state.doc, app.meta)
    const labs = []
    v.state.doc.forEach(n => {
      if (n.type.name === 'paragraph') labs.push(num.paras.get(n.attrs.id) || '-')
    })
    out.labels = labs.join(' ')
    out.textStart = v.state.doc.child(1).textContent.slice(0, 6)
    out.editorNums = [...document.querySelectorAll('.ProseMirror .snum')].map(x => x.textContent).join(' ')
    // מחיקת סעיף – המספור מתעדכן לבד
    let pos = 0
    v.state.doc.forEach((n, p, i) => {
      if (i === 2) pos = p
    })
    v.dispatch(v.state.tr.delete(pos, pos + v.state.doc.child(2).nodeSize))
    await w(150)
    out.editorNums2 = [...document.querySelectorAll('.ProseMirror .snum')].map(x => x.textContent).join(' ')
    runCommand('undo')
    await w(100)
    // עימוד: כוס הפוכה, אות פתיחה בשתי שורות, מספרי סעיפים בעמוד
    app.ui.setView('pages')
    await w(3500)
    const wrap = document.querySelector('.pages-wrap') || app.pv.wrap
    const gob = wrap.querySelector('p.goblet')
    const tf = gob ? [...gob.querySelectorAll(':scope > .gb-t')].map(x => Math.round(parseFloat(x.style.height))) : null
    out.goblet = { found: !!gob, taper: tf && tf.length === 2 && tf[0] > 0 && tf[0] === tf[1] }
    if (gob) {
      // רוחב השורות האחרונות הולך וקטן
      const { lineStats } = await import('ky/src/layout/justify.js')
      const ls = lineStats(gob, app.pv.state.zoom).map(l => Math.round(l.right - l.left))
      const t = ls.slice(-4)
      out.goblet.narrowing = t.every((x, i) => i === 0 || x < t[i - 1])
    }
    out.pageNums = [...wrap.querySelectorAll('.page .snum')].map(x => x.textContent.trim()).join(' ')
    const dc = wrap.querySelector('p.dropcap[data-dropcap="2"]')
    out.dropcap2 =
      !!dc &&
      parseFloat(getComputedStyle(dc, '::first-letter').fontSize) < parseFloat(getComputedStyle(dc).fontSize) * 2.2
    // מפת שורות מרווחות
    const L = await import('ky/src/ui/pages/loosemap.js')
    const sum = L.drawLooseMap(wrap, app.pv.state.zoom)
    out.looseFound = sum.count[1] + sum.count[2] + sum.count[3] > 3
    out.looseMarks = wrap.querySelectorAll('.lm-mark').length > 0
    L.clearLooseMap(wrap)
    // סולם יישור: אותו מספר עמודים ואותם טווחים, ופחות שורות מרווחות מאוד
    const ledger0 = JSON.stringify(app.pv.state.result.ledger),
      pages0 = app.pv.state.result.pages.length,
      bad0 = sum.count[2] + sum.count[3]
    runCommand('just_ladder')
    await w(3500)
    out.ladder = {
      samePages: app.pv.state.result.pages.length === pages0,
      sameLedger: JSON.stringify(app.pv.state.result.ledger) === ledger0,
      spans: wrap.querySelectorAll('.jl').length > 0
    }
    const sum2 = L.drawLooseMap(wrap, app.pv.state.zoom)
    out.ladder.fewer = sum2.count[2] + sum2.count[3] < bad0
    L.clearLooseMap(wrap)
    runCommand('just_ladder')
    await w(300)
    // דפים מיוחדים
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 1)))
    runCommand('title_page_memorial')
    await w(100)
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, v.state.doc.content.size - 1)))
    runCommand('title_page_blank')
    await w(100)
    const looks = []
    v.state.doc.forEach(n => {
      if (n.type.name === 'title_page') looks.push(n.attrs.look)
    })
    out.looks = looks.join(',')
    await w(3500)
    out.specialPages = [...wrap.querySelectorAll('.page.title-pg')]
      .map(pg =>
        [
          pg.querySelector('section.tp-memorial') ? 'memorial' : pg.querySelector('section.tp-blank') ? 'blank' : '?',
          !!pg.querySelector('.pnum,.phnum')
        ].join(':')
      )
      .join(' ')
    // תצוגה מקדימה
    const PP = await import('ky/src/ui/pages/printpreview.js')
    const d = await PP.printPreview()
    await w(300)
    const dlg = document.querySelector('.pp-dlg')
    out.preview = {
      sheets: dlg?.querySelectorAll('.pp-sheet').length,
      pages: app.pv.state.result.pages.length,
      info: /עמודים/.test(dlg?.querySelector('.pp-info')?.textContent || '')
    }
    const cb = [...dlg.querySelectorAll('.pp-bar input')][0]
    cb.click()
    await w(1500)
    out.preview.press =
      dlg.querySelectorAll('.press-sheet').length === out.preview.sheets &&
      dlg.querySelectorAll('.crop-mark').length > 0
    out.preview.noPrintRoot = !document.querySelector('#print-root .page')
    d.close()
    await w(100)
    return out
  })
  r.errors = errs
  console.log(JSON.stringify(r, null, 1))
  await b.close()
})()
