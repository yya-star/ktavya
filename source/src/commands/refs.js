// @ts-check
// קישורים, הפניות צולבות, מפתח עניינים ותוכן עניינים (החלונות – ui/dialogs/refs.js, בטעינה עצלה)
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { def } from './registry.js'

const dlg = fn => () => {
  import('../ui/dialogs/refs.js').then(m => m[fn]())
  return true
}

def('link', 'קישור…', 'הפניות', dlg('linkDialog'), {
  key: 'Mod-k',
  icon: '🔗',
  desc: 'קישור לאתר, לדוא״ל או למקום בתוך החיבור (כותרת, סעיף, ביאור, סימנייה). Ctrl+לחיצה פותחת'
})
def(
  'link_remove',
  'הסרת קישור',
  'הפניות',
  () => {
    import('../ui/dialogs/refs.js').then(m => {
      if (!m.removeLink()) services.toast('הסמן אינו על קישור')
    })
    return true
  },
  { icon: '⛓̸' }
)
def('xref', 'הפניה צולבת…', 'הפניות', dlg('xrefDialog'), {
  icon: '↗',
  desc: 'הפניה לכותרת, לסעיף או לביאור – הטקסט, המספר או העמוד. מתעדכנת לבד'
})
def('index_mark', 'סימון ערך למפתח…', 'הפניות', dlg('indexEntryDialog'), {
  key: 'Alt-Shift-x',
  icon: '⌗',
  desc: 'מסמן את המקום כערך במפתח העניינים (כמו Alt+Shift+X ב־Word)'
})
const indexOptions = () => {
  if (!docState.meta.word) return dlg('indexDialog')()
  import('../ui/dialogs/wordindex.js').then(m => m.wordIndexDialog())
  return true
}
def('index_insert', 'מפתח עניינים…', 'הפניות', indexOptions, {
  icon: '☰',
  desc: 'מפתח לפי א״ב מכל הערכים המסומנים – לפי עמודים או לפי סימנים'
})
const tocOptions = () => {
  if (!docState.meta.word) return dlg('tocDialog')()
  import('../ui/dialogs/wordtoc.js').then(m => m.wordTocDialog())
  return true
}
def('toc_options', 'אפשרויות תוכן העניינים…', 'הפניות', tocOptions, {
  icon: '☷',
  desc: 'רמות, מספרי עמודים, נקודות מוליכות וכותרת'
})
