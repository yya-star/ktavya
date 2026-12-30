// גזירה, העתקה והדבקה: הכפתור "הדבקה" והתפריט שלו, הדבקה מיוחדת, ברירת המחדל והיסטוריית ההעתקות
import { services } from '../ctx/services.js'
import { PasteFilters } from '../editor/paste.js'
import { dispatchPaste, hasContent, readClipboard } from '../editor/clipread.js'
import { V, def } from './registry.js'

/** התפריט שליד "הדבקה", בסרגל ובלחיצה ימנית */
export const PASTE_MENU = ['paste_keep', 'paste_match', 'paste_text', '-', 'paste_special', 'paste_default']

const canPaste = view => !!view && !view.isDestroyed && view.editable
const BLOCKED = 'הדפדפן לא נתן גישה ללוח. הדביקו עם Ctrl+V'

for (const [id, name, icon] of [
  ['cut', 'גזירה', '✂'],
  ['copy', 'העתקה', '⎘']
])
  def(
    id,
    name,
    'עריכה',
    () => {
      V().focus()
      return document.execCommand(id)
    },
    { icon }
  )

/** הדבקה מהלוח; mode – keep, match או text, ובלי – לפי ברירת המחדל */
async function paste(mode = null) {
  const view = V()
  if (!canPaste(view)) return false
  view.focus()
  const request = { mode }
  if (PasteFilters.withRequest(request, () => document.execCommand('paste'))) return true
  const data = await readClipboard()
  if (!canPaste(view)) return false
  if (!data) return services.toast(BLOCKED)
  if (!hasContent(data)) return services.toast('הלוח ריק')
  if (mode === 'text' && !data.text) return services.toast('אין בלוח טקסט')
  PasteFilters.withRequest(request, () => dispatchPaste(view, mode === 'text' ? { ...data, files: [] } : data))
  return true
}

async function pasteSpecial() {
  const view = V()
  if (!canPaste(view)) return false
  const [{ pasteSpecialDialog }, data] = await Promise.all([import('../ui/dialogs/pastespecial.js'), readClipboard()])
  if (!data) return services.toast(BLOCKED)
  if (!hasContent(data)) return services.toast('הלוח ריק')
  return pasteSpecialDialog(view, data)
}

def('paste', 'הדבקה', 'עריכה', () => paste(), { icon: '📋' })
def('paste_keep', 'הדבקה בשמירת עיצוב המקור', 'עריכה', () => paste('keep'), {
  short: 'שמירת עיצוב המקור',
  icon: '📋',
  desc: 'הדבקה עם הגופן, הגודל והצבעים של הטקסט שהועתק'
})
def('paste_match', 'הדבקה במיזוג עיצוב', 'עריכה', () => paste('match'), {
  short: 'מיזוג עיצוב',
  icon: '📋',
  desc: 'הדבקה בעיצוב של מקום ההדבקה; הדגשה, נטוי וקישורים נשארים'
})
def('paste_text', 'הדבקת טקסט בלבד', 'עריכה', () => paste('text'), {
  short: 'טקסט בלבד',
  icon: '📋',
  desc: 'הטקסט נכנס בעיצוב של מקום ההדבקה'
})
def('paste_special', 'הדבקה מיוחדת…', 'עריכה', pasteSpecial, {
  key: 'Mod-Alt-v',
  icon: '📋…',
  desc: 'בחירה בין מה שיש בלוח: טקסט מעוצב, טקסט רגיל או תמונה'
})
def(
  'paste_default',
  'קביעת ברירת המחדל להדבקה…',
  'עריכה',
  async () => (await import('../ui/dialogs/pastespecial.js')).pasteDefaultDialog(),
  { icon: '⚙', desc: 'איך נכנס טקסט שהועתק מתוכנה אחרת' }
)
def('clip_history', 'היסטוריית העתקות', 'עריכה', () => services.ui.sidePane('clips'), {
  icon: '📋',
  desc: 'עד 24 הקטעים האחרונים שהועתקו ברושם, להדבקה חוזרת'
})
