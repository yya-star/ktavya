// עיצוב אישי של הממשק – שם וסמל, העברה בין קבוצות ותפריטים, לשונית וקבוצה חדשות, פירוק תפריט, פקודה עתידית בקבוצה מותאמת, ערכות עיצוב, ייצוא וייבוא, ומסך ההתאמה
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const C = await import('ky/src/ui/shell/ribbon/custom.js')
const errs = []
const oe = console.error
console.error = (...a) => {
  errs.push(a.join(' '))
  oe(...a)
}
const o = {}
const rb = () => document.querySelector('.ribbon-body, .rbody') || document
const btn = id => document.querySelector('.rb[data-cmd="' + id + '"]')
app.prefs.ribbonTab = 'home'
app.emit('ribbon')
await w(200)
o.base = !!btn('mark_bold')
// שם וסמל
C.custom().labels.mark_bold = { name: 'מודגש שלי', icon: 'svg:flame' }
C.saveCustom()
await w(200)
o.label = btn('mark_bold')?.innerHTML.includes('<svg') && btn('mark_bold').title.includes('מודגש')
// העברת כפתור מקבוצה לקבוצה
const from = C.locate('mark_bold')
C.moveTo('mark_bold', 'group', 'h_clip')
C.saveCustom()
await w(200)
// כשהסרגל רחב מהחלון (גופני Windows רחבים יותר) הקבוצה מתקפלת לכפתור תפריט – אז בודקים לפי המודל של הקבוצה
const clipFolded = !document.querySelector(
  '[data-g="h_clip"] .rb[data-cmd="paste"], [data-g="h_clip"] .rb[data-cmd="copy"]'
)
o.moved =
  (clipFolded
    ? C.groupTokens('h_clip').some(t => t.split(':')[0] === 'mark_bold')
    : !!document.querySelector('[data-g="h_clip"] .rb[data-cmd="mark_bold"]')) &&
  !document.querySelector('[data-g="h_font"] .rb[data-cmd="mark_bold"]')
// לשונית וקבוצה חדשות עם פקודה
const tid = C.addTab('שלי')
const gid = C.addGroup(tid, 'הכלים שלי')
C.touchGroup(gid).items.push('save:big', 'undo:lbl')
C.saveCustom()
await w(200)
o.newTab = !![...document.querySelectorAll('[data-tab]')].find(b => b.textContent === 'שלי')
app.prefs.ribbonTab = tid
app.emit('ribbon')
await w(200)
o.newGroup = !!document.querySelector('[data-g="' + gid + '"] .rb[data-cmd="save"]')
// פירוק תפריט "עוד" בגופן
const mid = 'h_font/עוד'
const items = C.menuItems(mid).filter(x => x !== '-')
C.explodeMenu('h_font', mid)
C.saveCustom()
app.prefs.ribbonTab = 'home'
app.emit('ribbon')
await w(200)
o.explode = items.every(id => document.querySelector('[data-g="h_font"] .rb[data-cmd="' + id + '"]'))
// פקודה מתפריט לקבוצה ובחזרה לתפריט
C.moveTo('export_docx', 'group', gid)
o.menuOut = C.groupTokens(gid).includes('export_docx:lbl') && !C.menuItems('f_out/ייצוא').includes('export_docx')
C.moveTo('export_docx', 'menu', 'f_out/ייצוא', 0)
o.menuIn = C.menuItems('f_out/ייצוא')[0] === 'export_docx' && !C.groupTokens(gid).some(t => t.startsWith('export_docx'))
// פקודה חדשה בגירסה עתידית נכנסת לקבוצה מותאמת
const g = C.touchGroup('h_clip')
g.base = g.base.filter(x => x !== 'copy')
g.items = g.items.filter(x => x !== 'copy')
o.future = C.groupTokens('h_clip').at(-1) === 'copy'
// ערכות
const S = await import('ky/src/ui/dialogs/settings/ribbonsets.js')
S.saveSet('א')
C.resetAll()
C.saveCustom()
await w(150)
o.reset = !C.custom().labels.mark_bold && !!document.querySelector('[data-g="h_font"] .rb[data-cmd="mark_bold"]')
S.loadSet('א')
C.saveCustom()
await w(150)
o.loadSet = C.custom().labels.mark_bold?.name === 'מודגש שלי' && C.effectiveTabs().some(t => t.name === 'שלי')
// ייצוא וייבוא
const data = JSON.parse(JSON.stringify(C.exportData()))
C.resetAll()
C.importData(data)
o.importOk = C.custom().labels.mark_bold?.name === 'מודגש שלי'
let bad = false
try {
  C.importData({ kind: 'x' })
} catch {
  bad = true
}
o.importBad = bad
// חלון ההגדרות נפתח עם המסך
app.ui.settings('ui')
await w(500)
o.ui = !!document.querySelector('.rc-sets') && !!document.querySelector('.rc-tabbar')
document.querySelector('.rc-grp .rc-name')?.click()
await w(300)
o.uiOpen = !!document.querySelector('.rc-ilist .rc-it')
document.querySelector('.dlg-x')?.click()
await w(100)
// הפקודה ✎ בחלון
const U = await import('ky/src/ui/dialogs/uicust.js')
U.editCommandDlg('save', 'h_clip')
await w(200)
o.dlg = document.querySelectorAll('.uc-ic').length > 80
document.querySelector('.dlg-back:last-child .dlg-x')?.click()
C.resetAll()
delete app.prefs.qa
delete app.prefs.uiSets
C.saveCustom()
o.errs = errs.length ? errs.slice(0, 3).join(' | ') : 0
return o
