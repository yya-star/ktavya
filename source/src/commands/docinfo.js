// @ts-check
// המסמך כקובץ, כמו "מידע" ב־Word: מאפיינים, שם המשתמש, בדיקה לפני שליחה וסימון כסופי
import { docState } from '../ctx/doc.js'
import { isFinal, setFinal } from '../editor/finaldoc.js'
import { closeNote } from '../editor/notes.js'
import { REVIEW_ICONS } from '../ui/reviewicons.js'
import { def } from './registry.js'

def(
  'doc_props',
  'מאפייני החיבור…',
  'קובץ',
  () => {
    import('../ui/dialogs/docprops.js').then(m => m.propsDialog())
    return true
  },
  {
    icon: REVIEW_ICONS.info,
    short: 'מאפיינים',
    desc: 'שם, מחבר, נושא ומילות מפתח, תאריכים וספירות. נשמרים גם בקובץ Word'
  }
)
def(
  'user_name',
  'שם המשתמש…',
  'יישום',
  () => {
    import('../ui/dialogs/docprops.js').then(m => m.userDialog())
    return true
  },
  { icon: REVIEW_ICONS.user, desc: 'השם וראשי התיבות שנרשמים בהערות מגיה ובמאפייני הקובץ' }
)
def(
  'doc_password',
  'הגנה בסיסמה…',
  'קובץ',
  () => {
    import('../io/fileops/filepassword.js').then(m => m.passwordDialog())
    return true
  },
  {
    icon: REVIEW_ICONS.password,
    active: () => !!docState.tab?.locked,
    desc: 'הצפנת קובץ רושם: הוא ייפתח רק עם הסיסמה'
  }
)
def(
  'doc_inspect',
  'בדיקת מסמך לפני שליחה…',
  'קובץ',
  () => {
    import('../ui/dialogs/inspect.js').then(m => m.inspectDialog())
    return true
  },
  {
    icon: REVIEW_ICONS.inspect,
    short: 'בדיקה לפני שליחה',
    desc: 'מוצא ומסיר הערות מגיה, טקסט מוסתר, בירורים ושמות, מהחיבור עצמו או מעותק'
  }
)
def(
  'doc_final',
  'סימון כסופי',
  'קובץ',
  () => {
    if (docState.activeInner) closeNote(docState.activeInner)
    setFinal(!isFinal())
    return true
  },
  {
    icon: REVIEW_ICONS.final,
    active: () => isFinal(),
    desc: 'המסמך נפתח לקריאה בלבד, עם אפשרות "עריכה בכל זאת". הסימון נשמר גם בקובץ Word'
  }
)
