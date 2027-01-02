// כותרת עליונה, כותרת תחתונה ומספר העמוד, כמו בלשונית ההוספה של Word: כותרות מוכנות, המקום של המספר, הסרה ושדות בטקסט
import { docState } from '../ctx/doc.js'
import { editorHooks } from '../ctx/editor.js'
import { services } from '../ctx/services.js'
import { applyLook, looksOf, numberPlace, placeNumber, removePart } from '../doc/headerlooks.js'
import { fieldNode } from '../doc/pagefield.js'
import { schema } from '../doc/schema.js'
import { PAGE_ICONS } from '../ui/pageicons.js'
import { V, def } from './registry.js'
import { canWrite, commit } from './transaction.js'

const HEADERS = 'כותרות העמוד',
  NUMBERS = 'מספר עמוד'
/** ברושם הכותרות הן של החיבור; בעלון כל עמוד בנוי ממסגרות */
const ready = () => {
  if (!docState.meta?.leaflet) return !!docState.meta
  services.toast('בעלון אין כותרות קבועות. אפשר להוסיף מסגרת טקסט לכל עמוד.')
  return false
}
/** @param {(P: any) => void} change */
function changePage(change) {
  if (!ready()) return false
  change(docState.meta.layout.page)
  editorHooks.metaChanged()
  return true
}
/** @param {'top' | 'bottom'} part @param {string} id */
export const useLook = (part, id) => {
  const look = looksOf(part).find(l => l.id === id)
  return !!look && changePage(P => applyLook(P, part, look))
}
/** במסמך Word הכותרות הן של הקובץ, ולהן חלון משלהן @param {'header' | 'footer'} part */
const wordHeads = part => {
  import('../ui/dialogs/wordheads.js').then(m => m.wordHeadsDialog(part))
  return true
}
/** במסמך Word: הכותרות של המקטע שבו הסמן @param {(m: typeof import('./wordheadtools.js')) => void} act */
const inWord = act => {
  import('./wordheadtools.js').then(act)
  return true
}
const dialogAt = focus => () => {
  if (!ready()) return false
  if (docState.meta.word) return wordHeads(focus.part === 'bottom' ? 'footer' : 'header')
  import('../ui/dialogs/headers.js').then(m => m.headersDialog(undefined, undefined, { focus }))
  return true
}

def('header_edit', 'עריכת הכותרת העליונה…', HEADERS, dialogAt({ part: 'top' }), { icon: PAGE_ICONS.header })
def('footer_edit', 'עריכת הכותרת התחתונה…', HEADERS, dialogAt({ part: 'bottom' }), { icon: PAGE_ICONS.footer })
const removeHead = (side, part) => () =>
  docState.meta?.word ? inWord(m => m.removeWordHead(part)) : changePage(P => removePart(P, side))
def('header_remove', 'הסרת הכותרת העליונה', HEADERS, removeHead('top', 'header'), { icon: PAGE_ICONS.headerOff })
def('footer_remove', 'הסרת הכותרת התחתונה', HEADERS, removeHead('bottom', 'footer'), { icon: PAGE_ICONS.headerOff })

// ---------- מספר עמוד ----------
const putNumber = place =>
  docState.meta?.word
    ? inWord(m => m.addWordNumber(place.startsWith('top') ? 'header' : 'footer'))
    : changePage(P => placeNumber(P, place))
for (const [id, place, name, icon] of [
  ['pagenum_top', 'top-center', 'למעלה, במרכז', PAGE_ICONS.numberTop],
  ['pagenum_top_outer', 'top-outer', 'למעלה, בצד החיצוני', PAGE_ICONS.numberTopOuter],
  ['pagenum_bottom', 'bottom-center', 'למטה, במרכז', PAGE_ICONS.numberBottom],
  ['pagenum_bottom_outer', 'bottom-outer', 'למטה, בצד החיצוני', PAGE_ICONS.numberBottomOuter],
  ['pagenum_bottom_inner', 'bottom-inner', 'למטה, בצד הפנימי', PAGE_ICONS.numberBottomInner]
])
  def(id, 'מספר עמוד: ' + name, NUMBERS, () => putNumber(place), {
    icon,
    active: () => !!docState.meta && numberPlace(docState.meta.layout.page) === place
  })
const removeNumbers = () =>
  docState.meta?.word ? inWord(m => m.removeWordNumbers()) : changePage(P => placeNumber(P, ''))
def('pagenum_remove', 'הסרת מספרי העמודים', NUMBERS, removeNumbers, { icon: PAGE_ICONS.numberOff })
def(
  'pagenum_format',
  'עיצוב מספרי עמודים…',
  NUMBERS,
  () => {
    if (docState.meta.word) {
      import('../ui/dialogs/wordsection.js').then(m => m.wordNumbersDialog())
      return true
    }
    if (!ready()) return false
    import('../ui/dialogs/pagenumber.js').then(m => m.pageNumberDialog())
    return true
  },
  {
    icon: PAGE_ICONS.number,
    desc: 'צורת המספר (א, 1, i, דף ועמוד), מספר ההתחלה, מספר הפרק, ומספור אחר במקטע'
  }
)

/** שדה בתוך הטקסט: מתמלא בעימוד, ומתעדכן כשהטקסט זז לעמוד אחר @param {(nodes: any) => any[]} make */
const insertField = make => () => {
  const v = V()
  if (!canWrite(v)) return false
  const { state } = v
  if (!state.selection.$from.parent.inlineContent) {
    services.toast('יש להציב את הסמן בתוך פסקה.')
    return false
  }
  return commit(v, state.tr.replaceWith(state.selection.from, state.selection.to, make(schema)))
}
def(
  'page_field',
  'מספר העמוד במקום הסמן',
  NUMBERS,
  insertField(() => [fieldNode('page')]),
  {
    icon: PAGE_ICONS.numberHere,
    short: 'במקום הסמן',
    desc: 'שדה בתוך הטקסט, שמציג את מספר העמוד שבו הוא נמצא'
  }
)
def(
  'page_of_field',
  '"עמוד X מתוך Y" במקום הסמן',
  NUMBERS,
  insertField(S => [S.text('עמוד '), fieldNode('page'), S.text(' מתוך '), fieldNode('pages')]),
  { icon: PAGE_ICONS.numberHere, desc: 'מספר העמוד ומספר העמודים בחיבור, בתוך הטקסט' }
)
