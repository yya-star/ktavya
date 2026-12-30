// @ts-check
// תצוגה: זום, מסך מלא, מצב קריאה, מעבר בין אזורי החלון ורשימת הביטולים
import { userPrefs } from '../ctx/prefs.js'
import { services } from '../ctx/services.js'
import { cyclePanes } from '../ui/view/panes.js'
import { undoMenu } from '../ui/view/undomenu.js'
import { VIEW_ICONS } from '../ui/view/icons.js'
import { def } from './registry.js'

// ---------- זום ----------
const fits = mode => () => userPrefs.prefs.view !== 'pages' && userPrefs.prefs.zoomFit === mode
def('zoom_dialog', 'גודל התצוגה…', 'תצוגה', () => import('../ui/view/zoomdlg.js').then(m => m.zoomDialog()), {
  icon: VIEW_ICONS.zoom,
  short: 'זום',
  desc: 'בחירת אחוז, או התאמה לרוחב העמוד, לרוחב הטקסט, לעמוד שלם או לכמה עמודים'
})
def('zoom_100', 'תצוגה ב־100%', 'תצוגה', () => services.ui.zoomTo(1), { icon: VIEW_ICONS.full, short: '100%' })
def('zoom_page', 'עמוד אחד שלם', 'תצוגה', () => services.ui.zoomFit('page'), {
  icon: VIEW_ICONS.page,
  short: 'עמוד אחד',
  active: fits('page'),
  desc: 'כל העמוד נכנס במסך'
})
def('zoom_many', 'כמה עמודים יחד', 'תצוגה', () => services.ui.manyPages(), {
  icon: VIEW_ICONS.pages,
  short: 'מספר עמודים',
  desc: 'עמודים שלמים זה לצד זה, בתצוגת העמודים'
})
def('zoom_width', 'רוחב העמוד', 'תצוגה', () => services.ui.zoomFit('width'), {
  icon: VIEW_ICONS.width,
  active: fits('width'),
  desc: 'העמוד תופס את כל רוחב החלון, וממשיך כך כשהחלון משתנה'
})
def('zoom_text', 'רוחב הטקסט', 'תצוגה', () => services.ui.zoomFit('text'), {
  active: fits('text'),
  desc: 'הטקסט תופס את כל רוחב החלון, בלי השוליים'
})

// ---------- מסך מלא וקריאה ----------
def('full_screen', 'מסך מלא', 'תצוגה', () => import('../ui/view/fullscreen.js').then(m => m.toggleFullScreen()), {
  icon: VIEW_ICONS.screen,
  active: () => !!document.fullscreenElement,
  desc: 'בלי הסרגלים ובלי מסגרת הדפדפן. Esc מחזיר'
})
def('read_mode', 'מצב קריאה', 'תצוגה', () => import('../ui/view/readmode.js').then(m => m.enterReading()), {
  icon: VIEW_ICONS.book,
  desc: 'רק העמודים על המסך; מדפדפים בחצים או בלחיצה, ו־Esc מחזיר לעריכה'
})

// ---------- אזורי החלון וביטול ----------
def('next_pane', 'מעבר לאזור הבא בחלון', 'תצוגה', () => cyclePanes(1), {
  key: 'Shift-F6',
  desc: 'הטקסט, החלונית הימנית, העימוד, שורת המצב והסרגל, זה אחר זה'
})
def('undo_list', 'ביטול כמה פעולות יחד…', 'עריכה', () => undoMenu(undoAnchor()), {
  short: 'רשימת הביטולים',
  desc: 'רשימה של הפעולות האחרונות; בחירה בפעולה מבטלת אותה ואת כל מה שאחריה'
})
const undoAnchor = () => {
  const arrow = document.querySelector('.qa-split > .qa-more')
  return arrow instanceof HTMLElement ? arrow : { x: innerWidth / 2, y: 60 }
}
