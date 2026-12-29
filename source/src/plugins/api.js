// השער: כל בקשה של תוסף עוברת כאן. כל פעולה מצהירה איזו הרשאה היא צריכה; תוסף בלי ההרשאה מקבל שגיאה.
// פעולה חדשה = שורה אחת בטבלה. עריכה היא תמיד עסקה אחת – צעד ביטול אחד.
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { ls, disk, diskApi } from '../io/disk.js'
import { TextSelection } from 'prosemirror-state'
import { createNote } from '../editor/notes/create.js'
import { paragraphs, paraText, findPara, posAt, offsetAt } from './paras.js'
import { setPluginMarks, clearPluginMarks } from './marks.js'
import { LAYOUT_METHODS } from './api-layout.js'

const view = () => {
  const v = docState.activeView()
  if (!v || v.isDestroyed) throw Error('אין חיבור פתוח')
  return v
}
// פעולות לפי פסקה – תמיד בחיבור עצמו (לא בעורך ביאור פתוח)
const mainView = () => {
  const v = docState.view
  if (!v || v.isDestroyed) throw Error('אין חיבור פתוח')
  return v
}
const paraOf = (doc, key) => {
  const p = findPara(doc, key)
  if (!p) throw Error('הפסקה לא נמצאה')
  return p
}
const writable = () => {
  const v = view()
  if (!v.editable) throw Error('החיבור לקריאה בלבד')
  return v
}
const str = (v, name, max = 100000) => {
  if (typeof v !== 'string' || v.length > max) throw Error('הערך ' + name + ' אינו תקין')
  return v
}
const settingsKey = id => 'ky-plugin-settings-' + id
function settingsOf(id) {
  try {
    return JSON.parse(ls.getItem(settingsKey(id)) || '{}') || {}
  } catch {
    return {}
  }
}

/** [הרשאה נדרשת או null, הפעולה (params, plugin)] */
export const METHODS = {
  info: [null, (_, p) => ({ api: 2, plugin: p.manifest.id, version: p.manifest.version, granted: p.granted })],

  'doc.text': ['read', () => view().state.doc.textBetween(0, view().state.doc.content.size, '\n', ' ')],
  'doc.selection': [
    'read',
    () => {
      const { doc, selection: s } = view().state
      return { text: doc.textBetween(s.from, s.to, '\n', ' '), empty: s.empty }
    }
  ],
  // הטקסט שבפסקה סביב הסמן: before – עד הסמן, after – ממנו והלאה
  'doc.context': [
    'read',
    ({ chars = 500 } = {}) => {
      const n = Math.max(1, Math.min(5000, Number(chars) || 500))
      const $p = view().state.selection.$from,
        at = $p.parentOffset,
        par = $p.parent
      return {
        before: par.textBetween(Math.max(0, at - n), at, ' ', ' '),
        after: par.textBetween(at, Math.min(par.content.size, at + n), ' ', ' ')
      }
    }
  ],
  'doc.paragraphs': ['read', () => paragraphs(mainView().state.doc).map(p => ({ key: p.key, text: paraText(p.node) }))],
  'doc.paragraph': ['read', ({ key } = {}) => paraText(paraOf(mainView().state.doc, key).node)],
  // מקום הסמן בחיבור: { para, offset } (null – כשהסמן בתוך ביאור פתוח או לא בפסקה)
  'doc.cursor': [
    'read',
    () =>
      docState.activeView() !== mainView() ? null : offsetAt(mainView().state.doc, mainView().state.selection.head)
  ],
  // הצבת הסמן במקום בחיבור וגלילה אליו
  'doc.goto': [
    'read',
    ({ para, offset = 0 } = {}) => {
      const v = mainView()
      const pos = posAt(paraOf(v.state.doc, para), Math.max(0, Number(offset) || 0))
      v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pos)).scrollIntoView())
      v.focus()
      return true
    }
  ],
  'doc.systems': [
    'read',
    () => (docState.meta?.systems || []).filter(s => !s.nestedOnly).map(s => ({ id: s.id, name: s.name }))
  ],

  'edit.insertText': [
    'edit',
    ({ text } = {}) => {
      const v = writable()
      v.dispatch(v.state.tr.insertText(str(text, 'text')).scrollIntoView())
      return true
    }
  ],
  'edit.replaceSelection': [
    'edit',
    ({ text } = {}) => {
      const v = writable()
      const { from, to } = v.state.selection
      v.dispatch(v.state.tr.insertText(str(text, 'text'), from, to).scrollIntoView())
      return true
    }
  ],
  'edit.replaceRange': [
    'edit',
    ({ para, start, end, text } = {}) => {
      const v = mainView()
      if (!v.editable) throw Error('החיבור לקריאה בלבד')
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start) throw Error('הטווח אינו תקין')
      const p = paraOf(v.state.doc, para)
      v.dispatch(v.state.tr.insertText(str(text, 'text'), posAt(p, start), posAt(p, end)))
      return true
    }
  ],
  'edit.insertNote': [
    'edit',
    ({ system, text } = {}) => {
      const v = writable()
      if (!docState.meta?.systems.some(s => s.id === system)) throw Error('אין בחיבור מערכת ביאורים בשם ' + system)
      return !!createNote(v, system, { text: str(text, 'text'), noOpen: true })
    }
  ],

  'marks.set': ['mark', ({ marks } = {}, p) => setPluginMarks(mainView(), p.manifest.id, marks)],
  'marks.clear': [
    'mark',
    (_, p) => {
      clearPluginMarks(mainView(), p.manifest.id)
      return true
    }
  ],

  // פתיחת החלונית של התוסף עצמו בצד
  'ui.openPane': [
    null,
    (_, p) => {
      if (!p.manifest.pane) throw Error('לתוסף אין חלונית')
      services.ui.sidePane('plugin:' + p.manifest.id)
      return true
    }
  ],
  // בקשה לחלק המקומי של התוסף (המפעיל מריץ אותו ומעביר את התשובה)
  'helper.call': [
    'helper',
    async ({ method, params } = {}, p) => {
      if (!p.folder || !p.manifest.helper) throw Error('לתוסף אין חלק מקומי')
      if (!disk.on) throw Error('החלק המקומי של התוסף זמין רק ברושם המותקן')
      const r = await diskApi('/api/plugins/call', {
        plugin: p.manifest.id,
        method: str(method, 'method', 100),
        params
      })
      if (r.error) throw Error(r.error)
      return r.result
    }
  ],
  'ui.toast': [
    null,
    ({ text } = {}) => {
      services.toast(str(text, 'text', 300))
      return true
    }
  ],

  'settings.get': [null, ({ key } = {}, p) => settingsOf(p.manifest.id)[str(key, 'key', 100)] ?? null],
  'settings.set': [
    null,
    ({ key, value } = {}, p) => {
      const all = settingsOf(p.manifest.id)
      all[str(key, 'key', 100)] = value
      const s = JSON.stringify(all)
      if (s.length > 200000) throw Error('ההגדרות של התוסף גדולות מדי')
      ls.setItem(settingsKey(p.manifest.id), s)
      return true
    }
  ]
}

Object.assign(METHODS, LAYOUT_METHODS)

/** הפעלת בקשה של תוסף, אחרי בדיקת ההרשאה */
export function runMethod(plugin, method, params) {
  const entry = Object.hasOwn(METHODS, method) ? METHODS[method] : null
  if (!entry) throw Error('פעולה לא מוכרת: ' + method)
  const [need, fn] = entry
  if (need && !plugin.granted.includes(need)) throw Error('לתוסף אין הרשאה "' + need + '"')
  return fn(params, plugin)
}
