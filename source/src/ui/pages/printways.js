// "דרכים להדפסה": חלון ההדפסה של הדפדפן (הרגיל), PDF בתוך רושם, תצוגה מקדימה וקובץ Word – למי שהדרך הרגילה לא עובדת
// אצלו. הבחירה חלה על ההדפסה הזאת, או על כולן (prefs.printVia)
import { el } from '../../util.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { disk } from '../../io/disk.js'
import { runCommand } from '../../commands.js'
import { dialog } from '../dom.js'
import { chk } from '../dialogs/controls.js'
import { printVia } from './pdfprint.js'

export function printWays() {
  const now = userPrefs.prefs.printVia === 'pdf' && disk.on ? 'pdf' : 'browser'
  let keep = false
  const direct = via => () => {
    if (keep) {
      userPrefs.prefs.printVia = via
      userPrefs.savePrefs()
    }
    printVia(via)
    services.ui.print()
  }
  const ways = [
    ['browser', 'חלון ההדפסה של הדפדפן', 'פשוט ומהיר. שם אפשר גם לבחור "שמירה כ־PDF".', direct('browser')],
    [
      'pdf',
      'PDF בתוך רושם',
      disk.on
        ? 'רושם מכין קובץ PDF ומציג אותו, ומשם מדפיסים או שומרים. כדאי לנסות כשהעיצוב לא יוצא נכון.'
        : 'פועל רק בתוכנה המותקנת.',
      disk.on ? direct('pdf') : null
    ],
    ['preview', 'תצוגה מקדימה', 'רואים את העמודים לפני ההדפסה.', () => runCommand('print_preview')],
    ['word', 'דרך Word', 'שומרים קובץ Word ומדפיסים ממנו. צורת הדף התורנית לא עוברת.', () => runCommand('export_docx')]
  ]
  const d = dialog({
    title: 'דרכים להדפסה',
    size: 'mid',
    body: el(
      'div',
      { class: 'print-ways' },
      ...ways.map(([id, name, about, run]) =>
        el(
          'button',
          {
            type: 'button',
            class: 'lw-card' + (id === now ? ' on' : ''),
            'data-way': id,
            disabled: !run,
            onclick: () => {
              d.close(null)
              run()
            }
          },
          el('b', {}, name + (id === now ? ' (הרגילה אצלך)' : '')),
          el('span', {}, about)
        )
      ),
      chk(false, v => (keep = v), 'להדפיס תמיד בדרך שאבחר עכשיו (דפדפן או PDF)')
    ),
    buttons: [{ label: 'סגירה' }]
  })
  return d
}
