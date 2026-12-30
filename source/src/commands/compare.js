// @ts-check
// השוואת מסמכים ושילוב תיקונים (ui/dialogs/comparedocs.js). "השוואת גרסאות" – דוח בלי מסמך חדש – ב־commands/layout.js
import { TRACK_ICONS } from '../ui/trackicons.js'
import { def } from './registry.js'

const dialogs = () => import('../ui/dialogs/comparedocs.js')

def('compare_docs', 'השוואת מסמכים…', 'סקירה', () => dialogs().then(m => m.compareDocuments()), {
  icon: TRACK_ICONS.compare,
  desc: 'מסמך חדש שבו כל הבדל בין שני מסמכים מסומן כשינוי, ואפשר לקבל או לדחות אותו'
})
def('combine_docs', 'שילוב תיקונים…', 'סקירה', () => dialogs().then(m => m.combineDocuments()), {
  icon: TRACK_ICONS.combine,
  desc: 'מסמך חדש עם התיקונים של כמה מתקנים על אותו מקור, כל אחד בשמו'
})
