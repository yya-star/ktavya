// המדריך ולשונית "עזרה": מקום הלשונית, הקבוצות, וכל "הראו לי" – הכפתור נמצא במקום שכתוב במדריך
const { app } = await import('ky/src/ctx.js')
const { commands } = await import('ky/src/commands.js')
const { TOPICS } = await import('ky/src/ui/dialogs/guide-topics.js')
const { locate, guideDialog } = await import('ky/src/ui/dialogs/guide.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const o = {}
Object.assign(app.prefs, { familiarUi: true, visualOffice: true, newDocLayout: 'print' })
app.applyTheme()
app.emit('ribbon')
app.ui.applyLayout()
await wait(200)
await app.file.newDoc('plain')
await wait(500)

o.tabs = [...document.querySelectorAll('.rtab[data-tab]')].map(t => t.dataset.tab).slice(0, 9)
document.querySelector('.rtab[data-tab=help]').click()
await wait(300)
o.groups = [...document.querySelectorAll('.ribbon .rgroup')].map(
  g => g.dataset.g + ': ' + [...g.querySelectorAll('[data-cmd]')].map(b => b.dataset.cmd).join(' ')
)

// כל המקומות שהמדריך מפנה אליהם
o.missing = []
o.folded = []
for (const topic of TOPICS)
  for (const [text, place] of topic.steps) {
    if (!place) continue
    const node = locate(place)
    await wait(60)
    const found = node?.isConnected ? node : locate(place)
    if (!found) o.missing.push(topic.id + ': ' + place.at)
    else if (found.classList.contains('ribbon-fold')) o.folded.push(topic.id + ': ' + place.at)
  }
o.commands = TOPICS.slice(1).every(t => commands.has('guide_' + t.id))

// החלון: מעבר בין נושאים, קיצורים וחיפוש בהם
app.ui.help()
await wait(200)
const dlg = () => document.querySelector('.guide-dlg')
o.first = dlg().querySelector('.set-title').textContent
o.topics = dlg().querySelectorAll('.guide-nav .tab2').length
dlg().querySelector('[data-topic=keys]').click()
const rows = () => [...dlg().querySelectorAll('.guide-keys tr')].filter(r => !r.hidden)
const all = rows().length
const find = dlg().querySelector('input[type=search]')
find.value = 'F2'
find.dispatchEvent(new Event('input', { bubbles: true }))
o.search = all > 40 && rows().length > 0 && rows().length < all
o.credit = dlg().textContent.includes('Microsoft Corporation')

// "הראו לי" סוגר את החלון ומסמן; "חזרה למדריך" פותח את אותו נושא
dlg().querySelector('[data-topic=types]').click()
dlg().querySelector('.guide-steps .btn').click()
await wait(200)
const point = document.querySelector('.guide-point')
const target = document.querySelector('.ribbon [data-cmd=systems_settings]').getBoundingClientRect()
const ring = point.querySelector('.tour-ring').style
o.point = [
  !dlg(),
  Math.abs(parseFloat(ring.left) - (target.left - 4)) < 1,
  Math.abs(parseFloat(ring.top) - (target.top - 4)) < 1
]
point.querySelectorAll('button')[1].click()
await wait(100)
o.back = dlg()?.querySelector('.set-title').textContent
dlg().querySelector('.dlg-foot .btn').click()
await wait(100)
o.closed = !dlg() && !document.querySelector('.guide-point')

// בלי הסידור המוכר נשארת העזרה הקודמת, בלי לשונית
app.prefs.familiarUi = false
app.emit('ribbon')
await wait(200)
o.classic = !document.querySelector('.rtab[data-tab=help]')
return o
