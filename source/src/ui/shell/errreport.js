// דוח תקלות – רשימת השגיאות האחרונות, להעתקה ושליחה (בלי תוכן החיבורים)
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { el } from '../../util.js'
import { dialog, toast } from '../dom.js'
import { APP_VERSION } from './titlebar.js'

export function installErrorLog() {
  window.addEventListener('error', e => {
    if (e.error || e.message) services.logError(e.error || e.message, 'window')
  })
  window.addEventListener('unhandledrejection', e => services.logError(e.reason, 'promise'))
}

export function errorReport() {
  const p = userPrefs.prefs || {}
  const head = `כתביא ${APP_VERSION} · ${navigator.userAgent}\nתצוגה: ${p.view} · חלון הכתיבה: ${docState.meta?.word ? 'מסמך Word' : p.writeLayout} · לשוניות: ${docState.tabs.length}`
  const list = services.errors.length
    ? services.errors.map(x => `[${x.t.slice(11, 19)}] ${x.where}: ${x.msg}\n${x.stack}`).join('\n\n')
    : 'לא נרשמו תקלות מאז שהתוכנה נפתחה.'
  const text = head + '\n\n' + list
  dialog({
    title: 'דוח תקלות',
    size: 'mid',
    body: el(
      'div',
      {},
      el('p', { class: 'hint' }, 'אפשר להעתיק את הדוח ולשלוח אותו. הדוח כולל רק הודעות שגיאה, בלי תוכן החיבורים.'),
      el('textarea', { readonly: true, dir: 'ltr', style: { width: '100%', height: '260px', fontSize: '12px' } }, text)
    ),
    buttons: [
      {
        label: 'העתקה',
        cls: 'pri',
        click: async () => {
          try {
            await navigator.clipboard.writeText(text)
            toast('הדוח הועתק')
          } catch {
            toast('ההעתקה נכשלה – אפשר לסמן ולהעתיק ידנית')
          }
          return false
        }
      },
      { label: 'סגירה' }
    ]
  })
}
