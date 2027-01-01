// כותרות הצד משתנות מכותרת הצד עצמה: לחיצה ימנית עליה, לחיצה ימנית בתוכה, והכפתור שבסרגל ההערות בזמן שהיא פתוחה
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const M = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { isSideHead, sideConf } = await import('ky/src/doc/notelook.js')
const { openNoteById } = await import('ky/src/editor/notes.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const N = S.nodes,
  out = {}
const meta = M.newDocMeta('כותרות צד'),
  head = meta.systems.find(isSideHead).id,
  foot = meta.systems.find(s => s.role !== 'side' && !s.spare).id
const note = (id, sys) => N.note.create({ id, sys }, S.text('גשר ועץ ' + id))
F.addTab(
  F.makeTab(
    N.doc.create(
      null,
      ['a', 'b'].map(id =>
        N.paragraph.create({ id: 'p' + id }, [
          note('h' + id, head),
          S.text('ענן קשת נחל ירח '.repeat(30)),
          note('f' + id, foot)
        ])
      )
    ),
    meta
  )
)
await wait(900)
const rows = m => [...(m?.querySelectorAll('.mi') || [])].map(x => x.textContent.trim()),
  menus = () => [...document.querySelectorAll('.menu')],
  press = (m, label) => [...m.querySelectorAll('.mi')].find(x => x.textContent.includes(label)).click(),
  close = async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    await wait(60)
  },
  rightClick = async el => {
    const r = el.getBoundingClientRect()
    const at = { clientX: r.left + r.width / 2, clientY: r.top + 6 }
    el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, ...at }))
    await wait(100)
    return menus()[0]
  },
  row = id => document.querySelector(`.pw-row[data-nid="${id}"]`),
  dlg = () => [...document.querySelectorAll('.dlg')].at(-1),
  end = async label => {
    ;[...dlg().querySelectorAll('.dlg-foot .btn')].find(b => b.textContent === label).click()
    await wait(80)
  },
  lookOf = id => {
    let look
    app.view.state.doc.descendants(n => {
      if (n.attrs.id === id) look = n.attrs.look
    })
    return look ?? null
  }

// על כותרת הצד בשוליים, ועל הערה רגילה – בלי השורות שלה
let m = await rightClick(row('hb'))
out.onHead = rows(m)
press(m, 'מקום בעמוד')
await wait(60)
out.places = [...menus()[1].querySelectorAll('.mi')].map(x => [x.textContent.trim(), x.getAttribute('aria-checked')])
press(menus()[1], 'בשמאל')
await wait(150)
out.moved = [sideConf(app.meta).side, row('hb').dataset.side]
await close()
m = await rightClick(row('fb'))
out.onNote = rows(m).filter(x => /צד/.test(x))
await close()

// רוחב: השדה כבר מסומן, התצוגה המקדימה משתנה איתו, וביטול מחזיר
m = await rightClick(row('hb'))
press(m, 'הרחבת המקום')
await wait(100)
const field = document.activeElement,
  preview = () => Math.round(dlg().querySelector('.shp-margin').getBoundingClientRect().width),
  page = { ...app.meta.layout.page },
  narrow = preview()
out.widthField = field.getAttribute('aria-label')
field.value = '40'
field.dispatchEvent(new Event('change'))
await wait(150)
out.widened = [app.meta.layout.page.outer, app.meta.layout.page.inner, preview() > narrow]
await end('ביטול')
out.restored = JSON.stringify(app.meta.layout.page) === JSON.stringify(page)

// בזמן עריכה: הכפתור שבסרגל, ולחיצה ימנית בתוך הכותרת
const button = [...document.querySelectorAll('.note-strip button')].find(b => b.textContent.includes('עיצוב כותרות צד'))
out.buttonHidden = [button.hidden]
openNoteById('fb')
await wait(150)
out.buttonHidden.push(button.hidden)
openNoteById('hb')
await wait(150)
out.buttonHidden.push(button.hidden)
button.click()
await wait(60)
out.fromButton = rows(menus()[0])
press(menus()[0], 'עיצוב הכותרת הזו')
await wait(100)
const shape = dlg().querySelector('select[aria-label="צורת כותרות הצד"]')
out.widthInOne = !!dlg().querySelector('input[aria-label="רוחב השוליים של כותרות הצד"]')
shape.value = 'box'
shape.dispatchEvent(new Event('change'))
await end('אישור')
out.looks = [lookOf('ha'), lookOf('hb'), sideConf(app.meta).look]
openNoteById('hb')
await wait(150)
m = await rightClick(row('hb').querySelector('.ProseMirror p') || row('hb').querySelector('.ProseMirror'))
out.inside = rows(m).filter(x => /צד/.test(x))
await close()
return out
