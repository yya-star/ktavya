// @ts-check
// המתג "שמירה אוטומטית" שבשורת הכותרת: שמירה של החיבור לקובץ שלו כל כמה דקות (app/startup.js, prefs.autosaveMin)
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { events } from '../../ctx/events.js'
import { runtime } from '../../ctx/runtime.js'
import { saveCurrent } from '../../io/fileops/save.js'
import { el } from '../../util.js'

/** חיבור שעוד לא נשמר בשם, או מסמך שנפתח מ־‎.doc, אין לו קובץ לשמור אליו @param {any} tab */
const hasFile = tab => !!tab?.handle && (!tab.meta.word || /\.docx$/i.test(tab.handle.name))
const minutes = n => (n === 1 ? 'כל דקה' : `כל ${n} דקות`)

/** @param {number} value דקות; 0 – כבויה */
export function setAutosave(value) {
  const p = userPrefs.prefs
  if (!value && p.autosaveMin) p.autosaveLast = p.autosaveMin
  p.autosaveMin = value
  runtime._lastAuto = Date.now()
  userPrefs.savePrefs()
  events.emit('saved')
}

async function toggle() {
  const p = userPrefs.prefs,
    tab = docState.tab
  if (p.autosaveMin && hasFile(tab)) return setAutosave(0)
  // כמו ב־Word: קודם בוחרים לאן לשמור. מי שביטל נשאר במצב הקודם
  if (!hasFile(tab) && ((await saveCurrent(tab)) !== 'file' || !hasFile(tab))) return
  if (!p.autosaveMin) setAutosave(p.autosaveLast || 5)
  // שינויים ששוחזרו או שולבו ועוד לא נבדקו אינם נכתבים מעצמם (autoSaveAll)
  if (tab.dirty && !tab.restoredDirty) await saveCurrent(tab, { quiet: true })
}

export function autosaveSwitch() {
  const button = el(
    'button',
    {
      type: 'button',
      class: 'autosave',
      role: 'switch',
      onmousedown: e => e.preventDefault(),
      onclick: toggle
    },
    el('span', { class: 'autosave-name' }, 'שמירה אוטומטית'),
    el('span', { class: 'autosave-track' })
  )
  const render = () => {
    const tab = docState.tab,
      every = userPrefs.prefs?.autosaveMin,
      on = !!every && hasFile(tab)
    button.setAttribute('aria-checked', String(on))
    button.title = on
      ? `החיבור נשמר לקובץ ${minutes(every)}. לחיצה מכבה.`
      : hasFile(tab)
        ? 'השינויים נשמרים לקובץ רק בשמירה רגילה. לחיצה מפעילה שמירה אוטומטית.'
        : 'לחיצה פותחת שמירה בשם, ומשם החיבור נשמר מעצמו לקובץ.'
  }
  for (const name of ['saved', 'tab', 'tabs', 'ribbon']) events.on(name, render)
  render()
  return button
}
