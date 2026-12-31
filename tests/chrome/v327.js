// פריסת הדפסה – מה שרואים בדפי הכתיבה הוא מה שיודפס.
// חיבור חדש בפריסת הדפסה (ולפי ההעדפה), חיבור קיים בעימוד התורני; בלי חלונית עימוד; הערות שוליים הכי למטה; כותרת רצה ומספר עמוד;
// הזחת שורה שנייה יציבה (לא גדלה בכל מדידה) ובלי עמוד ארוך מהמחושב; הדפסה: כל שורה בגיליון (במצב הדפסה) במקום שלה בדף הכתיבה;
// תצוגה מקדימה מדפי הכתיבה; מברשת העיצוב מעתיקה אות פתיחה וכוס הפוכה (לא במסמך Word).
// usage: node v327.js <KtavYad.html>
const puppeteer = require('puppeteer-core')
const w = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud327-' + Date.now()
  })
  const errs = [],
    out = {}
  const p = await b.newPage()
  await p.setViewport({ width: 1400, height: 1000 })
  p.on('pageerror', e => errs.push(String(e).slice(0, 150)))
  p.on('dialog', d => d.accept())
  await p.evaluateOnNewDocument(() => {
    window.print = () => {
      window.__printed = (window.__printed || 0) + 1
    }
    // דפי הכתיבה עם יישור הטורים, ושמירה כ־‎.ktav – כמו בשאר הבדיקות (run-all.js)
    const k = 'ktav-studio-prefs',
      o = JSON.parse(localStorage.getItem(k) || '{}')
    localStorage.setItem(k, JSON.stringify({ writeView: 'full', saveFormat: 'ktav', ...o }))
  })
  await p.goto('file://' + process.argv[2])
  await w(2500)
  Object.assign(
    out,
    await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const w = ms => new Promise(r => setTimeout(r, ms))
      const F = await import('ky/src/io/fileops.js')
      const { newDocMeta } = await import('ky/src/doc/model.js')
      const PL = await import('ky/src/ui/pages/printlayout.js')
      const { sampleDoc } = await import('ky/src/doc/sample.js')
      const { schema } = await import('ky/src/doc/schema.js')
      const { newId } = await import('ky/src/util.js')
      const o = {}
      // ברירות מחדל לחיבור חדש
      o.prefDefault = app.prefs.newDocLayout
      o.newDefault = PL.applyNewDocLayout(newDocMeta('א')).settings.printLayout
      o.newMb = PL.applyNewDocLayout(newDocMeta('א'), 'mb').settings.printLayout
      o.newRegular = PL.applyNewDocLayout(newDocMeta('א'), 'regular').settings.printLayout
      app.prefs.newDocLayout = 'torani'
      o.newWhenTorani = PL.applyNewDocLayout(newDocMeta('א')).settings.printLayout
      app.prefs.newDocLayout = 'print'
      o.existing = newDocMeta('ישן').settings.printLayout === undefined
      // חיבור הדוגמה בפריסת הדפסה, עם הערת שוליים וביאור באותה פסקה
      const s = sampleDoc()
      PL.applyNewDocLayout(s.meta)
      delete s.meta.settings.plPaginate // הדפסה של דפי הכתיבה, לא "עימוד בסיסי" של חיבור חדש
      const N = schema.nodes,
        note = (sys, t) => N.note.create({ id: newId('n'), sys }, schema.text(t))
      const extra = N.paragraph.create({ id: newId() }, [
        schema.text('פסקה עם הערת שוליים'),
        note('s4', 'הערת שוליים'),
        schema.text(' וביאור'),
        note('s1', 'ביאור אחרי הערת השוליים')
      ])
      F.addTab(F.makeTab(s.doc.type.create(s.doc.attrs, [extra, ...s.doc.content.content]), s.meta))
      app.ui.setView('write')
      await w(2500)
      const pw = app.pageWrite
      o.pl = PL.printLayoutOn()
      o.pagesView = pw.active
      app.ui.setView('split')
      await w(300)
      app.ui.togglePages()
      await w(200)
      app.ui.setView('onpage')
      await w(300)
      // חלונית העימוד נפתחת גם בפריסת הדפסה (v328), ו"על הדף" עדיין לא – דפי הכתיבה נשארים
      o.staysWriting = pw.active && !document.body.classList.contains('onpage')
      app.ui.setView('write')
      await w(300)
      // סדר המערכות בתחתית העמוד
      const box = pw.pageEls.get(pw.pages[0].uid).notesBox
      const order = [...box.querySelectorAll('.pw-sys')].map(x => x.dataset.sys)
      o.footLast = order.at(-1) === 's4' && order.length > 1
      // כותרת רצה ומספר עמוד
      o.heads = [
        pw.firstHeader.textContent,
        ...pw.pages.slice(0, -1).map(pg => pw.pageEls.get(pg.uid).top.textContent)
      ].map(t => !!t)
      o.nums = [...document.querySelectorAll('.pw-num')].map(x => x.textContent)
      // הזחת שורה שנייה: יציבה, וכל עמוד בגובה הדף
      const ind = () =>
        [...app.view.dom.querySelectorAll('p.smart-indent')].map(p =>
          Math.round(parseFloat(getComputedStyle(p).getPropertyValue('--ky-indent')) || 0)
        )
      const i1 = ind()
      pw.paginate(true)
      await w(300)
      pw.paginate(true)
      await w(300)
      const i2 = ind()
      o.indentStable = JSON.stringify(i1) === JSON.stringify(i2)
      o.indentSane = i2.every(x => x < 200)
      const g = pw.geom(),
        r = pw.ratio()
      let top = pw.paper.getBoundingClientRect().top
      o.pageHeights = pw.pages.map(pg => {
        const e = pw.pageEls.get(pg.uid)
        const h = (e.foot.getBoundingClientRect().bottom - top) / r
        top = e.gap.getBoundingClientRect().bottom
        return Math.abs(h - g.H) <= 2.5
      })
      // תצוגה מקדימה מדפי הכתיבה
      const { printPreview } = await import('ky/src/ui/pages/printpreview.js')
      await printPreview()
      await w(600)
      o.previewSheets = document.querySelectorAll('.pp-stage .standard-print-shell').length === pw.pages.length
      o.previewNoPress = ![...document.querySelectorAll('.dlg-foot button')].some(x => /דפוס/.test(x.textContent))
      document.querySelector('.dlg-foot button:last-child').click()
      await w(200)
      // מיקום כל שורה לפני ההדפסה (בדף הכתיבה)
      // כל מלבן טקסט (y, קצה ימני, רוחב) יחסית לראש העמוד ולשמאל הדף
      // (בלי מה שבתוך גבול עמוד – בלוק הביאורים שבתוך פסקה שנחתכת)
      const lines = (root, ox, oy) => {
        const res = [],
          tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
        let n
        while ((n = tw.nextNode())) {
          const el = n.parentElement
          if (el.closest('.pw-w,.pw-margin') || !el.closest('p,h1,h2,h3,li')) continue
          const g = document.createRange()
          g.selectNodeContents(n)
          for (const x of g.getClientRects()) {
            if (x.width <= 0.5 || x.height <= 0) continue
            res.push('t@' + (x.top - oy).toFixed(1) + ':' + (x.right - ox).toFixed(1) + ':' + x.width.toFixed(1))
          }
        }
        return res
      }
      window.__src = []
      top = pw.paper.getBoundingClientRect().top
      for (const [k, pg] of pw.pages.entries()) {
        const e = pw.pageEls.get(pg.uid),
          bottom = e.foot.getBoundingClientRect().bottom,
          left = (document.querySelectorAll('.pw-sheet')[k] || pw.paper).getBoundingClientRect().left // שולי מראה – יחסית לגיליון
        for (const l of lines(app.view.dom, left, top)) {
          const y = +l.split('@').at(-1).split(':')[0]
          if (y >= 0 && y < bottom - top) window.__src.push(k + '#' + l)
        }
        top = e.gap.getBoundingClientRect().bottom
      }
      // הדפסה
      const { printCurrent } = await import('ky/src/ui/pages/printmode.js')
      await printCurrent()
      await w(300)
      o.printed =
        window.__printed === 1 && document.querySelectorAll('#print-root .standard-sheet').length === pw.pages.length
      return o
    })
  )
  // אותן שורות בגיליונות ההדפסה, במצב הדפסה
  await p.emulateMediaType('print')
  await w(300)
  const cmp = await p.evaluate(() => {
    const res = [],
      sheets = [...document.querySelectorAll('#print-root .standard-sheet')]
    sheets.forEach((sh, k) => {
      const r = sh.getBoundingClientRect()
      const tw = document.createTreeWalker(sh, NodeFilter.SHOW_TEXT)
      let n
      while ((n = tw.nextNode())) {
        const el = n.parentElement
        if (el.closest('.pw-print-area,.pw-margin') || !el.closest('p,h1,h2,h3,li')) continue
        const g = document.createRange()
        g.selectNodeContents(n)
        for (const x of g.getClientRects()) {
          if (x.width <= 0.5 || x.height <= 0) continue
          res.push(
            k + '#t@' + (x.top - r.top).toFixed(1) + ':' + (x.right - r.left).toFixed(1) + ':' + x.width.toFixed(1)
          )
        }
      }
    })
    const src = window.__src,
      parse = s => {
        const i = s.indexOf('#'),
          pg = s.slice(0, i),
          rest = s.slice(i + 1)
        const at = rest.lastIndexOf('@')
        const [y, x, w] = rest
          .slice(at + 1)
          .split(':')
          .map(Number)
        return { k: pg + '#' + rest.slice(0, at), y, x, w }
      }
    // לכל שורה בדף הכתיבה – השורה הקרובה ביותר באותו גיליון (בלי תלות בטקסט: המשך פסקה מתחיל באמצע)
    const S = src.map(parse),
      P = res.map(parse),
      pg = q => q.k.split('#')[0]
    // מלבן בדף הכתיבה שאין לו מלבן באותו גיליון באותו מקום ובאותו רוחב
    let worst = 0,
      missing = 0
    for (const s of S) {
      const c = P.filter(q => pg(q) === pg(s) && Math.abs(q.w - s.w) <= 2)
      if (!c.length) {
        missing++
        continue
      }
      const d = Math.min(...c.map(q => Math.max(Math.abs(q.y - s.y), Math.abs(q.x - s.x))))
      worst = Math.max(worst, d)
    }
    return { lines: S.length, missing, worstPx: worst }
  })
  await p.emulateMediaType('screen')
  await w(300)
  Object.assign(
    out,
    await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const w = ms => new Promise(r => setTimeout(r, ms))
      const PL = await import('ky/src/ui/pages/printlayout.js')
      const o = {}
      // מברשת העיצוב: אות פתיחה וכוס הפוכה
      const { copyFormat, pasteFormat } = await import('ky/src/commands/format.js')
      const { TextSelection } = await import('prosemirror-state')
      const v = app.view
      let ps = []
      v.state.doc.forEach((n, pos) => {
        if (n.type.name === 'paragraph' && n.textContent.length > 20) ps.push(pos)
      })
      v.dispatch(
        v.state.tr.setNodeMarkup(ps[1], null, { ...v.state.doc.nodeAt(ps[1]).attrs, dropcap: 2, ending: 'goblet' })
      )
      v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, ps[1] + 3)))
      copyFormat()
      v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, ps[2] + 3)))
      pasteFormat()
      const a = v.state.doc.nodeAt(ps[2]).attrs
      o.painterCopies = a.dropcap === 2 && a.ending === 'goblet'
      app.meta.word = {}
      v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, ps[3] + 3)))
      pasteFormat()
      delete app.meta.word
      const a3 = v.state.doc.nodeAt(ps[3]).attrs
      o.painterNotInWord = !a3.dropcap && !a3.ending
      // כיבוי: חזרה לעימוד התורני
      PL.setPrintLayout(false)
      await w(300)
      app.ui.setView('split')
      await w(500)
      o.offSplit = app.prefs.view === 'split' && !document.querySelector('.pages-pane').classList.contains('hidden')
      app.ui.setView('write')
      return o
    })
  )
  // טבלה ארוכה נחתכת בין שורות, וכל עמוד בגובה הדף
  Object.assign(
    out,
    await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const w = ms => new Promise(r => setTimeout(r, ms))
      const { makeTab, addTab } = await import('ky/src/io/fileops.js')
      const { newDocMeta } = await import('ky/src/doc/model.js')
      const PL = await import('ky/src/ui/pages/printlayout.js')
      const { schema: S } = await import('ky/src/doc/schema.js')
      const { newId } = await import('ky/src/util.js')
      const p = t => S.nodes.paragraph.create({ id: newId() }, S.text(t)),
        long = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת. '
      const rows = []
      for (let i = 1; i <= 70; i++)
        rows.push(
          S.nodes.table_row.create(
            null,
            [String(i), 'שורה ' + i + (i % 7 == 0 ? ' ' + long : ''), '—'].map(x =>
              S.nodes.table_cell.create(null, p(x))
            )
          )
        )
      const doc = S.nodes.doc.create(null, [p(long.repeat(8)), S.nodes.table.create(null, rows), p(long)])
      const tm = PL.applyNewDocLayout(newDocMeta('טבלה'))
      delete tm.settings.plPaginate
      addTab(makeTab(doc, tm))
      app.ui.setView('write')
      await w(2500)
      const pw = app.pageWrite,
        g = pw.geom(),
        r = pw.ratio()
      let top = pw.paper.getBoundingClientRect().top
      const o = { tableRowBreaks: pw.pages.filter(x => x.brk && x.brk.row).length >= 2 }
      o.tablePageHeights = pw.pages.every(pg => {
        const e = pw.pageEls.get(pg.uid)
        const h = (e.foot.getBoundingClientRect().bottom - top) / r
        top = e.gap.getBoundingClientRect().bottom
        return Math.abs(h - g.H) <= 2.5
      })
      const t = document.querySelector('.ProseMirror table'),
        c = t.querySelector('td:not(.pw-w td)')
      o.tableCellsWide = c.getBoundingClientRect().width > 100
      return o
    })
  )
  out.printLines = cmp.lines > 100
  out.printAllThere = cmp.missing <= 2
  out.printSamePlace = cmp.worstPx <= 2
  if (cmp.worstPx > 2) out.printWorst = cmp.worstPx
  console.log(JSON.stringify(out, null, 1))
  if (errs.length) console.log('ERRORS', errs)
  await b.close()
})()
