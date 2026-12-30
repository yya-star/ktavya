// @ts-check
// קבצים: שמירה בסוג אחר, ייצוא PDF ו־RTF, והוספת הטקסט של קובץ במקום הסמן
import { services } from '../ctx/services.js'
import { REVIEW_ICONS } from '../ui/reviewicons.js'
import { def } from './registry.js'

def(
  'save_type',
  'שמירה בסוג אחר…',
  'קובץ',
  () => {
    import('../ui/dialogs/savetype.js').then(m => m.saveTypeDialog())
    return true
  },
  { icon: REVIEW_ICONS.saveType, desc: 'רושם, Word, PDF, RTF, טקסט או דף אינטרנט, במקום שתבחרו' }
)
def(
  'export_pdf',
  'ייצוא PDF…',
  'קובץ',
  () => {
    import('../ui/dialogs/savetype.js').then(m => m.exportPdf())
    return true
  },
  { icon: REVIEW_ICONS.pdf, desc: 'קובץ PDF של העמודים כמו שיודפסו' }
)
def('export_rtf', 'ייצוא RTF', 'קובץ', () => services.file.exportAs('rtf'), {
  icon: REVIEW_ICONS.rtf,
  desc: 'טקסט מעוצב שגם תוכנות ישנות פותחות'
})
def(
  'insert_file',
  'טקסט מקובץ…',
  'הוספה',
  () => {
    import('../ui/insertfile.js').then(m => m.insertFromFile())
    return true
  },
  { icon: REVIEW_ICONS.insertText, desc: 'התוכן של קובץ רושם, Word, RTF או טקסט נכנס במקום הסמן' }
)
