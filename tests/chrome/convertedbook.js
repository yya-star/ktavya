// חיבור שהומר ממסמך Word: אין בו סגנון "גוף", כי הסגנון הרגיל הוא זה של Word. הייצוא ל־Word, "עיצוב החיבור", יוצר התבניות
// ורשימת הסגנונות פועלים בו, ושינוי בטקסט הראשי נכתב בסגנון הרגיל שלו
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { runCommand } = await import('ky/src/commands.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx } = await import('ky/src/io/docx.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const until = async test => {
  for (let i = 0; i < 100 && !test(); i++) await wait(30)
  return !!test()
}
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
const failed = []
window.addEventListener('error', e => failed.push(String(e.message)))
window.addEventListener('unhandledrejection', e => failed.push(String(e.reason)))
const attempt = async run => {
  try {
    return await run()
  } catch (e) {
    return String(e)
  }
}
const out = {}
await F.openFile(new File([b64(window.FIXW['notes4.docx'])], 'notes4.docx'))
await wait(400)
await F.convertWord()
await wait(200)
const { styles, settings } = app.meta,
  usual = () => styles.para[settings.defaultStyle],
  text = doc => doc.textContent.replace(/\s+/g, '')
out.noBody = !styles.para.body && !!usual()
out.exported = await attempt(async () => {
  const { blob } = exportDOCX(app.view.state.doc, app.meta),
    { doc } = await readDocx(await blob.arrayBuffer())
  return text(doc) === text(app.view.state.doc)
})
const box = () => document.querySelector('.design-form-dlg'),
  closeAll = async () => {
    document.activeElement?.blur()
    for (const b of document.querySelectorAll('.dlg-x, .dlg .x')) b.click()
    await wait(200)
  }
out.design = await attempt(async () => {
  runCommand('design_form')
  await until(box)
  box().querySelector('#tab-text').click()
  await until(() => box().querySelectorAll('#fields label').length > 3)
  const size = [...box().querySelectorAll('#fields label')].find(l => l.firstChild.textContent === 'גודל').lastChild,
    was = usual().size
  size.value = String(was + 1)
  size.dispatchEvent(new Event('change', { bubbles: true }))
  await wait(100)
  const now = usual().size - was
  ;[...box().querySelectorAll('.dlg-foot button')].find(b => b.textContent === 'סגירה')?.click()
  return now
})
await closeAll()
// כל הנושאים של יוצר התבניות, בשני המצבים
out.maker = await attempt(async () => {
  app.ui.layoutMaker()
  const nav = () => [
      ...(document.querySelector('.lm-sheet')?.closest('.dlg').querySelectorAll('.set-nav [role=tab]') || [])
    ],
    seen = []
  if (!(await until(() => nav().length))) return 'לא נפתח'
  for (const mode of [...document.querySelectorAll('.lm-mode button')].map(b => b.textContent)) {
    ;[...document.querySelectorAll('.lm-mode button')].find(b => b.textContent === mode).click()
    await wait(60)
    for (const topic of nav().map(b => b.textContent)) {
      nav()
        .find(b => b.textContent === topic)
        ?.click()
      await wait(30)
    }
    seen.push(nav().length > 1)
  }
  return seen
})
out.stillNoBody = !styles.para.body
out.failed = failed
return out
