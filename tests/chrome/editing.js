// עריכה בסיסית: קיצורי מקלדת לעיצוב (Ctrl+B/I/U), ביטול וביצוע מחדש, טבלה (הוספה, שורה, עמודה, מיזוג, פיצול, מחיקה),
// תוכן עניינים, תווים מיוחדים (חלון ולחיצה), בדיקת איות, חלונית מבנה (לחיצה על כותרת), סגנון פסקה מחלונית הסגנונות, רשימות
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const { runCommand, handleKey } = await import('ky/src/commands.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { TextSelection } = await import('prosemirror-state')
const out = {}
const T = async (k, f) => {
  try {
    out[k] = await f()
  } catch (e) {
    out[k] = 'THROW ' + e.message
  }
}
F.addTab(F.makeTab(F.emptyDoc('עריכה'), newDocMeta()))
await w(400)
const v = app.view,
  S = v.state.schema
const set = nodes => v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, nodes))
const sel = (a, b = a) => {
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, a, b)))
  v.focus()
}
const key = (k, o) => handleKey(v, new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o }))
const marks = () => {
  const m = new Set()
  v.state.doc.descendants(n => {
    for (const x of n.marks) m.add(x.type.name)
  })
  return [...m].sort()
}
await T('keys', async () => {
  set(S.nodes.paragraph.create(null, S.text('מילה אחת שתיים')))
  sel(1, 5)
  const r = {}
  r.b = key('b', { ctrlKey: true })
  r.i = key('i', { ctrlKey: true })
  r.u = key('u', { ctrlKey: true })
  r.marks = marks()
  r.z = key('z', { ctrlKey: true })
  r.afterUndo = marks()
  r.y = key('y', { ctrlKey: true })
  r.afterRedo = marks()
  return r
})
await T('table', async () => {
  set(S.nodes.paragraph.create(null, S.text('לפני')))
  sel(3)
  runCommand('table')
  await w(200)
  const dlg = [...document.querySelectorAll('.dlg')].at(-1)
  if (dlg) {
    const b =
      [...dlg.querySelectorAll('button')].find(x => x.classList.contains('pri')) ||
      dlg.querySelector('.dlg-foot button')
    b && b.click()
    await w(200)
  }
  const grid = () => {
    let g = null
    v.state.doc.descendants(n => {
      if (n.type.name === 'table') {
        g = n.content.content.map(r => r.childCount)
        return false
      }
    })
    return g
  }
  const r = { inserted: grid() }
  let cp = null
  v.state.doc.descendants((n, p) => {
    if (cp == null && n.type.name === 'table_cell') {
      cp = p + 2
    }
  })
  sel(cp)
  runCommand('table_row')
  r.row = grid()
  runCommand('table_col')
  r.col = grid()
  runCommand('table_delrow')
  r.delrow = grid()
  runCommand('table_delcol')
  r.delcol = grid()
  runCommand('table_delete')
  r.deleted = grid()
  return r
})
await T('toc', async () => {
  set([
    S.nodes.heading.create({ level: 1 }, S.text('פרק א')),
    S.nodes.paragraph.create(null, S.text('טקסט')),
    S.nodes.heading.create({ level: 2 }, S.text('סעיף ב'))
  ])
  sel(1)
  runCommand('toc')
  await w(400)
  app.ui.setView('pages')
  await w(2500)
  const t = document.querySelector('.pages-wrap .toc, .pages-wrap [class*=toc]')
  app.ui.setView('write')
  await w(200)
  return {
    node:
      v.state.doc.firstChild.type.name === 'toc' ||
      (() => {
        let f = false
        v.state.doc.forEach(n => {
          if (n.type.name === 'toc') f = true
        })
        return f
      })(),
    text: t ? t.textContent.replace(/\s+/g, ' ').trim().slice(0, 60) : null
  }
})
await T('special', async () => {
  set(S.nodes.paragraph.create(null, S.text('אב')))
  sel(2)
  runCommand('special_chars')
  await w(200)
  const d = [...document.querySelectorAll('.dlg')].at(-1)
  const btns = d
    ? [...d.querySelectorAll('button')].filter(b => b.textContent.length <= 3 && !/✕/.test(b.textContent))
    : []
  const first = btns[0]
  first && first.click()
  await w(200)
  for (const x of document.querySelectorAll('.dlg-back')) x.remove()
  return { buttons: btns.length, inserted: v.state.doc.textContent.length > 2 }
})
await T('spell', async () => {
  app.prefs.spellcheck = true
  v.dispatch(v.state.tr)
  await w(100)
  const on = v.dom.getAttribute('spellcheck')
  app.prefs.spellcheck = false
  v.dispatch(v.state.tr)
  await w(100)
  return [on, v.dom.getAttribute('spellcheck')]
})
await T('outline', async () => {
  set([
    S.nodes.heading.create({ level: 1 }, S.text('ראשון')),
    ...Array.from({ length: 30 }, (_, i) => S.nodes.paragraph.create(null, S.text('פסקה ' + i))),
    S.nodes.heading.create({ level: 1 }, S.text('אחרון'))
  ])
  sel(1)
  if (!app.prefs.outline) runCommand('outline')
  await w(300)
  const tabb = [...document.querySelectorAll('.outline button')].find(b => b.textContent.trim() === 'מבנה')
  tabb && tabb.click()
  await w(300)
  const items = [...document.querySelectorAll('.outline .ol-item, .outline li, .outline .oi')]
  const last = items.find(x => x.textContent.includes('אחרון'))
  last && last.click()
  await w(300)
  return { items: items.length, jumped: v.state.selection.$from.parent.textContent === 'אחרון' }
})
await T('stylesPane', async () => {
  set([S.nodes.paragraph.create(null, S.text('סעיף ראשון'))])
  sel(2)
  runCommand('styles_pane')
  await w(400)
  const items = [
    ...document.querySelectorAll('.outline .sp-row, .outline .sp-item, .outline .style-item, .outline button')
  ].filter(b => /כותרת 2|כותרת ב/.test(b.textContent))
  items[0] && items[0].click()
  await w(200)
  const f = v.state.doc.firstChild
  return { items: items.length, result: f.type.name + (f.attrs.level || '') }
})
await T('lists', async () => {
  set([S.nodes.paragraph.create(null, S.text('א')), S.nodes.paragraph.create(null, S.text('ב'))])
  sel(1, v.state.doc.content.size - 1)
  const r = {}
  for (const c of ['list_num', 'list_heb', 'list_hebg', 'list_bullet']) {
    set([S.nodes.paragraph.create(null, S.text('א')), S.nodes.paragraph.create(null, S.text('ב'))])
    sel(1, v.state.doc.content.size - 1)
    runCommand(c)
    await w(50)
    const f = v.state.doc.firstChild
    r[c] = f.type.name + ':' + (f.attrs.kind || '') + ':' + f.childCount
  }
  return r
})
return out
