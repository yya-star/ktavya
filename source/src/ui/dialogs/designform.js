// "עיצוב החיבור": טופס העיצוב המשותף (shared/designform), מעל ההגדרות של החיבור הפתוח.
// כל לשונית היא קובץ ב־designform/ שמתאים את השדות שלה לשדות של רושם; לשונית שאין לה עוד קובץ לא מוצגת
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { services } from '../../ctx/services.js'
import { buildForm } from '../../shared/designform/form.js'
import { dialog } from '../dom.js'
import { pageTab } from './designform/page.js'
import { settingsRollback } from './settings.js'

export function designFormDialog() {
  const { meta } = docState
  if (!meta) return null
  if (meta.word || meta.leaflet) {
    services.toast('עיצוב החיבור זמין בחיבור של רושם. במסמך הזה העיצוב נקבע בלשונית "פריסה".')
    return null
  }
  const rollback = settingsRollback(meta, true),
    page = pageTab(meta, services.toast),
    root = el('div', { class: 'design-form' })
  const settings = {
    get values() {
      return { template: meta.layout.template, heads: {}, side: {}, pages: {}, systems: {}, ...page.values }
    },
    paper: page.paper,
    assign: page.assign,
    set: (k, x) => page.assign({ [k]: x })
  }
  // הרשימות תלויות בחיבור, ולכן מועברות כ־getter ונקראות שוב בכל בנייה
  const parts = Object.defineProperties(
    { direct: true, TABS: ['page'], SPACING: {} },
    Object.getOwnPropertyDescriptors(page.parts)
  )
  const draw = () => buildForm(root, settings, { page: null }, null, parts, { changed, close: () => d.close() })
  function changed() {
    editorHooks.metaChanged()
    draw()
  }
  draw()
  const d = dialog({
    title: 'עיצוב החיבור',
    size: 'design-form-dlg',
    focus: () => root.querySelector('select'),
    body: root,
    buttons: [
      { label: 'סיום', cls: 'pri' },
      {
        label: 'שחזור המצב בפתיחה',
        click: () => {
          rollback()
          editorHooks.metaChanged()
        }
      }
    ]
  })
  return d
}
