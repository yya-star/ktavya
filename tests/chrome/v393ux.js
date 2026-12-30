// ממשק: "ביטול" על כפתור הוא Cancel והפקודה Undo, תרגום של כפתורי תפריט ושל טקסט ארוך בלי עצירה, Enter ו־Esc,
// המיקוד בשדה שרואים, וקריאות בערכה הכהה
const { app } = await import('ky/src/ctx.js')
const { docState } = await import('ky/src/ctx/doc.js')
const { events } = await import('ky/src/ctx/events.js')
const { runCommand } = await import('ky/src/commands.js')
const { setLanguage, translateText, shownText } = await import('ky/src/ui/i18n/translate.js')
const { keyName } = await import('ky/src/editor/notes/view.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const $ = (s, root = document) => root.querySelector(s)
const plain = s => (s || '').replace(/[\u2066\u2069]/g, '').trim()
const press = (el, key) => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
const o = {}
await app.file.newDoc('plain')
await w(500)
const dlg = async id => {
  runCommand(id)
  for (let i = 0; i < 40 && !$('.dlg'); i++) await w(50)
  await w(80)
  return $('.dlg')
}
const close = async () => {
  for (const b of document.querySelectorAll('.dlg-x')) b.click()
  await w(60)
}
const tab = async id => {
  app.prefs.ribbonTab = id
  events.emit('ribbon')
  await w(250)
}

// ---------- אנגלית ----------
setLanguage('en')
await w(100)
let d = await dlg('watermark_custom')
o.buttons = [...d.querySelectorAll('.dlg-foot .btn')].map(b => plain(b.textContent))
await close()
await tab('design')
o.undoTitle = plain($('[data-cmd=undo], .titlebar [title*=Undo], [title*=Undo]')?.title)
o.menuNames = [...document.querySelectorAll('.ribbon .lbl')]
  .map(e => plain(e.textContent))
  .filter(t => / – |[א-ת]/.test(t))
o.pairs = ['ביטול', 'רקע העמוד ▾', 'צבע טקסט: אדום כהה', 'é עם גרש', '\u2066210×297\u2069 מ״מ'].map(t =>
  plain(translateText(t))
)
o.onButton = plain(translateText('ביטול', true))
runCommand('styles_pane')
await w(300)
o.pane = plain($('.sp-list .sp-name')?.textContent)
const long = 'משפט ארוך שאין לו תרגום '.repeat(9)
const t0 = performance.now()
o.untranslated = translateText(long)
o.noFreeze = performance.now() - t0 < 1000
setLanguage('he')
await w(100)
d = await dlg('watermark_custom')
o.hebrewAgain = [...d.querySelectorAll('.dlg-foot .btn')].map(b => shownText(b.textContent))

// ---------- Enter מאשר, ו־Esc סוגר מה שנפתח אחרון ----------
;[...d.querySelectorAll('label')].find(l => l.textContent.trim() === 'טקסט').click()
await w(50)
const field = [...d.querySelectorAll('input[type=text]')].find(i => i.getClientRects().length)
field.focus()
field.select()
document.execCommand('insertText', false, 'לדוגמה')
press(field, 'Enter')
await w(150)
o.enter = [!$('.dlg'), docState.meta.settings.decor?.mark.text]
await close()
d = await dlg('link')
const search = $('input[type=search]', d)
search.focus()
press(search, 'Enter')
await w(60)
o.enterInSearch = !!$('.dlg')
await close()
const fold = [...document.querySelectorAll('.ribbon-fold')].find(
  b => b.getClientRects().length && $('.has-menu:not(.ribbon-fold)', b.parentElement)
)
fold.click()
await w(80)
$('.has-menu:not(.ribbon-fold)', fold.parentElement).click()
await w(80)
const state = () => [!!$('.menu'), !!$('.ribbon-pop')]
o.esc = [state()]
press($('.menu .mi:not([aria-disabled])'), 'Escape')
await w(60)
o.esc.push(state())
press(document.activeElement, 'Escape')
await w(60)
o.esc.push(state())

// ---------- המיקוד בשדה שרואים, ושמות לשדות ----------
o.focus = {}
for (const id of ['page_setup', 'save_type', 'shape_insert', 'list_bullet_new']) {
  d = await dlg(id)
  const at = document.activeElement
  o.focus[id] = [d.contains(at) && at.getClientRects().length > 0, !at.matches('.dlg-x')]
  o.focus[id].push(
    [...d.querySelectorAll('input, select')].filter(
      e =>
        e.getClientRects().length && !e.labels?.length && !e.ariaLabel && !e.hasAttribute('aria-labelledby') && !e.title
    ).length
  )
  if (id === 'list_bullet_new')
    o.bullets = [...d.querySelectorAll('.list-symbols button')].slice(0, 3).map(b => b.title)
  await close()
}
o.keys = ['Alt-ArrowUp', 'Mod-Shift-ArrowLeft', 'Mod-b'].map(keyName)

// ---------- הערכה הכהה ----------
app.prefs.theme = 'dark'
app.applyTheme()
await tab('page')
const lum = c =>
  c
    .match(/[\d.]+/g)
    .slice(0, 3)
    .reduce((a, v) => a + (c.startsWith('color') ? +v * 255 : +v), 0)
const unit = $('.ribbon .om-field')
o.measures = Math.abs(lum(getComputedStyle(unit).color) - lum(getComputedStyle(unit).backgroundColor)) > 300
await tab('design')
o.setCard = getComputedStyle($('.dset-card[aria-pressed=true] .dset-thumb')).backgroundColor
await tab('view')
o.density = !/Libre/.test(getComputedStyle($('[data-density] .lbl')).fontFamily)
return o
