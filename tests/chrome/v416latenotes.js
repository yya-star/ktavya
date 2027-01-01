// ביאור שאין לו מקום בעמוד של הציון שלו: הודעה אחת לעמוד, ומעבר לעמוד שבו הוא מתחיל. העמודים עצמם לא משתנים
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const model = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
await Promise.all([...document.fonts].map(f => f.load().catch(() => {})))
const host = css => {
  const e = document.createElement('div')
  e.style.cssText = css
  document.body.append(e)
  return e
}
const measure = host('position:absolute;left:-30000px;top:0'),
  out = host('position:absolute;left:0;top:0;z-index:99999;background:#fff')
const VOC = 'ענף ועלה בגינה ליד שער ירוק ופרח קטן על אבן לבנה בדרך אל הנחל'.split(' ')
const words = (n, k = 0) => Array.from({ length: n }, (_, i) => VOC[(i * 7 + n + k) % VOC.length]).join(' ')
const text = (n, k) => S.text(words(n, k) + ' '),
  para = (id, ...kids) => S.nodes.paragraph.create({ id }, kids),
  note = (id, sys, ...kids) => S.nodes.note.create({ id, sys }, kids),
  docOf = (...blocks) => S.nodes.doc.create(null, blocks)
const fresh = (key = 'regular') => {
  const meta = model.newDocMeta('בדיקה')
  meta.settings.printLayout = false
  model.switchTemplate(meta, key)
  return meta
}
const lay = async (doc, meta = fresh()) => {
  const r = await layoutDocument(doc, meta, measure, out, {})
  return { r, late: r.issues.filter(i => i.kind === 'late') }
}
const said = ({ r, late }) => [r.engine, late.map(i => [i.page + 1, i.to + 1, i.msg])]
const o = {}
try {
  const LONG = 1500
  // שני ציונים צמודים, והביאור הראשון ארוך מאוד
  const two = [para('p', text(20), note('a', 's1', text(LONG)), note('b', 's1', text(8)), text(20))]
  const first = await lay(docOf(...two))
  o.two = said(first)
  // המספר שבהודעה הוא העמוד שבו הביאור מצויר, והביאור הראשון מתחיל בעמוד של הציון
  o.drawn = ['a', 'b'].map(id => first.r.pageOf(id) + 1)
  o.same = first.late.every(i => first.r.pages[i.to].textContent.includes(words(8)))
  // ביאור שהתחיל בעמודו ורק נמשך
  o.goesOn = said(await lay(docOf(para('p', text(20), note('a', 's1', text(LONG)), text(20)))))
  // כמה ביאורים באותו עמוד: הודעה אחת
  o.many = said(
    await lay(
      docOf(para('p', text(20), note('a', 's1', text(LONG)), ...[1, 2, 3].map(k => note('b' + k, 's1', text(8, k)))))
    )
  )
  o.spread = said(
    await lay(docOf(para('p', text(20), ...['a', 'b', 'c'].map((id, k) => note(id, 's1', text(LONG, k))), text(5))))
  )
  // הערה בתוך הערה, ביאור בשוליים והערת סיום
  o.inner = said(await lay(docOf(para('p', text(20), note('a', 's1', text(LONG), note('b', 's2', text(5)))))))
  for (const position of ['margin', 'end']) {
    const meta = fresh()
    for (const s of meta.layout.sections) if (s.systems.includes('s2')) s.position = position
    o.apart = meta.layout.sections.every(s => !(s.systems.includes('s1') && s.systems.includes('s2')))
    o[position] = said(
      await lay(
        docOf(para('p', text(20), note('a', 's1', text(LONG)), note('b', 's2', text(5), note('c', 's1', text(5))))),
        meta
      )
    )
  }
  // חיבור שמחולק לקטעים: המספר הוא של החיבור כולו
  const parted = await lay(
    docOf(para('q', text(900)), S.nodes.section_break.create({ id: 'sb', start: 'page', w: 200, h: 150 }), ...two)
  )
  o.parts = [...said(parted), parted.r.pageOf('b') + 1]
  // בתבניות האחרות
  o.templates = []
  for (const [key] of model.templateList()) o.templates.push([key, ...said(await lay(docOf(...two), fresh(key)))])
  // בחלונית: הסימן שבראש העמודים, ולחיצה על ההודעה עוברת לעמוד שבו הביאור מתחיל
  const wait = ms => new Promise(r => setTimeout(r, ms)),
    { state } = app.pv
  F.addTab(F.makeTab(docOf(...two), fresh()))
  app.ui.setView('split')
  for (let i = 0; i < 100 && (state.running || !state.result || state.laidDoc !== app.view.state.doc); i++)
    await wait(50)
  const sign = document.querySelector('.issues')
  o.sign = sign.textContent
  sign.click()
  await wait(50)
  const row = [...document.querySelectorAll('button, .menu-item, [role=menuitem]')].find(b =>
    b.textContent.startsWith('עמוד 2: הערה שהציון')
  )
  o.row = row?.textContent
  row?.click()
  await wait(50)
  o.flash = document.querySelector('.pages-wrap .page.flash')?.dataset.page
} finally {
  measure.remove()
  out.remove()
}
return o
