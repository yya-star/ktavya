// @ts-check
// "הגנה בסיסמה": הלשונית זוכרת את המפתח (tab.lock) כל עוד היא פתוחה, והקובץ מוצפן בכל שמירה (io/filelock.js).
// בטיוטה נרשם רק שהקובץ מוגן (tab.locked), ולכן אחרי הפעלה מחדש הסיסמה נשאלת לפני השמירה הבאה – קובץ מוגן לא נכתב
// בלי הצפנה בלי שהמשתמש ביקש. הטיוטות והגרסאות שבמחשב אינן מוצפנות, וכך סיסמה שנשכחה לא מוחקת את העבודה.
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { el } from '../../util.js'
import { dialog, toast } from '../../ui/dom.js'
import { row } from '../../ui/dialogs/controls.js'
import { canLock, lockedFile, makeLock, openLocked, openWithLock } from '../filelock.js'
import { markChanged } from './drafts.js'

const field = () => el('input', { type: 'password', autocomplete: 'off', dir: 'auto' })

/** בקשת סיסמה לקובץ מוצפן. ‎null – המשתמש ויתר
 * @param {any} box @param {string} name @returns {Promise<{ text: string, lock: import('../filelock.js').Lock } | null>} */
export function askPassword(box, name) {
  return new Promise(res => {
    const input = field(),
      status = el('p', { class: 'hint', role: 'alert' })
    /** @type {any} */
    let result = null
    const attempt = async () => {
      if (!input.value) return false
      status.textContent = 'בודק…'
      try {
        result = await openLocked(box, input.value)
      } catch (e) {
        status.textContent = 'לא ניתן לפתוח את הקובץ: ' + /** @type {Error} */ (e).message
        return false
      }
      if (result) return true
      status.textContent = 'הסיסמה שגויה. נסו שוב (שימו לב לשפת המקלדת ולאותיות גדולות).'
      input.select()
      return false
    }
    const d = dialog({
      title: 'קובץ מוגן בסיסמה',
      size: 'small',
      focus: input,
      body: el(
        'div',
        {},
        el('p', { translate: 'no' }, name),
        el('div', { class: 'frm' }, ...row('סיסמה', input)),
        status
      ),
      buttons: [{ label: 'פתיחה', cls: 'pri', click: attempt }, { label: 'ביטול' }],
      onClose: () => res(result)
    })
    input.addEventListener('keydown', async e => {
      if (e.key !== 'Enter') return
      e.preventDefault()
      if (await attempt()) d.close(true)
    })
  })
}

/** התוכן של קובץ ‎.ktav: כמו שהוא, או אחרי סיסמה. ‎null – המשתמש ויתר @param {string} text @param {string} name */
export async function unlockFile(text, name) {
  const box = lockedFile(text)
  return box ? askPassword(box, name) : { text, lock: null }
}

/** התוכן הגלוי של קובץ מוצפן בעזרת המפתח שבלשונית, לשמירה בהיסטוריה; ‎null – אי אפשר @param {string} text @param {any} lock */
export async function plainOf(text, lock) {
  const box = lockedFile(text)
  if (!box) return text
  return lock ? openWithLock(box, lock).catch(() => null) : null
}

/** לפני שמירה של לשונית ששוחזרה: הסיסמה של הקובץ שלה @param {any} tab */
export async function restoreLock(tab) {
  const text = await tab.handle
    ?.getFile()
    .then(f => f.text())
    .catch(() => null)
  const box = text && lockedFile(text)
  if (!box) {
    // הקובץ לא נמצא או כבר אינו מוצפן: קובעים סיסמה חדשה, או מסירים את ההגנה
    await passwordDialog(tab)
    return !tab.locked || !!tab.lock
  }
  const opened = await askPassword(box, tab.fileName || tab.meta.title)
  if (opened) tab.lock = opened.lock
  return !!opened
}

function protect(tab, lock) {
  tab.lock = lock
  tab.locked = !!lock
  markChanged(tab)
  events.emit('tabs')
  if (lock) events.emit('password-set', tab) // עותקים קודמים בתיקייה (ui/folderbackup.js)
}

/** קביעת סיסמה, החלפה או הסרה @param {any} [tab] @returns {Promise<void>} */
export function passwordDialog(tab = docState.tab) {
  if (tab.meta.word) {
    toast('הגנה בסיסמה אפשרית רק בקובץ רושם. ב־Word: קובץ › מידע › הגנה על מסמך.')
    return Promise.resolve()
  }
  if (!canLock()) {
    toast('הדפדפן הזה לא יודע להצפין קבצים')
    return Promise.resolve()
  }
  return new Promise(done => {
    const first = field(),
      again = field(),
      status = el('p', { class: 'hint', role: 'alert' })
    const save = [{ label: 'שמירה', run: () => services.file.save() }]
    dialog({
      title: 'הגנה בסיסמה',
      size: 'small',
      focus: first,
      body: el(
        'div',
        {},
        el(
          'p',
          {},
          tab.locked ? 'הקובץ מוגן בסיסמה. אפשר להחליף אותה או להסיר את ההגנה.' : 'הקובץ יוצפן, וייפתח רק עם הסיסמה.'
        ),
        el('div', { class: 'frm' }, ...row('סיסמה', first), ...row('שוב', again)),
        status,
        el(
          'p',
          { class: 'hint' },
          'אין דרך לשחזר סיסמה שנשכחה – כדאי לרשום אותה. מוצפן רק קובץ רושם עצמו: הטיוטות והגרסאות שבמחשב הזה, וקבצים שמייצאים (Word, PDF), נשארים בלי סיסמה.'
        )
      ),
      buttons: [
        {
          label: tab.locked ? 'החלפת הסיסמה' : 'הגנה',
          cls: 'pri',
          click: async () => {
            const problem =
              first.value.length < 4 ? 'לפחות 4 תווים' : first.value !== again.value ? 'הסיסמאות אינן זהות' : ''
            status.textContent = problem
            if (problem) return false
            status.textContent = 'מכין…'
            protect(tab, await makeLock(first.value))
            toast('הקובץ יוצפן בשמירה הבאה', save, 9000)
          }
        },
        ...(tab.locked
          ? [
              {
                label: 'הסרת ההגנה',
                click: () => {
                  protect(tab, null)
                  toast('הקובץ יישמר בלי סיסמה בשמירה הבאה', save, 9000)
                }
              }
            ]
          : []),
        { label: 'ביטול' }
      ],
      onClose: () => done()
    })
  })
}
