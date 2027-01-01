// תבניות דפי השער: כל תבנית תקינה ונכנסת בעמוד, השנה מחושבת, מסגרת חדשה בספרייה מקבלת תבנית, והגלריה מוסיפה דף
// או מחליפה עיצוב בלי לגעת בטקסט, בצעד ביטול אחד. בסוף – מעבר דרך Word ו־HTML
const { docState } = await import('ky/src/ctx/doc.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const { runCommand, commands } = await import('ky/src/commands.js')
const C = await import('ky/src/commands/titlepage.js')
const T = await import('ky/src/doc/titletemplates.js')
const { titleText } = await import('ky/src/doc/titletext.js')
const { hebrewYear } = await import('ky/src/doc/hebrewdate.js')
const { propsOf, setProps } = await import('ky/src/doc/docprops.js')
const { normalStyle } = await import('ky/src/doc/bodylook.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { ornament, ornamentsOf } = await import('ky/src/shared/ornaments/registry.js')
const { FRAME_KINDS, cleanArt } = await import('ky/src/shared/ornaments/titleart.js')
const { titleRoom } = await import('ky/src/layout/decor/title.js')
const { miniature, miniatureStyle } = await import('ky/src/ui/titles/miniature.js')
const { exportDOCX } = await import('ky/src/io/export/docx.js')
const { readDocx } = await import('ky/src/io/docx/read.js')
const { effectiveTabs } = await import('ky/src/ui/shell/ribbon/custom.js')
const { MM, newId } = await import('ky/src/util.js')
const { DOMParser: PMParser, DOMSerializer } = await import('prosemirror-model')
const { TextSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const v = docState.view
const P = n => S.nodes.paragraph.create({ id: newId() }, S.text('טקסט הגוף של החיבור. '.repeat(n)))
const at = pos => v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pos)))
const titles = () => v.state.doc.children.filter(n => n.type.name === 'title_page')
const reset = () => v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, [P(40), P(40)]))
const $ = q => document.querySelector(q)
docState.meta.title = 'אורחות המשפט'
setProps(docState.meta, { ...propsOf(docState.meta), author: 'ישראל כהן' })
reset()

// ---------- הנתונים ----------
const all = T.allTemplates()
o.enough = T.TEMPLATES.length >= 18
o.groups = T.TEMPLATE_GROUPS.map(([g]) => [g, T.TEMPLATES.some(t => t.group === g)].join())
o.unique = new Set(all.map(t => t.id)).size === all.length
// שמות העיטורים קיימים, והעיטור עובר ניקוי בלי שינוי
o.bad = T.TEMPLATES.filter(
  t =>
    !T.TEXTS[t.text] ||
    ['frame', 'head', 'tail'].some(k => t.art?.[k] && !ornament(t.art[k])) ||
    Object.keys(t.art || {}).length !== Object.keys(cleanArt(t.art) || {}).length
).map(t => t.id)
o.everyFrame = ornamentsOf(...FRAME_KINDS).every(rec => all.some(t => t.art?.frame === rec.id))
o.years = [new Date(2026, 11, 30), new Date(2027, 9, 10), new Date(2039, 10, 1)].map(hebrewYear)

// ---------- הטקסט נכנס בעמוד, גם בדף קטן ובשם ארוך ----------
{
  const box = document.body.appendChild(document.createElement('div'))
  box.append(miniatureStyle())
  const page = docState.meta.layout.page,
    kept = { ...page },
    over = () => {
      const r = titleRoom(docState.meta.layout.page),
        room = { w: r.w / MM, h: r.h / MM }
      return ['אורחות המשפט', 'שם ארוך מאוד של ספר שיש בו מילים רבות'].map(title =>
        all
          .filter(t => {
            const m = miniature(
              { ...t, lines: titleText(t, { ...C.bookNames(), title }, room).lines },
              200,
              docState.meta.layout.page
            )
            box.append(m.el)
            return !m.fits()
          })
          .map(t => t.id)
      )
    }
  o.over = over()
  Object.assign(page, { w: 120, h: 170, top: 14, bottom: 14, inner: 15, outer: 12 })
  o.overSmall = over()
  Object.assign(page, kept)
  box.remove()
}

// ---------- הגלריה: דף חדש ----------
o.command = !!commands.get('title_gallery')
at(v.state.doc.content.size - 3)
const before = JSON.stringify(v.state.doc)
runCommand('title_gallery')
await w(500)
o.open = {
  cards: document.querySelectorAll('.tg-dlg .gal-titles .gal-card').length === all.length,
  // תמונות אמיתיות, עם שם הספר והמחבר
  names: ['אורחות המשפט', 'ישראל כהן'].every(t => $('.tg-dlg .gal-titles .gal-card .tg-page').textContent.includes(t)),
  modes: document.querySelectorAll('.tg-mode').length,
  tiles: document.querySelectorAll('.gal-tiles .gal-card').length === ornamentsOf(...FRAME_KINDS).length + 1,
  ids: document.querySelectorAll('.tg-dlg [data-bid]').length
}
$('.gal-titles [data-id="ornate-crown"]').click()
$('.tg-colors [title="כחול"]').click()
$('.gal-tiles [data-id="laurel"]').click()
$('.dlg-foot .pri').click()
await w(200)
o.added = {
  first: v.state.doc.firstChild.attrs.look + ' ' + JSON.stringify(v.state.doc.firstChild.attrs.art),
  closed: !$('.tg-dlg'),
  // המקום הראשון להשלמה מסומן
  selected: v.state.doc.textBetween(v.state.selection.from, v.state.selection.to),
  year: v.state.doc.firstChild.textContent.includes(hebrewYear())
}
undo(v.state, v.dispatch)
o.undoAdd = JSON.stringify(v.state.doc) === before

// ---------- הגלריה: החלפת עיצוב, מלחיצה כפולה מחוץ לטקסט ----------
C.insertTitle({ look: 'frame', at: 0 }) // שער ותיק
const lines = () => JSON.stringify(titles()[0].content)
const text = lines()
await w(500)
{
  const p = $('.ProseMirror section.titlepage p'),
    r = p.getBoundingClientRect(),
    dbl = (el, clientX, clientY) => el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, clientX, clientY }))
  dbl(p, r.left + r.width / 2, r.top + r.height / 2)
  await w(200)
  o.onText = !!$('.tg-dlg')
  dbl(p, r.left + 3, r.top + r.height / 2)
  await w(500)
}
o.change = {
  mode: $('.tg-mode[aria-pressed=true]')?.dataset.mode,
  own: $('.tg-preview').textContent === titles()[0].textContent,
  same: [...document.querySelectorAll('.tg-dlg .gal-titles .gal-card .tg-page')].every(
    c => c.textContent === titles()[0].textContent
  ),
  blank: !!$('.gal-titles [data-id="blank"]')
}
$('.gal-titles [data-id="gate-arch"]').click()
$('.dlg-foot .pri').click()
await w(200)
o.changed = [JSON.stringify(titles()[0].attrs.art), titles().length, lines() === text]
undo(v.state, v.dispatch)
o.undoChange = [titles()[0].attrs.look, titles()[0].attrs.art, lines() === text]

// ---------- לחיבור שער אחד: דף נוסף הוא רק מסוג אחר, והקדשה שמקבלת עיצוב של שער נשארת הקדשה ----------
at(v.state.doc.content.size - 3)
runCommand('title_gallery')
await w(400)
{
  const covers = () => ['classic', 'gate-arch', 'modern-side'].filter(id => $(`.gal-titles [data-id="${id}"]`)).length
  o.second = { mode: $('.tg-mode[aria-pressed=true]').dataset.mode, covers: covers() }
  $('.tg-mode[data-mode="change"]').click()
  o.second.change = covers()
  $('.tg-mode[data-mode="new"]').click()
  $('.gal-titles [data-id="dedication"]').click()
  $('.dlg-foot .pri').click()
  await w(200)
  C.changeTitle({ look: 'dedication', art: null })
  runCommand('title_gallery')
  await w(400)
  $('.gal-titles [data-id="gate-arch"]').click()
  $('.dlg-foot .pri').click()
  await w(200)
  o.second.kinds = v.state.doc.children.map(n => n.attrs.look && [n.attrs.look, n.attrs.art?.frame].join())
}

// ---------- פרישה לגובה: רק בין הקבוצות ----------
reset()
{
  const r = titleRoom(docState.meta.layout.page),
    tpl = T.TEMPLATES.find(t => t.id === 'classic')
  C.insertTitle({ ...tpl, at: 0, lines: titleText(tpl, C.bookNames(), { w: r.w / MM, h: r.h / MM }).lines })
  await w(1000)
  const ps = [...document.querySelectorAll('.ProseMirror section.titlepage > p')].map(p => p.getBoundingClientRect())
  o.gaps = ps.slice(1).map((b, i) => b.top - ps[i].bottom > 60)
  const node = titles()[0],
    html = DOMSerializer.fromSchema(S).serializeNode(node).outerHTML,
    back = PMParser.fromSchema(S).parse(Object.assign(document.createElement('div'), { innerHTML: html })).firstChild
  o.html = back.children.map(p => !!p.attrs.keepNext).join() === node.children.map(p => !!p.attrs.keepNext).join()
}

// ---------- Word: כל התבניות יוצאות וחוזרות ----------
{
  const r = titleRoom(docState.meta.layout.page),
    room = { w: r.w / MM, h: r.h / MM },
    nodes = T.TEMPLATES.map(t =>
      S.nodes.title_page.create(
        { id: newId(), look: t.look, art: t.art || null },
        titleText(t, C.bookNames(), room).lines
      )
    ),
    doc = S.nodes.doc.create(null, [...nodes, P(3)]),
    { blob } = exportDOCX(doc, docState.meta),
    back = await readDocx(await blob.arrayBuffer()),
    // גודל כמו של הסגנון חוזר ריק, והמראה זהה
    body = normalStyle(docState.meta).size,
    shape = n => [
      n.attrs.look,
      Object.entries(n.attrs.art || {})
        .sort()
        .join(),
      n.children.map(p =>
        [p.textContent, p.textContent && (p.attrs.size || body), p.attrs.spaceBefore || 0, !!p.attrs.keepNext].join()
      )
    ]
  o.word = {
    count: back.doc.childCount === doc.childCount,
    differ: nodes.flatMap((n, i) =>
      JSON.stringify(shape(n)) === JSON.stringify(shape(back.doc.child(i)))
        ? []
        : [[shape(n), shape(back.doc.child(i))]]
    )
  }
}

// ---------- סרגל שהותאם בגרסה קודמת, עם התפריט שהוחלף ----------
{
  const { ribbon } = userPrefs.prefs,
    kept = ribbon.custom
  const items = ['m:i_obj/דף שער', 'title_page_blank:lbl']
  ribbon.custom = { groups: { i_pages: { items, base: items } } }
  const group = effectiveTabs()
    .flatMap(t => t.groups)
    .find(g => g.id === 'i_pages')
  o.oldRibbon = group.items.map(i => (typeof i === 'string' ? i : 'menu ' + i.items.length))
  ribbon.custom = kept
}
return o
