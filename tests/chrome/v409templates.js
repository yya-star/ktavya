// רשימת התבניות: חמש לבחירה, וישנה רק בחיבור שמשתמש בה או כשההעדפה דולקת; "שולחן ערוך" היא התבנית המלאה
const { app } = await import('ky/src/ctx.js')
const model = await import('ky/src/doc/model.js')
const { templateName } = await import('ky/src/doc/mylayout.js')
const { shownTemplates } = await import('ky/src/ui/dialogs/templatelist.js')
const { currentShape } = await import('ky/src/ui/shell/ribbon/shapetools.js')
const { newDocDialog } = await import('ky/src/ui/leaflet/newdoc.js')
const was = app.prefs.oldTemplates
const o = {}
const keys = meta => shownTemplates(meta).map(t => t[0])
const fresh = (print = false) => {
  const meta = model.newDocMeta('בדיקה')
  meta.settings.printLayout = print
  if (print) meta.settings.plPaginate = 'basic'
  return meta
}
const cards = () => {
  newDocDialog()
  const dialog = [...document.querySelectorAll('.dlg')].at(-1),
    names = [...dialog.querySelectorAll('.newdoc-grid > .newdoc-card > strong')].map(e => e.textContent)
  dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  return names
}
try {
  app.prefs.oldTemplates = false
  o.fresh = shownTemplates(fresh()).map(([k, t]) => k + ': ' + t.name)
  o.newDoc = cards()
  // חיבור קיים בתבנית ישנה: הפריסה לא משתנה, התבנית ברשימה, וגם אחרי מעבר לאחרת
  o.old = ['regular', 'classic', 'sa', 'gemara'].map(k => {
    const meta = fresh()
    model.switchTemplate(meta, k)
    const before = JSON.stringify(meta.layout),
      name = templateName(meta),
      now = keys(meta).includes(k)
    model.switchTemplate(meta, 'mb')
    const after = keys(meta).includes(k)
    model.switchTemplate(meta, k)
    return [k, name, now, after, JSON.stringify(meta.layout) === before]
  })
  // בפריסת הדפסה "עימוד רגיל" עומד מאחורי העימוד הבסיסי ולא נבחר
  const plain = fresh(true)
  model.switchTemplate(plain, 'regular')
  o.basic = keys(plain)
  plain.settings.plPaginate = 'template'
  o.chosen = keys(plain).includes('regular')
  // צורת הדף: חיבור חדש – המלאה; חיבור שעומד בישנה נשאר בה
  const old = fresh()
  model.switchTemplate(old, 'sa')
  o.pick = [model.shapeTemplate('sa'), model.shapeTemplate('sa', fresh()), model.shapeTemplate('sa', old)]
  const full = fresh()
  model.switchTemplate(full, 'friedman')
  o.shape = [currentShape(full), templateName(full)]
  app.prefs.oldTemplates = true
  o.all = keys(fresh())
  o.allNewDoc = cards()
} finally {
  app.prefs.oldTemplates = was
}
return o
