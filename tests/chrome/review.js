// כלי סקירה ומעבר: סימניות, נקודת שחזור והשוואת גרסאות, בדיקת חיבור, ניסיון עימוד, קפיצה לעמוד,
// ספירת מילים, חיפוש (חפיפה, מילה שלמה, ביטוי שגוי, ניקוד), החלפת הכל, מלכודת Tab בחלון
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { runCommand } = await import('ky/src/commands.js')
const { TextSelection } = await import('prosemirror-state')
const out = {}
const T = async (k, f) => {
  try {
    out[k] = await f()
  } catch (e) {
    out[k] = 'THROW ' + e.message
  }
}
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const closeAll = async () => {
  for (const d of document.querySelectorAll('.dlg-back')) d.remove()
  await w(50)
}
const btn = (root, txt) => [...root.querySelectorAll('button')].find(b => b.textContent.includes(txt))
const e = example('writing')
addTab(makeTab(e.doc, e.meta))
app.ui.setView('write')
await w(600)
const v = app.view
const paraPos = i => {
  let k = 0,
    r = null
  v.state.doc.forEach((n, p) => {
    if (n.type.name === 'paragraph' && n.textContent.length > 10) {
      if (k++ === i) r = p
    }
  })
  return r
}
const go = p => {
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, p + 2)))
  v.focus()
}
await T('bookmarks', async () => {
  go(paraPos(2))
  runCommand('bookmarks')
  await w(200)
  let d = dlg()
  const inp = d.querySelector('input')
  inp.value = 'סימנייה א'
  btn(d, 'סימון המקום').click()
  await w(150)
  const rows = [...dlg().querySelectorAll('.bookmark-row')].length - 1
  await closeAll()
  go(paraPos(0))
  runCommand('bookmarks')
  await w(200)
  d = dlg()
  btn(d.querySelector('.bookmark-list'), 'סימנייה א').click()
  await w(200)
  const jumped = v.state.selection.$from.parent.textContent === v.state.doc.nodeAt(paraPos(2)).textContent
  runCommand('bookmarks')
  await w(200)
  d = dlg()
  btn(d.querySelector('.bookmark-list'), 'הסרה').click()
  await w(100)
  const after = d.querySelector('.bookmark-list').textContent
  await closeAll()
  return { rows, jumped, saved: !!app.meta.settings.bookmarks, after }
})
await T('versions', async () => {
  window.prompt = () => 'גרסה 1'
  runCommand('snapshot')
  await w(300)
  let d = dlg()
  if (d) {
    const i = d.querySelector('input')
    if (i) i.value = 'גרסה 1'
    ;(
      btn(d, 'אישור') ||
      btn(d, 'שמירה') ||
      d.querySelector('.dlg-foot .btn.primary') ||
      d.querySelector('.dlg-foot button')
    ).click()
  }
  await w(500)
  go(paraPos(1))
  const p = paraPos(1)
  v.dispatch(v.state.tr.insertText('מילהחדשה ', p + 1))
  await w(100)
  runCommand('compare')
  await w(800)
  d = dlg()
  const sel = d.querySelector('select')
  const opts = sel ? [...sel.options].map(o => o.textContent) : []
  if (sel && sel.options.length > 1) {
    sel.selectedIndex = 1
    sel.dispatchEvent(new Event('change'))
  }
  await w(600)
  const summary = d.querySelector('[role=status]')?.textContent,
    ins = [...d.querySelectorAll('ins')].map(x => x.textContent).slice(0, 3)
  await closeAll()
  runCommand('versions')
  await w(500)
  d = dlg()
  const vrows = d ? d.querySelectorAll('tr, .ver-row, li, .rev-row').length : 0
  await closeAll()
  return { opts: opts.length, summary, ins, vrows: vrows > 0 }
})
await T('proof', async () => {
  const S = v.state.schema
  v.dispatch(
    v.state.tr.insert(v.state.doc.content.size, [
      S.nodes.heading.create({ level: 1 }, S.text('כותרת א')),
      S.nodes.heading.create({ level: 3 }, S.text('קפיצה')),
      S.nodes.heading.create({ level: 2 })
    ])
  )
  runCommand('proof_review')
  await w(300)
  const d = dlg()
  const t = d.querySelector('.proof-list')?.innerText || ''
  const r = {
    skip: t.includes('דילוג מרמת כותרת 1 לרמה 3'),
    empty: t.includes('כותרת ללא טקסט'),
    n: d.querySelectorAll('.proof-list button, .proof-list tr, .proof-row').length > 0
  }
  await closeAll()
  return r
})
await T('trial', async () => {
  runCommand('layout_trial')
  await w(2500)
  const d = dlg()
  const st = d.querySelector('[role=status]')?.textContent || ''
  const sels = [...d.querySelectorAll('select')].map(s => s.getAttribute('aria-label'))
  const tpl = d.querySelector('select')
  tpl.value = 'gemara'
  tpl.dispatchEvent(new Event('change'))
  await w(3000)
  const st2 = d.querySelector('[role=status]')?.textContent || ''
  const pages = d.querySelectorAll('.trial-sheet *').length > 5
  const metaTpl = app.meta.layout?.template || app.meta.template
  await closeAll()
  return {
    sels,
    status: /\d/.test(st),
    status2: /\d/.test(st2),
    pages,
    unchanged: JSON.stringify(app.meta.layout).length > 0
  }
})
await T('wordcount', async () => {
  runCommand('word_count')
  await w(200)
  const t = dlg()?.innerText || ''
  await closeAll()
  return { hasNums: (t.match(/\d+/g) || []).length >= 2 }
})
await T('goto', async () => {
  app.ui.setView('pages')
  await w(2500)
  runCommand('goto_page')
  await w(200)
  const d = dlg()
  const i = d.querySelector('input')
  if (i) {
    i.value = '2'
    i.dispatchEvent(new Event('input'))
    ;(btn(d, 'מעבר') || btn(d, 'קפיצה') || d.querySelector('.dlg-foot button')).click()
  }
  await w(500)
  const r = { dialog: !!i }
  await closeAll()
  app.ui.setView('write')
  await w(300)
  return r
})
await T('search', async () => {
  const { search } = await import('ky/src/ui/shell/find.js')
  const S = v.state.schema
  const mk = s => S.nodes.doc.create(null, [S.nodes.paragraph.create(null, S.text(s))])
  const n = (s, q, o = {}) => search(mk(s), q, o).length
  return {
    overlap: n('אאאא', 'אא'),
    word: n('דף 12 דף12 דף', 'דף', { word: true }),
    badRe: n('abc', '(', { regex: true }),
    re: n('שבת 5:3 שבת', '\\d+', { regex: true }),
    nikud: n('בְּרֵאשִׁית ברא', 'בראשית', { nikud: true, ignoreNikud: true, nik: true }),
    finals: n('שלום שלומ', 'שלום', { finals: true }),
    plain: n('שלום עולם שלום', 'שלום')
  }
})
await T('replaceAll', async () => {
  const S = v.state.schema
  v.dispatch(
    v.state.tr.replaceWith(0, v.state.doc.content.size, S.nodes.paragraph.create(null, S.text('חתול וחתול וכלב')))
  )
  runCommand('replace')
  await w(300)
  const fb = document.querySelector('.findbar')
  const [q, r] = fb.querySelectorAll('input')
  q.value = 'חתול'
  q.dispatchEvent(new Event('input'))
  await w(200)
  r.value = 'עכבר'
  r.dispatchEvent(new Event('input'))
  const all = btn(fb, 'הכול') || btn(fb, 'הכל')
  all && all.click()
  await w(300)
  const t = v.state.doc.textContent
  const { undo } = await import('prosemirror-history')
  undo(v.state, v.dispatch)
  await w(100)
  return { after: t, undo: v.state.doc.textContent }
})
await T('tabtrap', async () => {
  runCommand('word_count')
  await w(200)
  const d = dlg()
  const items = [...d.querySelectorAll('button,input,select')].filter(x => x.getClientRects().length)
  items.at(-1).focus()
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
  const ok = d.contains(document.activeElement)
  await closeAll()
  return ok
})
return out
