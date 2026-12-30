// @ts-check
// כלי הקלדה: סמלים ותווים מיוחדים, תיקון אוטומטי, קטעים מוכנים, מצב דריסה וחזרה על הפעולה האחרונה.
import { TextSelection } from 'prosemirror-state'
import { services } from '../ctx/services.js'
import { overtypeOn, setOvertype } from '../editor/typing/overtype.js'
import { toggleUnicode } from '../editor/typing/unicode.js'
import { V, def } from './registry.js'
import { remember, repeatLast } from './repeat.js'

const refuse = message => {
  services.toast(message)
  return false
}

// ----- סמלים -----
/** מוסיף טקסט במקום הסמן, בעיצוב שבו כותבים @param {string} text */
export function insertText(text) {
  const v = V()
  if (!v?.editable) return false
  if (!(v.state.selection instanceof TextSelection)) return refuse('יש להציב את הסמן בתוך טקסט.')
  remember(() => insertText(text))
  v.dispatch(v.state.tr.insertText(text).scrollIntoView())
  return true
}

const openSymbols = (group = '') => import('../ui/symbols/dialog.js').then(m => m.symbolDialog(group))
def('symbol', 'סמל…', 'הוספה', () => openSymbols(), {
  icon: '<span class="sym-ic">Ω</span>',
  desc: 'סימנים, מטבעות, חצים, שברים, ניקוד ואותיות זרות. חיפוש לפי שם או קוד'
})
for (const [id, char, name, key, icon, desc] of [
  [
    'nbsp',
    '\u00a0',
    'רווח קשיח',
    'Mod-Shift-Space',
    '␣',
    'רווח שלא נשבר: שתי המילים נשארות תמיד באותה שורה (למשל "ר׳ יוסף")'
  ],
  ['nb_hyphen', '\u2011', 'מקף קשיח', 'Mod-Shift--', '-°', 'מקף שהשורה לא נשברת אחריו'],
  ['soft_hyphen', '\u00ad', 'מקף אופציונלי', null, '¬', 'מקום שמותר לשבור בו מילה ארוכה: המקף נראה רק בסוף שורה'],
  ['en_dash', '–', 'קו אמצעי', null, '–', 'ארוך ממקף: בין מספרים ובין חלקי משפט'],
  ['em_dash', '—', 'קו ארוך', null, '—', 'כמו רוחב של אות'],
  ['ellipsis', '…', 'שלוש נקודות', 'Mod-Alt-.', '…', '']
])
  def(
    /** @type {string} */ (id),
    /** @type {string} */ (name),
    'הוספה',
    () => insertText(/** @type {string} */ (char)),
    {
      key,
      icon: '<span class="sym-ic">' + icon + '</span>',
      desc
    }
  )
def(
  'unicode_toggle',
  'החלפה בין תו לקוד יוניקוד',
  'הוספה',
  () => toggleUnicode(V()) || refuse('יש להציב את הסמן אחרי תו, או אחרי קוד כמו 05D0.'),
  { key: 'Alt-x', icon: '<span class="sym-ic">U+</span>', desc: 'הקוד שלפני הסמן הופך לתו, ותו הופך לקוד שלו' }
)

// ----- תיקון אוטומטי -----
def(
  'autocorrect',
  'תיקון אוטומטי…',
  'יישום',
  () => import('../ui/dialogs/autocorrect.js').then(m => m.autoCorrectDialog()),
  {
    icon: '<span class="sym-ic">א✓</span>',
    desc: 'החלפת טקסט בזמן ההקלדה, שברים, קווים, קישורים ומירכאות'
  }
)

// ----- קטעים מוכנים -----
const blocksUi = () => import('../ui/dialogs/autotext.js')
def('autotext', 'קטעים מוכנים…', 'הוספה', () => blocksUi().then(m => m.blocksDialog()), {
  icon: '<span class="sym-ic">❐</span>',
  desc: 'קטעים מעוצבים ששמרתם, להוספה במקום הסמן'
})
def('autotext_save', 'שמירת הבחירה כקטע מוכן…', 'הוספה', () => blocksUi().then(m => m.saveBlockDialog()), {
  key: 'Alt-F3',
  icon: '<span class="sym-ic">❐+</span>',
  short: 'שמירה כקטע מוכן',
  desc: 'הטקסט המסומן נשמר בשם, עם העיצוב, הטבלאות וההערות'
})
def('autotext_expand', 'הוספת קטע מוכן לפי השם שהוקלד', 'הוספה', () => blocksUi().then(m => m.expandBlock()), {
  key: 'F3',
  icon: '<span class="sym-ic">❐↵</span>',
  short: 'הוספה לפי שם',
  desc: 'מקלידים את שם הקטע ולוחצים F3: השם מתחלף בקטע'
})

// ----- חזרה ודריסה -----
def(
  'repeat_last',
  'חזרה על הפעולה האחרונה',
  'עריכה',
  () => repeatLast() || refuse('אין עדיין פעולה לחזור עליה. עצבו טקסט או הוסיפו משהו, ואז לחצו F4 במקום אחר.'),
  { key: 'F4', icon: '<span class="sym-ic">↻</span>', desc: 'העיצוב או ההוספה האחרונים חלים שוב על הטקסט שמסומן עכשיו' }
)
def(
  'overtype',
  'מצב דריסה',
  'עריכה',
  () => {
    setOvertype(!overtypeOn())
    return true
  },
  {
    icon: '<span class="sym-ic">אב̶</span>',
    active: overtypeOn,
    desc: 'מה שמקלידים מחליף את הטקסט שאחרי הסמן במקום להידחק לפניו'
  }
)
