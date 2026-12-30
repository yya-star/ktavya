// סידור הטפסים (visualForms): תיבת סימון צמודה לשם שלה וכל השורה לחיצה, הגדרות לפי מקום השמירה,
// חיבור התוויות במדורים ובטבלאות, ושורות לא רלוונטיות בחלון הגופן. כיבוי המתג מחזיר את המבנה הקודם
const { app } = await import('ky/src/ctx.js')
const { runCommand } = await import('ky/src/commands.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const all = s => [...dlg().querySelectorAll(s)]
const topic = async k => {
  dlg().querySelector(`[data-topic="${k}"]`).click()
  await w(120)
}
const close = async () => {
  dlg().querySelector('.dlg-x').click()
  await w(120)
}
const gaps = () =>
  all('.chk-row')
    .filter(r => r.getClientRects().length)
    .map(
      r =>
        r.querySelector('input').getBoundingClientRect().left -
        r.querySelector('label:not(.chk-line)').getBoundingClientRect().right
    )
o.defaultOn = app.prefs.visualForms !== false && document.body.classList.contains('visual-forms')

runCommand('settings')
await w(300)
await topic('write')
const g = gaps()
o.near = g.length > 5 && g.every(x => x >= 0 && x <= 12)
// לחיצה על שם ההגדרה ועל ההסבר מחליפה את הסימון, וכל לחיצה פעם אחת בלבד
const row = () => all('.chk-row').find(r => r.textContent.includes('בדיקת שמות קדושים'))
const state = () => row().querySelector('input').checked
const was = state()
row().querySelector('label.l').click()
const once = state()
row().querySelector('.chk-line > span').click()
o.clicks = once === !was && state() === was
// כל שורה תחת הכותרת של מקום השמירה שלה
const misplaced = []
for (const k of ['common', 'write', 'ui']) {
  await topic(k)
  let kind = null
  for (const n of all('.set-topic .scope-head, .set-topic h4, .set-topic label.l')) {
    const tag = n.querySelector('.scope')
    const own = tag && (tag.classList.contains('doc') ? 'doc' : 'me')
    if (!n.matches('label.l')) kind = own || kind
    else if (own && n.classList.contains('scope-grouped') && own !== kind) misplaced.push(k + ': ' + n.textContent)
  }
}
o.misplaced = misplaced
// שורה בלי שם ממשיכה את השורה שלפניה ולא נפרדת ממנה
await topic('write')
const lead = all('label.l').find(l => l.textContent.startsWith('איפה הביאורים נפתחים'))
o.continues =
  !!lead.nextElementSibling.nextElementSibling.nextElementSibling?.textContent.includes('כל המערכות לפי הסטנדרט')
await topic('layout')
o.noNull = !/(^|\s)null(\s|$)/.test(dlg().querySelector('.set-topic').innerText)
o.sectionsLinked = all('.sec-grid input[type=checkbox]').every(i => i.labels.length === 1)
await topic('styles')
const cell = all('.para-styles td.chk-cell')[0]
const c0 = cell.firstChild.checked
cell.click()
o.cell = cell.firstChild.checked === !c0 && !!cell.firstChild.getAttribute('aria-label')
cell.click()
// חיפוש מוביל אל תיבת הסימון עצמה
const search = dlg().querySelector('.set-search')
search.value = 'בדיקת שמות קדושים'
search.dispatchEvent(new Event('input', { bubbles: true }))
await w(300)
all('.set-hit')[0].click()
await w(150)
o.searchFocus = document.activeElement.type === 'checkbox' && document.activeElement.closest('.chk-row') === row()
await close()

runCommand('font_dialog')
await w(200)
const label = t => all('label.l').find(l => l.textContent === t)
const colorHidden = !label('צבע הקו').getClientRects().length
const under = label('קו תחתון').nextElementSibling
under.value = 'single'
under.dispatchEvent(new Event('change', { bubbles: true }))
const box = dlg().querySelector('.dlg-body').getBoundingClientRect()
o.font = {
  colorHidden,
  colorShown: !!label('צבע הקו').getClientRects().length,
  inside: all('select')
    .filter(s => s.getClientRects().length)
    .every(s => s.getBoundingClientRect().left >= box.left + 8)
}
await close()

app.prefs.visualForms = false
const { services } = await import('ky/src/ctx/services.js')
services.applyTheme()
runCommand('settings')
await w(300)
await topic('write')
o.off =
  !all('.chk-row, .chk-set, .scope-head, .scope-grouped, h4 > .scope').length && all('label.l > .scope').length > 5
await close()
app.prefs.visualForms = true
services.applyTheme()
return o
