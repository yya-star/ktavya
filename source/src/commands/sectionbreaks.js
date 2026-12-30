// "מעברים", כמו בלשונית הפריסה של Word: מקטע חדש בלחיצה אחת, במקום הסמן. המקטע החדש ממשיך את הדף, הטורים והמספור של
// המקטע שלפניו; שינוי שלהם – ב"מאפייני המקטע" או בהגדרת העמוד
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { PAGE_ICONS } from '../ui/pageicons.js'
import { insertBreak } from './breaks.js'
import { def } from './registry.js'
import { newSection } from './sectionscope.js'

const insert = start => () => {
  const { meta } = docState
  if (meta.word || meta.leaflet) {
    services.toast(
      meta.word
        ? 'במסמך Word במצב תאימות המקטעים נשמרים כמו שהם. להוספת מקטע – המרה לחיבור רושם'
        : 'בעלון אין מקטעים. כל עמוד בעלון נבנה ממסגרות.'
    )
    return false
  }
  return insertBreak('section_break', newSection(start))
}
for (const [id, name, start, icon, desc] of [
  ['section_next', 'העמוד הבא', 'page', PAGE_ICONS.next, 'מקטע חדש, שמתחיל בעמוד הבא'],
  ['section_cont', 'רציף', 'continuous', PAGE_ICONS.cont, 'מקטע חדש באותו עמוד, למשל למספר טורים אחר'],
  ['section_even', 'עמוד זוגי', 'even', PAGE_ICONS.even, 'מקטע חדש, שמתחיל בעמוד הזוגי הבא'],
  ['section_odd', 'עמוד אי־זוגי', 'odd', PAGE_ICONS.odd, 'מקטע חדש, שמתחיל בעמוד האי־זוגי הבא']
])
  def(id, 'מקטע חדש: ' + name, 'הוספה', insert(start), { icon, desc, short: name })
