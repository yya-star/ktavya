// אירועים ברמת החלון: מקשים מחוץ לעורך, הודעה על ביאורים שנמחקו, שמירת טיוטה ביציאה, גרירת קובץ
import { app } from '../ctx.js'
import { handleKey, runCommand } from '../commands.js'
import { toast } from '../ui/dom.js'
import * as F from '../io/fileops.js'
import { installDirectionKeys } from '../editor/bidi.js'

const OPENABLE = /\.(ktav|json|txt|md|html?|docx)$/i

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
      if (e.target.closest && e.target.closest('.ProseMirror, input, textarea, select, .dlg')) return
      if (document.querySelector('.docx-preview[open]')) return
      if (handleKey(app.view, e)) e.preventDefault()
    })
  }

  // 2.6: מברשת עיצוב – הבחירה הבאה בעורך מקבלת את העיצוב המועתק
  static painter() {
    const off = () => { app.painterOn = false; document.body.classList.remove('painter-on'); app.emit('selection') }
    document.addEventListener('mouseup', e => {
      if (!app.painterOn || !e.target.closest || !e.target.closest('.ProseMirror')) return
      setTimeout(() => { runCommand('format_paste'); off() }, 0)
    })
    document.addEventListener('keydown', e => { if (app.painterOn && e.key === 'Escape') off() }, true)
  }

  static orphanNotice() {
    app.on('orphans', added => {
      if (!added || !added.length) return
      toast(`נמחק טקסט שהיו בו ${added.length} ביאורים – הם נשמרו לטיפול`, [{ label: 'ביטול המחיקה', run: () => runCommand('undo') }, { label: 'הצגה', run: () => app.ui.orphans() }], 8000)
    })
  }

  // שמירת טיוטה ביציאה
  static flushOnExit() {
    const flush = F.preservePendingEdits
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush() })
    window.addEventListener('pagehide', flush)
    // 3.1: X / Alt+F4 בחלון היישום – אם יש מסמך שלא נשמר לקובץ, הדפדפן שואל לפני סגירה
    window.addEventListener('beforeunload', e => {
      flush()
      if (app.exiting || app.prefs?.confirmExit === false) return
      if (app.tabs?.some(t => t.dirty)) { e.preventDefault(); e.returnValue = '' }
    })
  }

  // גרירת קובץ לחלון
  static fileDrop() {
    document.addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault() })
    document.addEventListener('drop', async e => {
      const f = e.dataTransfer && e.dataTransfer.files[0]
      if (!f || !OPENABLE.test(f.name)) return
      e.preventDefault()
      F.openFile(f)
    })
  }
}
