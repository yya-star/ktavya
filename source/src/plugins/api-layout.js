// פעולות העימוד של תוספים (הרשאה layout): הגדרות כנתונים בלבד – אותם ערכים שבחלון הגדרות העימוד.
// תוסף משנה רק שדה שכבר קיים, ובאותו סוג (מספר, טקסט, כן/לא), כדי שלא ייווצר מצב שהעימוד לא מכיר.
// שינויי עימוד אינם בהיסטוריית הביטול (כמו בחלון ההגדרות).
import { docState } from '../ctx/doc.js'
import { editorHooks } from '../ctx/editor.js'
import { services } from '../ctx/services.js'
import { BOOK_PRESETS, applyBookPreset, ensureSystemsAssigned, renameSystem } from '../doc/model.js'

const meta = () => {
  if (!docState.meta) throw Error('אין חיבור פתוח')
  return docState.meta
}
const scalar = v => ['number', 'string', 'boolean'].includes(typeof v)
const copy = v => JSON.parse(JSON.stringify(v ?? null))

/** שינוי שדה קיים באותו סוג; מחזיר את הערך הקודם */
function setField(obj, field, value, what) {
  if (!obj || typeof field !== 'string' || !Object.hasOwn(obj, field) || field === 'id')
    throw Error('אין ב' + what + ' שדה בשם ' + field)
  const old = obj[field]
  if (!scalar(old) || typeof value !== typeof old) throw Error('השדה ' + field + ' מקבל רק ' + typeof old)
  if (typeof value === 'number' && !Number.isFinite(value)) throw Error('ערך מספרי אינו תקין')
  if (typeof value === 'string' && value.length > 200) throw Error('הטקסט ארוך מדי')
  obj[field] = value
  return old
}
const changed = () => editorHooks.metaChanged()

export const LAYOUT_METHODS = {
  'layout.get': [
    'read',
    () => {
      const m = meta()
      return {
        template: m.layout.template,
        page: copy(m.layout.page),
        body: copy(m.layout.body),
        sections: copy(m.layout.sections),
        presets: BOOK_PRESETS.map(p => ({ id: p.id, name: p.name }))
      }
    }
  ],
  'layout.systems': ['read', () => copy(meta().systems.filter(s => !s.nestedOnly))],

  // תבנית מוכנה (כמו בחלון "מסמך חדש"): regular, classic, mb, sa, gemara
  'layout.applyPreset': [
    'layout',
    ({ preset } = {}) => {
      if (!BOOK_PRESETS.some(p => p.id === preset && p.id !== 'default')) throw Error('אין תבנית בשם ' + preset)
      applyBookPreset(meta(), preset, docState.view.state.doc)
      changed()
      return true
    }
  ],
  // where: 'page' | 'body' | מזהה של מדור
  'layout.set': [
    'layout',
    ({ where, field, value } = {}) => {
      const L = meta().layout
      const obj = where === 'page' || where === 'body' ? L[where] : L.sections.find(s => s.id === where)
      if (!obj) throw Error('אין בעימוד מקום בשם ' + where)
      setField(obj, field, value, 'עימוד')
      changed()
      return true
    }
  ],
  'layout.addSystem': [
    'layout',
    ({ name, color } = {}) => {
      const m = meta()
      if (typeof name !== 'string' || !name.trim() || name.length > 40) throw Error('שם המערכת אינו תקין')
      const base = m.systems.find(s => !s.nestedOnly)
      const s = {
        ...copy(base),
        id: services.newId('s'),
        role: 'other',
        name: name.trim(),
        nameSet: true,
        key: '',
        open: '',
        close: ''
      }
      if (typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)) s.color = color
      m.systems.push(s)
      ensureSystemsAssigned(m)
      changed()
      return s.id
    }
  ],
  'layout.setSystem': [
    'layout',
    ({ id, field, value } = {}) => {
      const m = meta()
      const s = m.systems.find(x => x.id === id)
      if (!s) throw Error('אין מערכת ביאורים בשם ' + id)
      if (field === 'name') {
        if (typeof value !== 'string' || !value.trim() || value.length > 40) throw Error('שם המערכת אינו תקין')
        renameSystem(m, id, value.trim())
      } else setField(s, field, value, 'מערכת הביאורים')
      changed()
      return true
    }
  ]
}
