// אירועים ברמת החלון: מקשים מחוץ לעורך, הודעה על ביאורים שנמחקו, שמירת טיוטה ביציאה, גרירת קובץ
import { docState } from '../ctx/doc.js'
import { userPrefs } from '../ctx/prefs.js'
import { services } from '../ctx/services.js'
import { runtime } from '../ctx/runtime.js'
import { events } from '../ctx/events.js'
import { handleKey, painter, releasePainter, runCommand } from '../commands.js'
import { toast } from '../ui/dom.js'
import * as F from '../io/fileops.js'
import { installDirectionKeys } from '../editor/bidi.js'

const OPENABLE = /\.(ktav|alon|json|txt|md|html?|docx?|dot|dotx|docm|rtf|odt|pdf)$/i

export class GlobalEvents {
  static install() {
    GlobalEvents.keys()
    GlobalEvents.orphanNotice()
    GlobalEvents.flushOnExit()
    GlobalEvents.fileDrop()
    GlobalEvents.painter()
    installDirectionKeys(dir => runCommand(dir === 'rtl' ? 'dir_rtl' : 'dir_ltr'))
  }

  // מקשים גלובליים (כשהמיקוד מחוץ לעורך)
  static keys() {
    document.addEventListener('keydown', e => {
      if (e.target instanceof Element && e.target.closest('.ProseMirror, input, textarea, select, .dlg')) return
      if (document.querySelector('.docx-preview[open]')) return
      if (handleKey(docState.view, e)) e.preventDefault()
    })
  }

  // מברשת עיצוב – הבחירה הבאה בעורך מקבלת את העיצוב המועתק; כשהיא נעולה – כל בחירה, עד Esc
  static painter() {
    document.addEventListener('mouseup', e => {
      if (!docState.painterOn || !(e.target instanceof Element) || !e.target.closest('.ProseMirror')) return
      setTimeout(() => {
        runCommand('format_paste')
        if (!painter.sticky) releasePainter()
      }, 0)
    })
    document.addEventListener(
      'keydown',
      e => {
        if (docState.painterOn && e.key === 'Escape') releasePainter()
      },
      true
    )
  }

  static orphanNotice() {
    events.on('orphans', added => {
      if (!added || !added.length) return
      toast(
        `נמחק טקסט שהיו בו ${added.length} ביאורים – הם נשמרו לטיפול`,
        [
          { label: 'ביטול המחיקה', run: () => runCommand('undo') },
          { label: 'הצגה', run: () => services.ui.orphans() }
        ],
        8000
      )
    })
  }

  // שמירת טיוטה ביציאה
  static flushOnExit() {
    const flush = F.preservePendingEdits
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flush()
    })
    window.addEventListener('blur', () => F.saveDraftsAway())
    window.addEventListener('pagehide', flush)
    // X / Alt+F4 בחלון היישום – אם יש מסמך שלא נשמר לקובץ, הדפדפן שואל לפני סגירה
    window.addEventListener('beforeunload', e => {
      flush()
      if (runtime.exiting || userPrefs.prefs?.confirmExit === false) return
      if (docState.tabs?.some(t => t.dirty)) {
        e.preventDefault()
        e.returnValue = ''
      }
    })
  }

  // גרירת קובץ לחלון
  static fileDrop() {
    document.addEventListener('dragover', e => {
      if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault()
    })
    document.addEventListener('drop', async e => {
      const f = e.dataTransfer && e.dataTransfer.files[0]
      if (!f || !OPENABLE.test(f.name)) return
      e.preventDefault()
      F.openFile(f)
    })
  }
}
