// @ts-check
// הגהה: בדיקת האיות של הדפדפן (editor/spellcheck.js), שפת הטקסט המסומן (doc/textlang.js) והקראה (ui/shell/readaloud.js)
import { schema } from '../doc/schema.js'
import { services } from '../ctx/services.js'
import { TEXT_LANGS } from '../doc/textlang.js'
import { passNextMenu, setSpellcheck, spellOn } from '../editor/spellcheck.js'
import { windowHost } from '../ui/shell/windowframe.js'
import { REVIEW_ICONS } from '../ui/reviewicons.js'
import { V, def } from './registry.js'
import { canWrite, commit } from './transaction.js'
import { spansOf } from './textrange.js'

const MARKED =
  'מילים שגויות מסומנות בקו אדום. להצעות תיקון: לחיצה ימנית על המילה › "הצעות איות", או Shift+לחיצה ימנית. '
const IN_BROWSER = MARKED + 'אם אין סימון בעברית, צריך להפעיל עברית בבדיקת האיות שבהגדרות הדפדפן.'
// בחלון של רושם אין הגדרות דפדפן: המילונים הם של Windows
const IN_WINDOW =
  MARKED + 'אם אין סימון בעברית, צריך להוסיף עברית לשפות של Windows: הגדרות › זמן ושפה › שפה ואזור › הוספת שפה.'

def(
  'spellcheck',
  'בדיקת איות',
  'סקירה',
  () => {
    setSpellcheck(!spellOn())
    services.toast(spellOn() ? (windowHost ? IN_WINDOW : IN_BROWSER) : 'בדיקת האיות כבויה', [], spellOn() ? 9000 : 3000)
    return true
  },
  {
    icon: REVIEW_ICONS.spell,
    active: spellOn,
    desc: 'סימון שגיאות כתיב לפי המילון של הדפדפן. הצעות התיקון – בלחיצה ימנית על המילה'
  }
)
def(
  'spell_suggest',
  'הצעות איות',
  'סקירה',
  () => {
    if (!spellOn()) setSpellcheck(true)
    passNextMenu()
    services.toast('לחצו שוב לחיצה ימנית על המילה: ייפתח תפריט הדפדפן עם הצעות התיקון', [], 6000)
    return true
  },
  {
    icon: REVIEW_ICONS.spell,
    desc: 'הלחיצה הימנית הבאה פותחת את תפריט הדפדפן, ובו הצעות התיקון. אפשר גם Shift+לחיצה ימנית'
  }
)

/** הטקסט שהשפה תחול עליו: הבחירה, ובלי בחירה – כל הפסקה (או הביאור) */
function langSpans(state) {
  const { empty, $from } = state.selection
  if (!empty) return spansOf(state.selection)
  return $from.parent.inlineContent && $from.parent.content.size ? [[$from.start(), $from.end()]] : []
}
const type = schema.marks.lang
/** @param {string | null} code */
function setLang(code) {
  const view = V()
  if (!canWrite(view)) return false
  const spans = langSpans(view.state)
  if (!spans.length) {
    services.toast('אין כאן טקסט לקבוע לו שפה')
    return false
  }
  const { tr } = view.state
  for (const [from, to] of spans) {
    tr.removeMark(from, to, type)
    if (code) tr.addMark(from, to, type.create({ code }))
  }
  return commit(view, tr)
}
function langIs(state, code) {
  const { from, to, empty, $from } = state.selection
  const mark = type.isInSet(empty ? $from.marks() : state.doc.nodeAt(from)?.marks || [])
  return mark?.attrs.code === code && (empty || state.doc.rangeHasMark(from, to, type))
}
for (const [code, name] of TEXT_LANGS)
  def('lang_' + code, code === 'none' ? 'בלי בדיקת איות' : 'שפת הגהה: ' + name, 'סקירה', () => setLang(code), {
    short: name,
    icon: REVIEW_ICONS.language,
    active: state => langIs(state, code),
    desc: 'לטקסט המסומן, ובלי בחירה – לכל הפסקה. נשמר גם בקובץ Word'
  })
def('lang_clear', 'שפת הגהה: לפי הסגנון', 'סקירה', () => setLang(null), {
  short: 'לפי הסגנון',
  icon: REVIEW_ICONS.language
})

/** @param {string} fn */
const aloud = fn => () => {
  import('../ui/shell/readaloud.js').then(m => m[fn]())
  return true
}
def('read_aloud', 'הקראה בקול', 'סקירה', aloud('toggleReading'), {
  icon: REVIEW_ICONS.aloud,
  short: 'הקראה',
  desc: 'הקראת הטקסט המסומן, או מהסמן והלאה, בקול של המחשב'
})
def('read_aloud_stop', 'עצירת ההקראה', 'סקירה', aloud('stopReading'), { icon: REVIEW_ICONS.aloud })
