// "שמירה כתבנית" – ההגדרות של החיבור (סגנונות, עימוד, מערכות ביאורים, פרופילים) ואם רוצים גם התוכן,
// נשמרות ב"התבניות שלי" ומופיעות בחלון "מסמך חדש". וגם ייצוא תבנית Word אמיתית (.dotx) – בחלון הייצוא ל־Word.
// התבניות במפתח אחסון משלהן (ktav-studio-templates) ולא בתוך ההעדפות – ההעדפות נשמרות בכל פעולת ממשק, ותבנית עם תוכן כבדה.
//   (מעבר חד־פעמי מ־prefs.userTemplates הישן.) מגבלה: עד 20 תבניות ועד כ־2MB בסך הכול.
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { el, newId } from '../../util.js'
import { schema } from '../../doc/schema.js'
import { dialog, toast } from '../../ui/dom.js'
import { addTab, makeTab, emptyDoc } from './tabs.js'
import { ls } from '../disk.js'

const MAX_CONTENT = 400000 // תוכן גדול מזה לא נשמר בתבנית (ההעדפות אינן מקום לחיבור שלם)

const KEY = 'ktav-studio-templates',
  MAX_COUNT = 20,
  MAX_TOTAL = 2000000
let cache = null
export function userTemplates() {
  if (cache) return cache
  let list = []
  try {
    list = JSON.parse(ls.getItem(KEY) || '[]')
  } catch {
    list = []
  }
  if (!Array.isArray(list)) list = []
  // מעבר מהמבנה הישן: התבניות היו בתוך ההעדפות
  if (Array.isArray(userPrefs.prefs.userTemplates) && userPrefs.prefs.userTemplates.length) {
    list = [...list, ...userPrefs.prefs.userTemplates.filter(t => !list.some(x => x.id === t.id))]
    userPrefs.prefs.userTemplates = []
    if (writeList(list)) userPrefs.savePrefs()
  }
  cache = list.filter(
    t => t && typeof t.id === 'string' && typeof t.name === 'string' && t.meta && typeof t.meta === 'object'
  )
  return cache
}
function writeList(list) {
  try {
    ls.setItem(KEY, JSON.stringify(list))
    cache = list
    return true
  } catch {
    toast('אין מקום לשמור את התבנית (האחסון מלא). מחקו תבנית ישנה ונסו שוב.')
    return false
  }
}

function templateMeta(meta) {
  const m = JSON.parse(JSON.stringify(meta))
  delete m.word
  delete m.leaflet
  if (m.settings) {
    delete m.settings.comments
    delete m.settings.bookmarks
  }
  return m
}

export function saveTemplateDialog() {
  const tab = docState.tab
  if (!tab || tab.meta.word) {
    toast('במסמך Word במצב תאימות – שמירה כתבנית Word דרך ייצוא ל־Word')
    return false
  }
  const name = el('input', { type: 'text', value: tab.meta.title || 'תבנית', style: { width: '100%' } })
  const withContent = el('input', { type: 'checkbox' })
  dialog({
    title: 'שמירה כתבנית',
    size: 'small',
    body: el(
      'div',
      { class: 'frm' },
      el('label', { class: 'l' }, 'שם התבנית'),
      name,
      el('label', { class: 'l' }, ''),
      el('label', {}, withContent, ' כולל התוכן (למשל דף שער ופרקים קבועים)'),
      el(
        'div',
        { class: 'hint', style: { gridColumn: '1 / -1' } },
        'נשמרים הסגנונות, צורת הדף והעימוד, מערכות הביאורים והפרופילים. התבנית תופיע ב"מסמך חדש" › ספר תורני › התבניות שלי.'
      )
    ),
    buttons: [
      {
        label: 'שמירה',
        cls: 'pri',
        click: () => {
          const n = name.value.trim()
          if (!n) return false
          const t = { id: newId('tpl'), name: n.slice(0, 60), date: Date.now(), meta: templateMeta(tab.meta) }
          if (withContent.checked) {
            const json = (tab === docState.tab ? docState.view.state : tab.state).doc.toJSON()
            if (JSON.stringify(json).length > MAX_CONTENT) toast('התוכן גדול מדי לתבנית – נשמרו רק ההגדרות')
            else t.doc = json
          }
          const list = [...userTemplates().filter(x => x.name !== t.name), t]
          if (list.length > MAX_COUNT) {
            toast('אפשר לשמור עד ' + MAX_COUNT + ' תבניות. מחקו תבנית ב"מסמך חדש" › התבניות שלי.')
            return false
          }
          if (JSON.stringify(list).length > MAX_TOTAL) {
            toast('התבניות תופסות יותר מדי מקום. שמרו בלי התוכן, או מחקו תבנית ישנה.')
            return false
          }
          if (writeList(list)) toast('נשמרה התבנית "' + t.name + '"')
        }
      },
      { label: 'ביטול' }
    ]
  })
  return true
}

export function newFromTemplate(id) {
  const t = userTemplates().find(x => x.id === id)
  if (!t) return false
  const meta = JSON.parse(JSON.stringify(t.meta))
  meta.title = 'חיבור חדש'
  let doc = null
  try {
    doc = t.doc ? schema.nodeFromJSON(t.doc) : null
  } catch {
    doc = null
  }
  addTab(makeTab(doc || emptyDoc(), meta))
  return true
}

export function deleteTemplate(id) {
  writeList(userTemplates().filter(x => x.id !== id))
}
