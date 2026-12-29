// חלון סגנון אחיד: אותם חלקים ובאותו סדר בסגנון פסקה, כותרת, גוף הביאורים, סגנון מערכת ו"הגדרות פסקה"
const { app } = await import('ky/src/ctx.js')
const { editStyleCard } = await import('ky/src/ui/styles/stylecard.js')
const { editSystemStyle } = await import('ky/src/ui/styles/notestyles.js')
const { services } = await import('ky/src/ctx/services.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const tabs = async open => {
  open()
  await w(200)
  const dlg = [...document.querySelectorAll('.dlg')].at(-1)
  const names = [...dlg.querySelectorAll('.inner-tabs .tab2, .topics-box > .frm:not([hidden]) > h4, .topic')].map(
    b => b.textContent
  )
  const preview = !!dlg.querySelector('.style-ed > .style-preview-box')
  ;[...dlg.querySelectorAll('button')].find(b => b.textContent === 'ביטול')?.click()
  await w(100)
  return { names: names.join(' · '), preview }
}
const S = app.meta.styles
return {
  para: await tabs(() => editStyleCard({ kind: 'para', id: 'body', st: S.para.body, name: 'גוף' })),
  heading: await tabs(() => editStyleCard({ kind: 'heading', id: 'h1', st: S.heading[1], name: 'כותרת 1' })),
  noteBody: await tabs(() =>
    editStyleCard({ kind: 'para', id: 'note', st: S.para.note || S.para.body, name: 'גוף הביאורים' })
  ),
  system: await tabs(() => editSystemStyle(app.meta.systems[0])),
  paraDialog: (await tabs(() => services.ui.paraDialog())).names
}
