import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { editorHooks } from '../../ctx/editor.js'
import { closeNote } from '../../editor/notes/view.js'
import { NOTE_OPEN, NOTE_OPEN_NAMES, setNoteOpen } from './docview-state.js'
export * from './docview-state.js'

/** החלפה מהבורר/מהפקודות: שומר, סוגר ביאור פתוח, מצייר את הביאורים מחדש ומעדכן את שורת המצב */
export function switchNoteOpen(m, quiet = false) {
  if (!NOTE_OPEN.includes(m)) return false
  if (docState.activeInner && !docState.activeInner.isDesk) closeNote(docState.activeInner)
  setNoteOpen(m)
  editorHooks.refreshNodeViews?.()
  docState.view?.dispatch(docState.view.state.tr.setMeta('addToHistory', false))
  services.ui?.applyLayout?.()
  if (!quiet)
    services.toast?.(
      userPrefs.prefs.writeLayout === 'pages'
        ? 'נשמר. בתצוגת דפים הביאורים תמיד בתחתית העמוד – הבחירה חלה בתצוגה הרציפה'
        : 'הביאורים נפתחים עכשיו: ' + NOTE_OPEN_NAMES[m]
    )
  return true
}
