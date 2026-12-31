// כל קיצור מקלדת רשום נלחץ במקלדת אמיתית (puppeteer) בגוף החיבור, והתוצאה מושווית להפעלת אותה פקודה ישירות.
// מוצא קיצור שנתפס בידי משהו אחר (כמו Ctrl+Enter בשולחן הביאורים שהכניס מעבר עמוד עד 2.4), וקיצורים כפולים.
// usage: node keys.js <html>
const puppeteer = require('puppeteer-core')
;(async () => {
  const html = process.argv[2]
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true
  })
  const p = await b.newPage()
  await p.setViewport({ width: 1400, height: 1000 })
  const errs = []
  p.on('pageerror', e => errs.push(String(e)))
  await p.evaluateOnNewDocument(() => {
    window.print = () => {}
    window.alert = () => {}
    window.confirm = () => true
    window.prompt = () => null
    window.showOpenFilePicker = window.showSaveFilePicker = async () => {
      throw new DOMException('x', 'AbortError')
    }
    HTMLInputElement.prototype.click = function () {}
    HTMLAnchorElement.prototype.click = function () {
      window.__dl = (window.__dl || 0) + 1
    }
  })
  await p.goto('file://' + html)
  await new Promise(r => setTimeout(r, 2500))
  const w = ms => new Promise(r => setTimeout(r, ms))
  const info = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const F = await import('ky/src/io/fileops.js')
    const { example } = await import('ky/src/doc/examples.js')
    const C = await import('ky/src/commands.js')
    const e = example('writing')
    F.addTab(F.makeTab(e.doc, e.meta))
    window.__base = app.view.state.doc
    window.__C = C
    window.__app = app
    const all = {}
    for (const c of C.commands.values()) {
      const k = (app.prefs.keys || {})[c.id] ?? c.key
      if (k) (all[k] = all[k] || []).push(c.id)
    }
    const dups = Object.entries(all).filter(([k, v]) => v.length > 1)
    return { map: C.shortcutMap(), dups }
  })
  const reset = () =>
    p.evaluate(async () => {
      const app = window.__app
      const { TextSelection } = await import('prosemirror-state')
      for (const d of document.querySelectorAll('.dlg-back,.float-panel')) d.remove()
      for (const d of document.querySelectorAll('.menu')) d.remove()
      if (app.activeInner) {
        try {
          ;(await import('ky/src/editor/notes.js')).closeNote(app.activeInner)
        } catch (e) {}
      }
      const fb = document.querySelector('.findbar.open')
      if (fb) fb.classList.remove('open')
      if (app.prefs.view !== 'write') app.ui.setView('write')
      if (!app.prefs.outline) {
        app.prefs.outline = true
        app.ui.toggleOutline && app.ui.toggleOutline()
        app.ui.toggleOutline && app.ui.toggleOutline()
      }
      const v = app.view
      let tr = v.state.tr.replaceWith(0, v.state.doc.content.size, window.__base.content)
      let pos = null
      tr.doc.descendants((n, q) => {
        if (pos == null && n.type.name === 'paragraph' && n.textContent.length > 30) {
          pos = q + 6
          return false
        }
      })
      v.dispatch(tr.setSelection(TextSelection.create(tr.doc, pos, pos + 4)))
      v.focus()
    })
  const sig = () =>
    p.evaluate(() => {
      const app = window.__app
      return JSON.stringify({
        doc: app.view.state.doc.eq(window.__base)
          ? 'same'
          : app.view.state.doc.content.size - window.__base.content.size + ':' + app.view.state.doc.childCount,
        dlg: [...document.querySelectorAll('.dlg')].map(d => d.getAttribute('aria-label')).join('|'),
        view: app.prefs.view,
        inner: !!app.activeInner,
        outline: !!app.prefs.outline,
        find: !!document.querySelector('.findbar.open'),
        pal: !!document.querySelector('.palette'),
        tabs: app.tabs.length,
        dl: window.__dl || 0,
        sel: app.view.state.selection.from + '-' + app.view.state.selection.to
      })
    })
  const press = async k => {
    const parts = k.endsWith('--') ? k.slice(0, -2).split('-').concat(['-']) : k.split('-')
    let key = parts.pop()
    const mods = parts.map(m => ({ Mod: 'Control', Ctrl: 'Control', Alt: 'Alt', Shift: 'Shift', Meta: 'Meta' })[m])
    const name = { Space: 'Space', ' ': 'Space', '\\': 'Backslash' }[key] || (key.length === 1 ? key : key)
    if (mods.some(m => !m)) return 'nokey:' + k
    for (const m of mods) await p.keyboard.down(m)
    try {
      await p.keyboard.press(name)
    } catch (e) {
      for (const m of mods) await p.keyboard.up(m)
      return 'nokey:' + e.message.slice(0, 40)
    }
    for (const m of mods.reverse()) await p.keyboard.up(m)
  }
  const skip = new Set(['close_tab', 'new', 'doc_next', 'doc_prev'])
  const res = {},
    bad = []
  for (const [k, id] of Object.entries(info.map)) {
    if (skip.has(id)) {
      res[k] = id + ' skip'
      continue
    }
    await reset()
    await w(80)
    const pr = await press(k)
    await w(300)
    const a = await sig()
    await reset()
    await w(80)
    await p.evaluate(id => {
      window.__C.runCommand(id)
    }, id)
    await w(300)
    const c = await sig()
    const same = a === c
    res[k] = id + (same ? ' ok' : ' DIFF key=' + a + ' cmd=' + c) + (pr ? ' ' + pr : '')
    if (!same) bad.push(k + ' ' + id)
  }
  await reset()
  console.log(JSON.stringify({ n: Object.keys(info.map).length, dups: info.dups, bad, res }, null, 1))
  if (errs.length) console.log('ERRORS', errs.slice(0, 10))
  await b.close()
})()
