// דיבור המתחיל בסגנון פסקה: בחלון עריכת הסגנון – מספר מילים או עד נקודה; חל על כל הפסקאות בסגנון,
// פסקה שקבעה מספר מילים גוברת, וכך גם בעימוד הספר ובשמירה ל־Word
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema } = await import('ky/src/doc/schema.js')
const { editStyleCard } = await import('ky/src/ui/styles/stylecard.js')
const { exportDOCX } = await import('ky/src/io/export/docx.js')
const N = schema.nodes
const P = (t, a = {}) => N.paragraph.create({ id: 'p' + Math.random(), ...a }, schema.text(t))
const meta = newDocMeta('דיבור')
addTab(
  makeTab(
    N.doc.create(null, [
      P('אמר רבי יוחנן. כך הוא הדין בכל מקום'),
      P('ועוד שם כתוב: כך וכך'),
      P('פסקה שקבעה בעצמה מילה אחת', { lead: 1 })
    ]),
    meta
  )
)
await w(300)
const st = meta.styles.para[meta.settings.defaultStyle || 'body'] || meta.styles.para.body
const o = {}
const card = async value => {
  editStyleCard({ kind: 'para', id: meta.settings.defaultStyle || 'body', st, name: st.name })
  await w(200)
  const dlg = [...document.querySelectorAll('.dlg')].at(-1)
  const sel = dlg.querySelector('select[aria-label="דיבור המתחיל"]')
  o.options ??= sel ? [...sel.options].map(x => x.value).join(',') : null
  sel.value = value
  sel.dispatchEvent(new Event('change', { bubbles: true }))
  ;[...dlg.querySelectorAll('button')].find(b => b.textContent.includes('עדכון הסגנון')).click()
  await w(300)
}
const leads = () =>
  [...app.view.dom.querySelectorAll('p')].map(p => [...p.querySelectorAll('.lead')].map(x => x.textContent).join(''))
await card('until')
o.untilStyle = { lead: st.lead, leadEnd: st.leadEnd }
o.untilEditor = leads()
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { blob } = exportDOCX(app.view.state.doc, meta, {})
const xml = new XMLSerializer().serializeToString(await zipParts(await blob.arrayBuffer())('word/document.xml'))
// הריצה המודגשת בשמירה ל־Word – בדיוק עד הנקודה
o.wordLeadRun = [...xml.matchAll(/<w:r>(?:(?!<\/w:r>).)*?<w:t[^>]*>([^<]*)<\/w:t><\/w:r>/gs)]
  .filter(m => /<w:b\/>|<w:b /.test(m[0]))
  .map(m => m[1])
  .slice(0, 2)
await card('2')
o.twoStyle = { lead: st.lead, leadEnd: st.leadEnd ?? null }
o.twoEditor = leads()
await card('')
o.noneEditor = leads()
return o
