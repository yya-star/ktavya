// אשף "מוכן להדפסה" – בוחרים למה מדפיסים, רושם בודק ומתקן, ואז פותח את ההפקה המתאימה
import { userPrefs } from '../../ctx/prefs.js'
import { plPrintPages } from './printlayout.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { el } from '../../util.js'
import { dialog } from '../dom.js'
import { preflightDialog } from './preflight.js'

export const PURPOSES = [
  {
    id: 'home',
    icon: '🖨',
    name: 'מדפסת בבית או במשרד',
    desc: 'הדפסה רגילה על דפי A4 או בגודל העמוד.',
    run: () => services.ui.print()
  },
  {
    id: 'press',
    icon: '🏭',
    name: 'בית דפוס או מכון העתקות',
    desc: 'קובץ PDF בגודל העמוד המדויק, עם גלישה וסימני חיתוך.',
    book: true,
    run: () => import('./press.js').then(m => m.PressDialog.open())
  },
  {
    id: 'screen',
    icon: '📧',
    name: 'PDF לשליחה ולקריאה במסך',
    desc: 'בתוכנה המותקנת: בתצוגה המקדימה – "שמירה כ־PDF". אחרת – בחלון ההדפסה "שמירה כ־PDF".',
    run: () => services.ui.print()
  },
  {
    id: 'fit',
    icon: '📏',
    name: 'קודם להתאים למספר עמודים',
    desc: 'לפני ההדפסה: הכתב יותאם כך שהחיבור ייכנס במספר העמודים שתבחרו.',
    book: true,
    run: () => import('./fitpages.js').then(m => m.fitPagesDialog())
  }
]

export function printReadyWizard() {
  if (!docState.meta) return
  const leaflet = !!docState.meta.leaflet
  const list = PURPOSES.filter(p => !(leaflet && p.book))
  let choice = list[0].id
  const cards = el('div', { class: 'pr-cards', role: 'radiogroup' })
  for (const p of list) {
    const card = el(
      'button',
      {
        class: 'pr-card' + (p.id === choice ? ' on' : ''),
        role: 'radio',
        'aria-checked': String(p.id === choice),
        'data-id': p.id,
        onclick: () => {
          choice = p.id
          for (const c of cards.children) {
            const on = c.dataset.id === choice
            c.classList.toggle('on', on)
            c.setAttribute('aria-checked', String(on))
          }
        },
        ondblclick: () => go(d.close)
      },
      el('span', { class: 'pr-ico' }, p.icon),
      el('b', {}, p.name),
      el('span', { class: 'pr-desc' }, p.desc)
    )
    cards.append(card)
  }
  const go = close => {
    close(true)
    const p = PURPOSES.find(x => x.id === choice)
    if (p.id === 'fit' || (userPrefs.prefs.uxPrint !== false && p.id === 'press' && plPrintPages())) {
      p.run()
      return
    }
    preflightDialog({
      book: p.id === 'press',
      title: 'מוכן להדפסה · בדיקה',
      intro: el(
        'p',
        { class: 'pr-intro' },
        'לפני ' + p.name + ': אלה הדברים שכדאי לתקן. אפשר לתקן בלחיצה, או להמשיך בכל זאת.'
      ),
      buttons: [
        {
          label: 'המשך: ' + p.name,
          cls: 'pri',
          click: () => {
            setTimeout(() => p.run(), 50)
          }
        }
      ]
    })
  }
  const d = dialog({
    title: 'מוכן להדפסה',
    body: el('div', { class: 'pr' }, el('p', {}, 'למה מדפיסים?'), cards),
    buttons: [{ label: 'המשך', cls: 'pri', close: false, click: close => go(close) }, { label: 'ביטול' }]
  })
  return d
}
