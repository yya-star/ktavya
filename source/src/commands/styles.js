// @ts-check
// פקודות על סגנונות: עדכון לפי הבחירה, חשיפת עיצוב, העתקה מחיבור אחר, ורשימת האובייקטים
import { services } from '../ctx/services.js'
import { DESIGN_ICONS } from '../ui/designicons.js'
import { def } from './registry.js'
import { updateStyle } from './stylelook.js'

def('style_update', 'עדכון הסגנון לפי הבחירה', 'סגנונות', () => updateStyle(), {
  icon: DESIGN_ICONS.update,
  short: 'עדכון סגנון',
  desc: 'העיצוב שנתתם לפסקה ולטקסט שלה עובר לסגנון, וכל הפסקאות באותו סגנון משתנות'
})
def(
  'styles_organizer',
  'העתקת סגנונות מחיבור אחר…',
  'סגנונות',
  () => {
    import('../ui/dialogs/organizer.js').then(m => m.organizerDialog())
  },
  {
    icon: DESIGN_ICONS.organizer,
    short: 'העתקת סגנונות',
    desc: 'סגנונות שלמים מחיבור פתוח, או מקובץ רושם או Word בלי לפתוח אותו'
  }
)
def('format_reveal', 'חשיפת עיצוב', 'סגנונות', () => services.ui.sidePane('properties'), {
  key: 'Shift-F1',
  icon: DESIGN_ICONS.reveal,
  desc: 'מה בעיצוב הטקסט בא מהסגנון ומה נקבע ישירות, עם אפשרות להסיר כל פרט לבדו'
})
def('select_objects', 'רשימת האובייקטים (תמונות, צורות וטבלאות)', 'עריכה', () => services.ui.sidePane('objects'), {
  short: 'רשימת אובייקטים',
  icon: DESIGN_ICONS.objects,
  desc: 'כל התמונות, הצורות והטבלאות שבחיבור לפי הסדר. לחיצה עוברת לאובייקט ובוחרת אותו'
})
