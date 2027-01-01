// הפס "מצב ניסיוני" מעל עלון: בעלון חדש ובעלון שנפתח מקובץ, הסרה מהעלון הזה, "אל תציג שוב", והחזרה מההגדרות
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const { openLeaflet } = await import('ky/src/ui/leaflet/newdoc.js')
const { newLeaflet } = await import('ky/src/leaflet/model.js')
const { openFile } = await import('ky/src/io/fileops/open.js')
const { serializeTab } = await import('ky/src/io/storage.js')
const { formatBars } = await import('ky/src/ui/dialogs/settings/formatbars.js')
const F = app.file
const o = {}
const bar = () => {
  const e = document.querySelector('.word-bar')
  return e.offsetHeight
    ? [
        e.querySelector('.wb-msg').textContent.split(':')[0],
        ...[...e.querySelectorAll('button')].filter(b => b.offsetWidth).map(b => b.textContent || b.title)
      ]
    : null
}
const press = c => document.querySelector('.word-bar ' + c).click()
const file = name => {
  const { doc, meta } = newLeaflet('blank', name)
  return new File([JSON.stringify(serializeTab(F.makeTab(doc, meta)))], name)
}
try {
  o.book = bar()
  const book = app.tab
  openLeaflet('blank')
  await w(400)
  o.created = bar()
  const first = app.tab
  press('.wb-close')
  o.closed = bar()
  F.switchTab(book)
  await w(200)
  o.bookAgain = bar()
  F.switchTab(first)
  await w(200)
  o.stillClosed = bar()
  await openFile(file('א.alon'))
  await w(400)
  o.opened = !!bar()
  // עלון ישן ב־‎.ktav: הפס של העלון, ולא זה של החיבור
  await openFile(file('ב.ktav'))
  await w(400)
  o.old = bar()?.[0]
  press('.wb-never')
  o.never = [bar(), app.prefs.leafletBar, app.prefs.ktavBar]
  openLeaflet('blank')
  await w(400)
  o.nextNew = bar()
  const set = formatBars()
  document.body.append(set)
  const box = [...set.querySelectorAll('label')].find(l => l.textContent.includes('בעלון'))
  box.querySelector('input').click()
  set.remove()
  o.back = [!!bar(), app.prefs.leafletBar]
} finally {
  app.prefs.leafletBar = true
}
o.errors = app.errors.length
return o
