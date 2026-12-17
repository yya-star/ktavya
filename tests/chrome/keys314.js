// קיצורים כמו ב־Word ומספור אוטומטי – דרך המקלדת האמיתית בעורך.
// usage: node keys314.js <KtavYad.html>
const puppeteer = require('puppeteer-core')
const w = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud314-' + Date.now()
  })
  const errs = [],
    out = {}
  const p = await b.newPage()
  await p.setViewport({ width: 1300, height: 900 })
  p.on('pageerror', e => errs.push(String(e).slice(0, 150)))
  p.on('dialog', d => d.accept())
  await p.goto('file://' + process.argv[2])
  await w(2500)
  const fresh = (text = '') =>
    p.evaluate(async text => {
      const { app } = await import('ky/src/ctx.js')
      const { TextSelection } = await import('prosemirror-state')
      app.ui.writeLayout?.('flow')
      app.ui.setView?.('write')
      await new Promise(r => setTimeout(r, 200))
      const S = app.view.state.schema,
        N = S.nodes
      app.view.dispatch(
        app.view.state.tr.replaceWith(0, app.view.state.doc.content.size, [
          N.paragraph.create({ id: 'p1' }, text ? S.text(text) : null)
        ])
      )
      app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, 1 + text.length)))
      app.view.focus()
    }, text)
  const doc = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const o = []
      app.view.state.doc.forEach(n => {
        let d = n.type.name
        if (n.type.name === 'ordered_list' || n.type.name === 'bullet_list')
          d += '(' + (n.attrs.kind || '') + ',' + (n.attrs.order ?? '') + ')'
        o.push(d + ':' + n.textContent)
      })
      return o.join(' | ')
    })
  const key = async (...ks) => {
    for (const k of ks.slice(0, -1)) await p.keyboard.down(k)
    await p.keyboard.press(ks[ks.length - 1])
    for (const k of ks.slice(0, -1).reverse()) await p.keyboard.up(k)
    await w(150)
  }
  // מספור אוטומטי
  for (const [name, typed] of [
    ['num', '1. אחת'],
    ['heb', 'ג. שלישי'],
    ['paren', '(ב) שני'],
    ['bullet', '- תבליט'],
    ['word', 'על. זה'],
    ['mid', 'טקסט 1. ']
  ]) {
    await fresh()
    await p.keyboard.type(typed)
    await w(200)
    out['auto_' + name] = await doc()
  }
  await fresh()
  await p.keyboard.type('1. ')
  await w(150)
  await key('Control', 'KeyZ')
  out.auto_undo = await doc()
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    app.prefs.autoList = false
  })
  await fresh()
  await p.keyboard.type('1. כבוי')
  out.auto_off = await doc()
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    app.prefs.autoList = true
  })
  // קיצורי Word
  const para = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const n = app.view.state.doc.firstChild
      return {
        type: n.type.name,
        level: n.attrs.level || null,
        indent: n.attrs.indent || null,
        style: n.attrs.style || null
      }
    })
  await fresh('טקסט לבדיקה')
  await key('Control', 'KeyM')
  out.ctrlM = (await para()).indent
  await key('Control', 'Shift', 'KeyM')
  out.ctrlShiftM = (await para()).indent
  await fresh('כותרת')
  await key('Control', 'Alt', 'Digit1')
  out.ctrlAlt1 = await para()
  await fresh('תבליט')
  await key('Control', 'Shift', 'KeyL')
  out.ctrlShiftL = await doc()
  // גופן ותחתי/עילי על טקסט מסומן
  const marks = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const o = []
      app.view.state.doc.descendants(n => {
        if (n.isText) o.push(n.marks.map(m => m.type.name + (m.attrs.size ? ':' + m.attrs.size : '')).join('+'))
      })
      return o.join(',')
    })
  const selAll = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const { TextSelection } = await import('prosemirror-state')
      app.view.dispatch(
        app.view.state.tr.setSelection(
          TextSelection.create(app.view.state.doc, 1, app.view.state.doc.firstChild.nodeSize - 1)
        )
      )
      app.view.focus()
    })
  await fresh('אבג')
  await selAll()
  await key('Control', 'Equal')
  out.ctrlEq = await marks()
  await fresh('אבג')
  await selAll()
  await key('Control', 'Shift', 'Equal')
  out.ctrlShiftEq = await marks()
  await fresh('אבג')
  await selAll()
  await key('Control', 'BracketRight')
  out.ctrlBracket = await marks()
  // הערת שוליים / סיום
  const notes = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const o = []
      app.view.state.doc.descendants(n => {
        if (n.type.name === 'note') o.push(app.meta.systems.find(s => s.id === n.attrs.sys)?.role)
      })
      return o.join(',')
    })
  await fresh('טקסט')
  await key('Control', 'Alt', 'KeyF')
  await w(300)
  out.ctrlAltF = await notes()
  await p.keyboard.press('Escape')
  await w(200)
  await fresh('טקסט')
  await key('Control', 'Alt', 'KeyD')
  await w(300)
  out.ctrlAltD = await notes()
  await p.keyboard.press('Escape')
  await w(200)
  out.map = await p.evaluate(async () => {
    const { shortcutMap } = await import('ky/src/commands.js')
    const m = shortcutMap()
    return [
      'Mod-m',
      'Mod-Shift-m',
      'Mod-]',
      'Mod-[',
      'Mod-=',
      'Mod-+',
      'Mod-Alt-=',
      'Mod-Alt-1',
      'Mod-Shift-l',
      'F12',
      'Mod-F2',
      'Mod-Alt-f',
      'Mod-Alt-d',
      'Mod-Alt-m'
    ]
      .map(k => k + '=' + (m[k] || '-'))
      .join(' ')
  })
  const c = {
    num: out.auto_num === 'ordered_list(decimal,1):אחת',
    heb: out.auto_heb === 'ordered_list(heb,3):שלישי',
    paren: out.auto_paren === 'ordered_list(heb-paren,2):שני',
    bullet: out.auto_bullet === 'bullet_list(,):תבליט',
    word: out.auto_word === 'paragraph:על. זה',
    mid: out.auto_mid === 'paragraph:טקסט 1. ',
    undo: out.auto_undo === 'paragraph:1. ',
    off: out.auto_off === 'paragraph:1. כבוי',
    ctrlM: out.ctrlM > 0,
    ctrlShiftM: out.ctrlShiftM == null,
    ctrlAlt1: out.ctrlAlt1.type === 'heading' || out.ctrlAlt1.style === 'h1',
    ctrlShiftL: /^bullet_list/.test(out.ctrlShiftL),
    sub: /sub/.test(out.ctrlEq),
    sup: /sup/.test(out.ctrlShiftEq),
    fontGrow: /size|font/.test(out.ctrlBracket),
    foot: out.ctrlAltF === 'foot',
    end: out.ctrlAltD === 'end'
  }
  out.check = c
  out.errors = errs
  console.log(JSON.stringify(out, null, 1))
  if (Object.values(c).includes(false) || errs.length) process.exitCode = 1
  await b.close()
})().catch(e => {
  console.error(e)
  process.exit(1)
})
