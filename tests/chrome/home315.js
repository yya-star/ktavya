// לשונית "בית": יישור עם סמלי קווים (4 כפתורים כולל ימין), קבוצת הזחה אחת, כתב עילי/תחתי/חוצה גלויים,
// סגנון פסקה מבטל עיצוב ידני (כמו ב־Word), עיצוב לפי סוג תוכן (גוף ומדור ביאורים), תפריט דיבור המתחיל, סמל SVG בסרגל הגישה המהירה.
// usage: node home315.js <KtavYad.html>
const puppeteer = require('puppeteer-core')
const w = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud315-' + Date.now()
  })
  const errs = [],
    out = {}
  const p = await b.newPage()
  await p.setViewport({ width: 1500, height: 900 })
  p.on('pageerror', e => errs.push(String(e).slice(0, 150)))
  p.on('dialog', d => d.accept())
  await p.goto('file://' + process.argv[2])
  await w(2500)
  out.ribbon = await p.evaluate(() => {
    const vis = id => {
      const x = [...document.querySelectorAll('[data-cmd="' + id + '"]')].find(e => e.offsetParent)
      if (x) return x.querySelector('svg') ? 'svg' : 'txt'
      const group = document.querySelector('[data-menu-items~="' + id + '"]')
      return group?.offsetParent ? 'menu' : null
    }
    return Object.fromEntries(
      [
        'align_right',
        'align_center',
        'align_left',
        'align_justify',
        'last_center',
        'indent_less',
        'indent_more',
        'first_indent',
        'hanging_indent',
        'indent2',
        'mark_strike',
        'mark_sub',
        'mark_sup',
        'format_by_type'
      ].map(id => [id, vis(id)])
    )
  })
  // לחיצה על כפתורי יישור דרך העכבר
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const { TextSelection } = await import('prosemirror-state')
    app.ui.setView?.('write')
    app.ui.writeLayout?.('flow')
    await new Promise(r => setTimeout(r, 400))
    const S = app.view.state.schema,
      N = S.nodes
    app.view.dispatch(
      app.view.state.tr.replaceWith(0, app.view.state.doc.content.size, [
        N.paragraph.create({ id: 'p1' }, S.text('פסקה ראשונה')),
        N.paragraph.create({ id: 'p2' }, S.text('פסקה שנייה'))
      ])
    )
    app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, 3)))
    app.view.focus()
  })
  const click = async id => {
    // Floating menus position asynchronously. Click only after their row is visible and stable.
    const selector = '.ribbon [data-cmd="' + id + '"]'
    const direct = await p.evaluate(s => [...document.querySelectorAll(s)].some(el => el.offsetParent), selector)
    if (direct) await p.locator(selector).setTimeout(4000).click()
    else {
      await p
        .locator('.ribbon [data-menu-items~="' + id + '"]')
        .setTimeout(4000)
        .click()
      await p
        .locator('.menu [data-cmd="' + id + '"]')
        .setTimeout(4000)
        .click()
    }
    await w(200)
  }
  const a = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const n = app.view.state.doc.firstChild.attrs
      return { align: n.align, lastCenter: n.lastCenter, indent: n.indent, firstIndent: n.firstIndent, style: n.style }
    })
  const res = {}
  for (const id of ['align_right', 'align_center', 'align_left', 'align_justify']) {
    await click(id)
    res[id] = (await a()).align
  }
  // בחיבור חדש השורה האחרונה כבר במרכז: הלחיצה הראשונה מבטלת, והשנייה מחזירה
  await click('last_center')
  res.lastOff = (await a()).lastCenter
  await click('last_center')
  res.last = (await a()).lastCenter
  await click('indent_more')
  await click('first_indent')
  res.ind = await a()
  // סגנון פסקה מבטל את העיצוב הידני
  await p.evaluate(async () => {
    const { runCommand } = await import('ky/src/commands.js')
    runCommand('style_source')
  })
  await w(200)
  res.afterStyle = await a()
  out.clicks = res
  // עיצוב לפי סוג תוכן
  out.bytype = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const { apply } = await import('ky/src/ui/dialogs/bytype.js')
    const N = app.view.state.schema.nodes,
      S = app.view.state.schema
    app.view.dispatch(
      app.view.state.tr.replaceWith(0, app.view.state.doc.content.size, [
        N.paragraph.create({ id: 'q1', align: 'left' }, S.text('א')),
        N.paragraph.create({ id: 'q2', style: 'source', align: 'left' }, S.text('ב'))
      ])
    )
    apply('body', { align: 'center', lastCenter: '1', font: '', size: '14', lh: '', manual: true })
    const st = app.meta.styles.para[app.meta.settings.defaultStyle || 'body']
    const d = app.view.state.doc
    const sec = app.meta.layout.sections.find(s => s.systems.length && s.position !== 'hidden')
    apply('sec:' + sec.id, { align: 'right', font: '', size: '9', lh: '', manual: true })
    const r = {
      styleAlign: st.align,
      styleLast: st.lastCenter,
      size: st.size,
      q1: d.child(0).attrs.align,
      q2: d.child(1).attrs.align,
      secAlign: sec.align,
      secSize: sec.fontSize
    }
    const { undo } = await import('prosemirror-history')
    undo(app.view.state, app.view.dispatch)
    r.undoSec = app.meta.layout.sections.find(s => s.id === sec.id).align !== 'right'
    return r
  })
  // תפריט דיבור המתחיל
  out.dibur = await p.evaluate(async () => {
    const { RIBBON } = await import('ky/src/ui/shell/ribbon.js')
    const g = RIBBON.find(t => t.id === 'torah').groups.find(g => g.id === 't_lead')
    return g.items[0].items
  })
  // החלונות נפתחים בלי שגיאה
  out.dialogs = await p.evaluate(async () => {
    const { runCommand } = await import('ky/src/commands.js')
    const r = []
    for (const id of ['format_by_type', 'dibur_help']) {
      runCommand(id)
      await new Promise(r => setTimeout(r, 500))
      const d = document.querySelector('.dlg')
      r.push(d ? d.querySelector('h2').textContent : 'none')
      d?.querySelector('.dlg-x')?.click()
      await new Promise(r => setTimeout(r, 200))
    }
    return r
  })
  // סמל SVG בסרגל הגישה המהירה
  out.qa = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    app.prefs.qa = ['align_center']
    app.emit('qa')
    await new Promise(r => setTimeout(r, 300))
    const bt = document.querySelector('.qa-cmd[data-cmd=align_center]')
    return bt ? (bt.querySelector('svg') ? 'svg' : bt.textContent.slice(0, 20)) : null
  })
  const R = out.ribbon,
    C = out.clicks,
    B = out.bytype
  out.check = {
    svgAlign: ['align_right', 'align_center', 'align_left', 'align_justify', 'last_center'].every(k => R[k] === 'svg'),
    indentGroup: ['indent_less', 'indent_more', 'first_indent', 'hanging_indent', 'indent2'].every(k => R[k]),
    marks: R.mark_strike && R.mark_sub && R.mark_sup ? true : false,
    byTypeBtn: !!R.format_by_type,
    aligns:
      C.align_right === 'right' &&
      C.align_center === 'center' &&
      C.align_left === 'left' &&
      C.align_justify === 'justify',
    last: C.lastOff === false && C.last === true,
    ind: C.ind.indent > 0 && C.ind.firstIndent > 0,
    styleClears:
      C.afterStyle.style === 'source' &&
      C.afterStyle.align == null &&
      C.afterStyle.indent == null &&
      C.afterStyle.lastCenter == null,
    bytypeBody: B.styleAlign === 'center' && B.styleLast === true && B.size === 14 && B.q1 == null && B.q2 === 'left',
    bytypeSec: B.secAlign === 'right' && B.secSize === 9 && B.undoSec,
    diburMenu: out.dibur.includes('auto_dibur') && out.dibur.includes('dibur_help'),
    qaSvg: out.qa === 'svg',
    dialogs: out.dialogs[0] === 'עיצוב לפי סוג תוכן' && /דיבור המתחיל/.test(out.dialogs[1])
  }
  out.errors = errs
  console.log(JSON.stringify(out, null, 1))
  if (Object.values(out.check).includes(false) || errs.length) process.exitCode = 1
  await b.close()
})().catch(e => {
  console.error(e)
  process.exit(1)
})
