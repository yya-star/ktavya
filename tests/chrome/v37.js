// אותיות מיוחדות, דיבור המתחיל אוטומטי, שמות קדושים, איחוד Word, קישוט מספר עמוד, גופנים חסרים, מה חדש וסיור
const puppeteer = require('puppeteer-core')
const opened = require('./opened.js')
const fs = require('fs')
const path = require('path')
const html = process.argv[2]
const w = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud37-' + Date.now()
  })
  const p = (await b.pages())[0]
  p.on('dialog', d => d.accept())
  const errs = []
  p.on('pageerror', e => errs.push(String(e).slice(0, 120)))
  await p.setViewport({ width: 1400, height: 900 })
  // הבדיקה נבנתה על חיבור חדש בעימוד תורני
  await p.evaluateOnNewDocument(() => {
    try {
      const k = 'ktav-studio-prefs',
        o = JSON.parse(localStorage.getItem(k) || '{}')
      if (!('newDocLayout' in o)) o.newDocLayout = 'torani'
      localStorage.setItem(k, JSON.stringify(o))
    } catch (e) {}
  })
  await p.goto('file://' + html)
  await opened(p, 2200)
  const fx = n => fs.readFileSync(path.join(__dirname, '../fixtures', n)).toString('base64')
  const r = await p.evaluate(
    async (f1, f2, f3) => {
      const { app } = await import('ky/src/ctx.js')
      const { runCommand } = await import('ky/src/commands.js')
      const { TextSelection } = await import('prosemirror-state')
      const { schema } = await import('ky/src/doc/schema.js')
      const w = ms => new Promise(r => setTimeout(r, ms))
      const out = {}
      const v = app.view
      const P = t => schema.nodes.paragraph.create(null, schema.text(t))
      v.dispatch(
        v.state.tr.replaceWith(0, v.state.doc.content.size, [
          P('בראשית ברא אלהים את השמים'),
          P('ויאמר יהוה אל משה. ויהודה הלך'),
          P('ואמר רבא – כך הדין'),
          P('פסקה בלי סוף מוגדר כאן ובכלל לא'),
          P('וכו׳ ממשיך'),
          P('ושמואל אמר וכו׳ ממשיך')
        ])
      )
      // אותיות: האות הראשונה גדולה (בלי סימון – האות שלפני הסמן)
      v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 2)))
      runCommand('letter_big')
      await w(100)
      const marks = pos =>
        v.state.doc
          .resolve(pos)
          .marks()
          .map(m => m.type.name + (m.attrs.pct ? ':' + m.attrs.pct : ''))
          .sort()
          .join(',')
      out.big = marks(2)
      v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 3, 4)))
      runCommand('letter_hang')
      await w(100)
      out.hang = marks(4)
      runCommand('letter_normal')
      await w(100)
      out.normal = marks(4)
      v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 5)))
      runCommand('nun_inverted')
      await w(100)
      out.nun = v.state.doc.firstChild.textContent.includes('׆')
      runCommand('undo')
      await w(50)
      // דיבור המתחיל
      const { detectLead } = await import('ky/src/editor/hebletters.js')
      out.detect = [
        'ויאמר יהוה אל משה. ויהודה',
        'ואמר רבא – כך',
        'פסקה בלי סוף מוגדר כאן ובכלל',
        '1. סעיף',
        'ושמואל אמר וכו׳ ממשיך'
      ].map(detectLead)
      v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 1)))
      runCommand('auto_dibur')
      await w(100)
      out.leads = []
      v.state.doc.forEach(n => out.leads.push(n.attrs.lead || 0))
      // שמות קדושים
      const pf = await import('ky/src/ui/pages/preflight.js')
      out.divineFind = pf
        .findDivine('ויאמר יהוה ליהוה יהודה אלהים באלהים אלהינו אֱלֹהִים')
        .map(f => f.text.replace(/[֑-ׇ]/g, '') + '>' + f.to)
      const items = (await pf.collect()).filter(i => i.kind === 'שם קדוש')
      out.divineItems = items.length
      items[0]?.fix.run()
      await w(100)
      out.afterFix = v.state.doc.firstChild.textContent
      // קישוט מספר עמוד
      app.meta.layout.page.pageNumOrn = 'diamond'
      app.meta.layout.page.pageNum = 'bottom-center'
      app.metaChanged()
      app.ui.setView('pages')
      await w(2500)
      out.pnum = [...document.querySelectorAll('.pages-wrap .pnum, .pages-wrap .phnum')].map(x => x.textContent)[0]
      app.ui.setView('write')
      await w(300)
      // גופנים חסרים
      app.meta.styles.para.body.font = 'NoSuchFontXYZ'
      app.metaChanged()
      await w(100)
      await pf.missingFontsDialog()
      await w(200)
      const dlg = [...document.querySelectorAll('.dlg')].at(-1)
      out.missingDlg = !!dlg && /גופנים חסרים/.test(dlg.textContent) && /NoSuchFontXYZ/.test(dlg.textContent)
      dlg?.querySelector('.dlg-foot .pri')?.click()
      await w(200)
      out.fontFixed = app.meta.styles.para.body.font
      // איחוד Word
      const mk = (b64, name) => {
        const bin = atob(b64),
          u = new Uint8Array(bin.length)
        for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i)
        return new File([u], name)
      }
      const M = await import('ky/src/io/mergedocx.js')
      out.order = ['סימן יב.docx', 'סימן ג.docx', 'סימן טו.docx', 'פרק 2.docx', 'מבוא.docx']
        .sort((a, b) => M.nameOrder(a) - M.nameOrder(b))
        .join(' | ')
      const n0 = app.tabs.length
      const t = await M.mergeFiles([mk(f1, 'סימן ב.docx'), mk(f2, 'סימן א.docx'), mk(f3, 'סימן ג.docx')], {
        heading: true,
        pageBreak: true
      })
      await w(300)
      let heads = [],
        breaks = 0
      app.view.state.doc.forEach(n => {
        if (n.type.name === 'heading' && n.attrs.level === 1 && /^סימן/.test(n.textContent)) heads.push(n.textContent)
        if (n.type.name === 'page_break') breaks++
      })
      out.merge = { tabs: app.tabs.length - n0, heads, breaks, active: app.tab === t }
      // מה חדש וסיור
      const W = await import('ky/src/ui/shell/whatsnew.js')
      W.whatsNewDialog('3.6')
      await w(200)
      const wd = [...document.querySelectorAll('.dlg')].at(-1)
      // Version 3.6 is not a prefix match for 3.60, 3.61 or 3.62.
      const versions = [...(wd?.querySelectorAll('.whatsnew h3') || [])].map(h => h.textContent.trim())
      out.whatsNew = versions.includes('גרסה 3.7') && !versions.includes('גרסה 3.6')
      wd?.querySelector('.dlg-foot .pri')?.click()
      await w(100)
      W.startTour()
      await w(200)
      const steps = []
      for (let i = 0; i < 8 && document.querySelector('.tour'); i++) {
        steps.push(document.querySelector('.tour-n').textContent)
        document.querySelector('.tour-box .pri').click()
        await w(80)
      }
      out.tour = { steps: steps.length, closed: !document.querySelector('.tour') }
      return out
    },
    fx('word.docx'),
    fx('lo.docx'),
    fx('pandoc.docx')
  )
  r.errors = errs
  console.log(JSON.stringify(r, null, 1))
  await b.close()
})()
