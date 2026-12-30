// שפת הממשק: בעברית אין תרגום; באנגלית הממשק מתורגם מהמילון (ui/i18n/en.json), והחיבור עצמו לא.
// מעבר בזמן ריצה לאנגלית וחזרה לעברית מחזיר את הטקסטים המקוריים
const { app } = await import('ky/src/ctx.js')
const { setLanguage, translateText } = await import('ky/src/ui/i18n/translate.js')
const { runCommand } = await import('ky/src/commands.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const LRI = '\u2066'
const o = {}
const homeTab = () =>
  [...document.querySelectorAll('.ribbon-tabs button.rtab')].map(b => b.textContent.replace(/[⁦⁩]/g, '').trim())
const marked = () => document.body.innerHTML.includes(LRI)
o.defaultHe = app.prefs.uiLang === 'he' && !marked() && homeTab().includes('בית')
const doc0 = app.view.state.doc.textContent
setLanguage('en')
await w(100)
o.tabsEn = homeTab().includes('Home') && homeTab().includes('Insert')
o.statusEn = /words/.test(document.querySelector('.status').textContent)
// הקלדה בחיבור – נשארת בעברית ובלי סימני כיוון
app.view.dispatch(app.view.state.tr.insertText('ביאור ', 1))
await w(100)
o.docUntouched = app.view.state.doc.textContent === 'ביאור ' + doc0 && !app.view.dom.innerHTML.includes(LRI)
// ממשק שנבנה אחרי המעבר (חלון ההגדרות) – מתורגם כשהוא נוסף
runCommand('settings')
await w(400)
o.settingsEn = !!document.querySelector('[role="tab"]') && document.body.textContent.includes('Common settings')
;[...document.querySelectorAll('[role="tab"]')].find(t => t.textContent.includes('Toolbars and tools'))?.click()
await w(300)
o.langRow = document.body.textContent.includes('Interface language')
document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
await w(200)
// מילון ותבניות
o.dict = [translateText('שמירה'), translateText('3 עמודים'), translateText('כמה ביאורים'), translateText('Save')].map(
  x => x && x.replace(/[\u2066\u2069]/g, '')
)
o.compose = (translateText('גופן… (Ctrl+D)') || '').replace(/[\u2066\u2069]/g, '')
setLanguage('he')
await w(100)
o.backHe = homeTab().includes('בית') && !marked()
return o
