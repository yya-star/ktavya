// @ts-check
// "שמירה בסוג אחר": בחירת סוג הקובץ, ומשם לשמירה או לייצוא הקיימים. ייצוא PDF – בתוכנה המותקנת הקובץ נוצר ונשמר ברושם;
// בדפדפן הוא נשמר מחלון ההדפסה, עם הסבר לפניו.
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { disk } from '../../io/disk.js'
import { exportAs } from '../../io/fileops/export.js'
import { el } from '../../util.js'
import { dialog } from '../dom.js'
import { cmdIcon } from '../icons.js'
import { commands } from '../../commands.js'
import { printVia } from '../pages/pdfprint.js'
import { chk } from './controls.js'

export function exportPdf() {
  if (disk.on) {
    printVia('pdf')
    return services.ui.print()
  }
  if (userPrefs.prefs.pdfHint === false) return services.ui.print()
  let again = true
  dialog({
    title: 'ייצוא PDF',
    size: 'small',
    body: el(
      'div',
      { style: { lineHeight: 1.6 } },
      el('p', {}, 'עכשיו ייפתח חלון ההדפסה. ברשימת המדפסות (״יעד״) בחרו ״שמירה כ־PDF״, ולחצו ״שמירה״.'),
      el('p', { class: 'hint' }, 'שם גם כדאי לסמן ״גרפיקת רקע״, כדי שצבעי הרקע יופיעו בקובץ.'),
      chk(true, v => (again = v), 'להציג את ההסבר גם בפעם הבאה')
    ),
    buttons: [
      {
        label: 'המשך',
        cls: 'pri',
        click: () => {
          userPrefs.prefs.pdfHint = again
          userPrefs.savePrefs()
          setTimeout(() => services.ui.print(), 50)
        }
      },
      { label: 'ביטול' }
    ]
  })
}

export function saveTypeDialog() {
  const word = !!docState.meta.word,
    leaflet = !!docState.meta.leaflet
  /** @type {[string, string, string, string, () => any][]} סוג, אייקון, שם, הסבר, פעולה */
  const types = [
    word
      ? [
          'ktav',
          'save',
          'חיבור רושם (‎.ktav)',
          'המרה לחיבור רושם עם כל היכולות. קובץ ה־Word נשאר.',
          () => services.file.convertWord()
        ]
      : leaflet
        ? ['alon', 'save', 'עלון (‎.alon)', 'הקובץ המלא, להמשך עבודה ברושם.', () => services.file.saveAs()]
        : ['ktav', 'save', 'חיבור רושם (‎.ktav)', 'הקובץ המלא, להמשך עבודה ברושם.', () => services.file.saveAs()],
    word
      ? ['docx', 'export_docx', 'מסמך Word (‎.docx)', 'עותק של המסמך בשם או במקום אחר.', () => services.file.saveAs()]
      : [
          'docx',
          'export_docx',
          'מסמך Word (‎.docx)',
          'לעריכה ב־Word, עם הערות השוליים. שם גם תבנית (‎.dotx).',
          () => exportAs('docx', { pick: true })
        ],
    ['pdf', 'export_pdf', 'PDF', 'העמודים כמו שיודפסו, לקריאה ולשליחה.', exportPdf],
    [
      'rtf',
      'export_rtf',
      'טקסט מעוצב (‎.rtf)',
      'נפתח גם בתוכנות ישנות. בלי עימוד הספר.',
      () => exportAs('rtf', { pick: true })
    ],
    ['txt', 'export_txt', 'טקסט פשוט (‎.txt)', 'המילים בלבד, בלי עיצוב.', () => exportAs('txt', { pick: true })],
    [
      'html',
      'export_html',
      'דף אינטרנט (‎.html)',
      'לקריאה בדפדפן, עם קישורים להערות.',
      () => exportAs('html', { pick: true })
    ]
  ]
  const d = dialog({
    title: 'שמירה בסוג אחר',
    size: 'mid',
    body: el(
      'div',
      { class: 'print-ways save-types' },
      types.map(([id, icon, name, about, run]) =>
        el(
          'button',
          {
            type: 'button',
            class: 'lw-card',
            'data-type': id,
            onclick: () => {
              d.close(null)
              run()
            }
          },
          el('span', { class: 'st-ic', html: cmdIcon(commands.get(icon)) }),
          el('b', {}, name),
          el('span', {}, about)
        )
      )
    ),
    buttons: [{ label: 'ביטול' }]
  })
}
