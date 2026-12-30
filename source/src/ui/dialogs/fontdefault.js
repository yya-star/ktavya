// @ts-check
// "קביעה כברירת מחדל" מתוך חלון הגופן: בחיבור הזה, או גם בכל מסמך חדש.
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { editorHooks } from '../../ctx/editor.js'
import { cleanLook, setDocumentFont } from '../../doc/defaultfont.js'
import { dialog, toast } from '../dom.js'
import { hint } from './actionForm.js'

/** @param {import('../../doc/defaultfont.js').FontLook} chosen @param {() => void} done סגירת חלון הגופן */
export function fontDefaultDialog(chosen, done) {
  const look = cleanLook(chosen),
    { meta } = docState
  // במסמך Word הסגנונות הם של הקובץ המקורי ונשמרים כמו שהם
  const here = !meta.word && !meta.leaflet
  const option = (value, label, on) =>
    el(
      'label',
      { class: 'chk-line' },
      el('input', { type: 'radio', name: 'font-default', value, checked: on || null }),
      el('span', {}, label)
    )
  const choices = el(
    'div',
    { class: 'font-default', role: 'radiogroup', 'aria-label': 'איפה לקבוע' },
    here ? option('doc', 'בחיבור הזה בלבד', true) : null,
    option('all', here ? 'בחיבור הזה ובכל מסמך חדש' : 'בכל מסמך חדש', !here)
  )
  const text = [look.font, look.size && look.size + ' נק׳', look.color && 'צבע ' + look.color]
    .filter(Boolean)
    .join(', ')
  dialog({
    title: 'קביעה כברירת מחדל',
    size: 'small',
    body: el(
      'div',
      {},
      el('p', {}, 'הגופן הרגיל יהיה: ', el('b', {}, text)),
      choices,
      hint('משתנה הסגנון הרגיל וסגנונות שנראים כמוהו. טקסט שקיבל גופן או גודל משלו לא משתנה.')
    ),
    buttons: [
      {
        label: 'אישור',
        cls: 'pri',
        click: () => {
          const all = /** @type {HTMLInputElement | null} */ (choices.querySelector('input:checked'))?.value === 'all'
          if (all) {
            userPrefs.prefs.newDocFont = look
            userPrefs.savePrefs()
          }
          if (here) {
            setDocumentFont(docState.meta, look)
            editorHooks.metaChanged()
          }
          done()
          toast(all ? 'זה הגופן הרגיל מעכשיו, גם במסמכים חדשים' : 'זה הגופן הרגיל בחיבור הזה (Ctrl+Z מבטל)')
        }
      },
      userPrefs.prefs.newDocFont && {
        label: 'חזרה לגופן המקורי במסמכים חדשים',
        click: () => {
          userPrefs.prefs.newDocFont = null
          userPrefs.savePrefs()
          toast('מסמכים חדשים ייפתחו שוב בגופן המקורי של רושם')
        }
      },
      { label: 'ביטול' }
    ].filter(Boolean)
  })
}
