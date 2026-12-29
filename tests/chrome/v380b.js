// כתיבה ועימוד זה לצד זה: התאמת דף הכתיבה לרוחב, מפת המדורים, שורת המיקום של ההערה, והעדפות בחלון צר
const { app } = await import('ky/src/ctx.js')
const { userPrefs, useTemporaryPref, acceptPref, persistentPrefs } = await import('ky/src/ctx/prefs.js')
const { services } = await import('ky/src/ctx/services.js')
const { newDoc } = await import('ky/src/io/fileops/open.js')
const { runCommand } = await import('ky/src/commands.js')
const { translateText, setLanguage } = await import('ky/src/ui/i18n/translate.js')
const wait = (ms = 400) => new Promise(r => setTimeout(r, ms))
const until = async (f, ms = 8000) => {
  for (const end = Date.now() + ms; Date.now() < end; await wait(100)) if (f()) return true
  return false
}
const $ = s => document.querySelector(s)
const o = {}
const view = v => services.ui.setView(v),
  zoom = d => services.ui.zoom(d)
const pane = $('.editor-pane'),
  over = () => pane.scrollWidth - pane.clientWidth > 1
document.body.style.width = '1366px'
await newDoc('mb')
services.ui.writeLayout('pages', { ask: true }) // תבנית תורנית נפתחת ברצף (v381a), וההתאמה היא של דפי הכתיבה
o.fits = await until(() => !over())

// הגדלה בכתיבה לבד לא מבטלת את ההתאמה; הגדלה בפיצול כן, ו־0 מחזיר אותה
view('write')
zoom(1)
view('split')
o.fitsAfterWriteZoom = (await until(() => !over())) && userPrefs.prefs.fitWriting
zoom(3)
o.manualKept = (await until(over)) && !userPrefs.prefs.fitWriting
zoom(0)
o.fitsAgain = await until(() => !over())

// המפה של חיבור חדש מתקפלת בכתיבה; מי שפתח אותה – נשארת גם אחרי הוספת הערה
o.mapAtStart = !!$('.page-guide')
app.view.dispatch(app.view.state.tr.insertText('טקסט לבדיקה'))
await wait()
o.mapFolded = !$('.page-guide') && !!$('.pg-folded')
$('.pg-folded').click()
runCommand('note:s1')
await until(() => app.activeInner)
o.mapStays = !!$('.page-guide')

// שורת המיקום: העמוד הראשון וההמשך, והצבע רק על הציון
const inner = app.activeInner.innerView
inner.dispatch(inner.state.tr.insertText('הערה ארוכה שנמשכת לעמוד הבא. '.repeat(260)))
const places = () => [...document.querySelectorAll('.note-location button')].map(b => b.textContent)
o.located = await until(() => places().length > 1)
o.places = places().slice(0, 2)
const colored = e => !!e && getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)'
o.markColored = colored($('.editor-pane .nref[data-nid]'))
// השורה שבעריכה בצבע הרגיל שלה, לא בצבע של הציון
const color = e => e && getComputedStyle(e).backgroundColor
o.rowAsUsual = color($('.editor-pane .pw-row.live')) !== color($('.editor-pane .nref[data-nid]'))
runCommand('back_to_anchor')
o.hidden = await until(() => $('.note-location').hidden)

// ההתאמה לרוחב לא משנה איפה נגמר כל דף
const { schema: S } = await import('ky/src/doc/schema.js')
const words = 'מילים לבדיקת דפי הכתיבה בכמה הגדלות '.repeat(14)
const many = Array.from({ length: 40 }, (_, i) => S.nodes.paragraph.create({ id: 'w' + i }, S.text(words)))
app.view.dispatch(app.view.state.tr.insert(app.view.state.doc.content.size, many))
const ends = async fit => {
  userPrefs.prefs.fitWriting = fit
  zoom(fit ? 0 : 5)
  services.ui.writeLayout('flow')
  await wait()
  services.ui.writeLayout('pages')
  await wait(1500)
  return app.pageWrite.pages.map(p => (p.brk ? p.brk.pos : 'end')).join()
}
const small = await ends(true)
o.pages = small.split(',').length > 2
o.sameEnds = small === (await ends(false))
// בטורים סופי העמודים תלויים בהגדלה – ולכן שם אין התאמה לרוחב
const setCols = async n => {
  app.meta.layout.body = { ...app.meta.layout.body, columns: n }
  app.meta.settings.printLayout = n > 1 // טורים בגוף חלים רק בפריסת הדפסה
  app.metaChanged()
  await wait()
  return Number(document.querySelector('.editor-pane .paper').style.zoom) < 1
}
userPrefs.prefs.fitWriting = true
o.fitted = [await setCols(1), await setCols(2), await setCols(1)]

// ערך זמני בחלון צר לא נשמר; בחירה של המשתמש כן
const p = { view: 'split', zoom: 1 }
useTemporaryPref(p, 'view', 'write')
o.temporary = [p.view, persistentPrefs(p).view]
acceptPref(p, 'view')
o.accepted = persistentPrefs(p).view

await setLanguage?.('en')
o.english = ['מפת המדורים · משנה ברורה ▾', 'המשך בעמוד 2', 'שחזור המצב בפתיחה'].map(t => !!translateText(t))
return o
