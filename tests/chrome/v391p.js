// הדפסה: חלון הדפדפן לכולם, גם למי שבחר PDF בגרסה קודמת; ומי שזה לא עובד אצלו מגיע בלחיצה לשאר הדרכים
const { app } = await import('ky/src/ctx.js')
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { runCommand, commands } = await import('ky/src/commands.js')
const { PREF_DEFAULTS, PREFS_VERSION, checkPrefs } = await import('ky/src/io/storage.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const until = async ok => {
  for (let i = 0; i < 400 && !ok(); i++) await wait(25)
  return !!ok()
}
const o = {
  usual: PREF_DEFAULTS.printVia,
  moved: ['pdf', 'browser', undefined].map(printVia => checkPrefs({ prefsVer: 8, printVia }).prefs.printVia),
  chosen: checkPrefs({ prefsVer: PREFS_VERSION, printVia: 'pdf' }).prefs.printVia
}
const was = app.prefs.printVia,
  print = window.print
addTab(makeTab(example('writing').doc, example('writing').meta))
await wait(600)
let printed = 0
window.print = () => {
  printed++
  window.dispatchEvent(new Event('afterprint'))
}
try {
  delete app.prefs.printVia
  runCommand('print')
  o.printed = await until(() => printed === 1)
  const offer = () => [...document.querySelectorAll('.toast button')].find(b => b.textContent.includes('דרכים אחרות'))
  o.offered = await until(offer)
  offer().click()
  o.ways =
    (await until(() => document.querySelector('.print-ways'))) &&
    [...document.querySelectorAll('[data-way]')].map(b => [b.dataset.way, b.disabled])
  // בחירה עם "תמיד" נשמרת
  document.querySelector('.print-ways input[type=checkbox]').click()
  app.prefs.printVia = 'pdf'
  document.querySelector('[data-way=browser]').click()
  o.again = [await until(() => printed === 2), app.prefs.printVia, !document.querySelector('.print-ways')]
  o.command = !!commands.get('print_ways')
} finally {
  window.print = print
  if (was === undefined) delete app.prefs.printVia
  else app.prefs.printVia = was
  app.savePrefs?.()
}
return o
