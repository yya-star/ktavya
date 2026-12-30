// תחנות טאב ושפה בתוך סגנון: בחלון הסגנון, בעורך, בשני מנועי העימוד ובייצוא ל־Word; תחנות של פסקה קודמות לסגנון
const { app } = await import('ky/src/ctx.js')
const { newId } = await import('ky/src/util.js')
const { switchTemplate } = await import('ky/src/doc/model.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { createStyleEditor } = await import('ky/src/ui/styles/stylecard.js')
const { lookProps } = await import('ky/src/io/export/docxlook.js')
const { frameXml } = await import('ky/src/io/export/docxframe.js')
const { schema } = app
const o = {}
const P = (text, attrs = {}) => schema.nodes.paragraph.create({ id: newId(), ...attrs }, schema.text(text))
const view = app.view
view.dispatch(
  view.state.tr.replaceWith(0, view.state.doc.content.size, [
    schema.nodes.heading.create({ id: newId(), level: 3 }, schema.text('כותרת\t7')),
    P('ראשון\t12'),
    P('שני\t15', { tabs: '30:start:none' }),
    P('English text', { style: 'source' }),
    P('ארמית', { style: 'summary' })
  ])
)
const S = app.meta.styles
const wait = ms => new Promise(r => setTimeout(r, ms))
// חלון הסגנון: בוחרים בשדות ומעדכנים
const editor = createStyleEditor({ kind: 'para', id: 'body', st: S.para.body, name: 'גוף' })
document.body.append(editor.body)
;[...editor.body.querySelectorAll('button')].find(b => b.textContent.includes('טאב לסוף השורה')).click()
o.applied = editor.apply()
editor.body.remove()
o.styleTabs = S.para.body.tabs
S.heading[3].tabs = '100:end:line'
S.para.source.lang = 'en'
S.para.summary.lang = 'none'
app.metaChanged()
await wait(100)
const shown = root =>
  [...root.querySelectorAll('.blk')].map(p => [p.dataset.tabend || '', p.querySelectorAll('.tabch.last').length])
o.editor = shown(view.dom)
o.langs = [...view.dom.querySelectorAll('p.blk')].map(p => p.getAttribute('lang') || p.getAttribute('spellcheck') || '')
// הקלדה לא מאבדת את השפה ואת הטאב
view.dispatch(view.state.tr.insertText('ב', 2))
o.typed = [shown(view.dom)[1][0], view.dom.querySelectorAll('p[lang=en]').length]
const m = document.createElement('div'),
  out = document.createElement('div')
m.style.cssText = out.style.cssText = 'position:absolute;left:-30000px;top:0'
document.body.append(m, out)
const engine = app.prefs.layoutEngine
for (const e of ['lines', 'book']) {
  app.prefs.layoutEngine = e
  const meta = structuredClone(app.meta)
  meta.settings.printLayout = false
  switchTemplate(meta, 'regular')
  out.replaceChildren()
  const r = await layoutDocument(view.state.doc, meta, m, out, { reuse: {} })
  for (const p of r.pages) if (p instanceof Element && !out.contains(p)) out.append(p)
  o[e] = [...out.querySelectorAll('.blk')]
    .filter(b => /ראשון|שני|ותרת/.test(b.textContent))
    .map(b => [b.dataset.tabend || '', b.querySelectorAll('.tabch.last').length])
}
app.prefs.layoutEngine = engine
m.remove()
out.remove()
o.word = [
  frameXml({}, S.para.body).includes('w:val="end" w:leader="dot"'),
  lookProps(S.para.source, 12).lang,
  lookProps(S.para.summary, 12).noProof
]
return o
