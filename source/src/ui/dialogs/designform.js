// "עיצוב החיבור": טופס העיצוב המשותף (shared/designform), מעל ההגדרות של החיבור הפתוח.
// כל לשונית היא קובץ ב־designform/ שמתאים את השדות שלה לשדות של רושם; לשונית שאין לה עוד קובץ לא מוצגת
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { services } from '../../ctx/services.js'
import { fontSelect } from '../../doc/fonts.js'
import { buildForm } from '../../shared/designform/form.js'
import { dialog } from '../dom.js'
import { headsTab } from './designform/heads.js'
import { notesTab } from './designform/notes.js'
import { pageTab } from './designform/page.js'
import { refsTab } from './designform/refs.js'
import { textTab } from './designform/text.js'
import { settingsRollback } from './settings.js'

/** כמה הערות יש בחיבור מכל סוג */
function noteCounts() {
  const counts = new Map()
  docState.view?.state.doc.descendants(node => {
    if (node.type.name === 'note') counts.set(node.attrs.sys, (counts.get(node.attrs.sys) || 0) + 1)
  })
  return counts
}

export function designFormDialog() {
  const { meta } = docState
  if (!meta) return null
  if (meta.word || meta.leaflet) {
    services.toast('עיצוב החיבור זמין בחיבור של רושם. במסמך הזה העיצוב נקבע בלשונית "פריסה".')
    return null
  }
  const rollback = settingsRollback(meta, true),
    heads = headsTab(meta),
    notes = notesTab(meta, noteCounts()),
    refs = refsTab(meta),
    tabs = [pageTab(meta, services.toast), textTab(meta), heads, notes, refs],
    root = el('div', { class: 'design-form' })
  /** @param {Record<string, any>} values כל לשונית לוקחת מהם את השדות שלה */
  const assign = values => tabs.forEach(t => t.assign(values))
  const settings = {
    get values() {
      return Object.assign({ heads: {}, side: {}, pages: {}, systems: {} }, ...tabs.map(t => t.values))
    },
    paper: () => [meta.layout.page.w, meta.layout.page.h],
    assign,
    set: (k, x) => assign({ [k]: x }),
    setHead: heads.setHead,
    ...notes.actions
  }
  // נבנה מחדש בכל ציור: הרשימות, וגם מה שמוסתר, תלויים בחיבור
  const parts = () => {
    const own = tabs.map(t => t.parts)
    return Object.assign({ direct: true, TABS: ['page', 'text', 'heads', 'notes', 'refs'] }, ...own, {
      hidden: own.flatMap(p => p.hidden || []),
      locked: (k, system) => own.map(p => p.locked?.(k, system)).find(Boolean) || ''
    })
  }
  const book = {
      page: null,
      base: {},
      marked: refs.marked,
      get systems() {
        return notes.systems
      }
    },
    picker = { field: (value, empty, on) => fontSelect({ empty, current: value }, on) }
  const draw = () => buildForm(root, settings, book, picker, parts(), { changed, close: () => d.close() })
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
          refs.restore()
          editorHooks.metaChanged()
        }
      }
    ]
  })
  return d
}
