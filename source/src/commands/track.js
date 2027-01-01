// @ts-check
// מעקב אחר שינויים (editor/track): הפעלה, תצוגה, מעבר בין שינויים, קבלה ודחייה
import { docState } from '../ctx/doc.js'
import { editorHooks } from '../ctx/editor.js'
import { events } from '../ctx/events.js'
import { services } from '../ctx/services.js'
import { userPrefs } from '../ctx/prefs.js'
import { canTrack, recording } from '../editor/track/dispatch.js'
import { DISPLAYS, display, setDisplay } from '../editor/track/display.js'
import { gotoChange, settleAll, settleHere } from '../editor/track/review.js'
import { TRACK_ICONS } from '../ui/trackicons.js'
import { def } from './registry.js'

const GROUP = 'סקירה'
/** פקודה של המעקב: לא בעלון, ולא בטיוטה ישנה של מסמך Word @param {() => any} run */
const tracking = run => () => {
  if (!canTrack()) {
    services.toast('כאן אין מעקב אחר שינויים. בטיוטה של מסמך Word מגרסה קודמת הוא יפעל אחרי שמירה ופתיחה מחדש')
    return true
  }
  run()
  return true
}

def(
  'track_changes',
  'מעקב אחר שינויים',
  GROUP,
  tracking(() => {
    const on = !recording()
    if (on) docState.meta.settings.track = true
    else delete docState.meta.settings.track
    editorHooks.metaChanged({ keepEditors: true })
    services.toast(on ? 'המעקב פועל: מה שתוסיפו ותמחקו יסומן. שינויי עיצוב אינם נרשמים' : 'המעקב כבוי')
  }),
  {
    key: 'Mod-Shift-y',
    icon: TRACK_ICONS.track,
    active: () => recording(),
    desc: 'רישום של כל הוספה ומחיקה, עם השם והשעה, כדי לקבל או לדחות אחר כך. שינויי עיצוב אינם נרשמים'
  }
)
def(
  'change_next',
  'השינוי הבא',
  GROUP,
  tracking(() => gotoChange(1)),
  { short: 'הבא', icon: TRACK_ICONS.next }
)
def(
  'change_prev',
  'השינוי הקודם',
  GROUP,
  tracking(() => gotoChange(-1)),
  { short: 'הקודם', icon: TRACK_ICONS.prev }
)
def(
  'change_accept',
  'קבלת השינוי',
  GROUP,
  tracking(() => settleHere(true)),
  {
    short: 'קבלה',
    icon: TRACK_ICONS.accept,
    desc: 'השינוי שבסמן מתקבל ועוברים לבא אחריו; כשיש בחירה – כל השינויים שבה'
  }
)
def(
  'change_reject',
  'דחיית השינוי',
  GROUP,
  tracking(() => settleHere(false)),
  {
    short: 'דחייה',
    icon: TRACK_ICONS.reject,
    desc: 'השינוי שבסמן מתבטל ועוברים לבא אחריו; כשיש בחירה – כל השינויים שבה'
  }
)
def(
  'change_accept_all',
  'קבלת כל השינויים',
  GROUP,
  tracking(() => settleAll(true)),
  { icon: TRACK_ICONS.accept }
)
def(
  'change_reject_all',
  'דחיית כל השינויים',
  GROUP,
  tracking(() => settleAll(false)),
  { icon: TRACK_ICONS.reject }
)
def('changes_pane', 'רשימת השינויים', GROUP, () => services.ui.sidePane('changes'), {
  icon: TRACK_ICONS.pane,
  desc: 'כל השינויים בחלונית הצד: מי, מתי ומה, עם קבלה ודחייה'
})

const ABOUT = {
  all: 'הוספות בקו תחתון, מחיקות בקו חוצה, וקו בשוליים ליד כל שינוי',
  final: 'המסמך כאילו כל השינויים התקבלו. הסימונים נשארים בקובץ',
  original: 'המסמך כאילו כל השינויים נדחו. הסימונים נשארים בקובץ'
}
for (const [id, name] of Object.entries(DISPLAYS))
  def(
    'track_view_' + id,
    'תצוגת שינויים: ' + name,
    GROUP,
    tracking(() => setDisplay(/** @type {any} */ (id))),
    {
      short: name,
      icon: TRACK_ICONS[id],
      active: () => display() === id,
      desc: ABOUT[id]
    }
  )
def(
  'track_print_final',
  'הדפסה בלי סימוני שינויים',
  GROUP,
  () => {
    userPrefs.prefs.trackPrint = userPrefs.prefs.trackPrint === 'final' ? 'view' : 'final'
    userPrefs.savePrefs()
    events.emit('ribbon')
    return true
  },
  {
    icon: TRACK_ICONS.print,
    active: () => userPrefs.prefs.trackPrint === 'final',
    desc: 'ההדפסה תמיד של הנוסח הסופי. כשזה כבוי, מודפס מה שמוצג'
  }
)
