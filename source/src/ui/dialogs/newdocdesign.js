// @ts-check
// "קביעה כברירת מחדל" בלשונית העיצוב: מה מהעיצוב של החיבור הזה יהיה בכל מסמך רגיל חדש, והחזרה למקור
import { docState } from '../../ctx/doc.js'
import { clearNewDocDesign, newDocDesign, saveNewDocDesign } from '../../doc/newdocdesign.js'
import { normalStyle } from '../../doc/bodylook.js'
import { el } from '../../util.js'
import { dialog, toast } from '../dom.js'
import { hint, stop } from './actionForm.js'

const cm = mm => Math.round(mm) / 10

export function newDocDesignDialog() {
  const { meta } = docState,
    { page } = meta.layout,
    text = normalStyle(meta),
    saved = newDocDesign()
  const what = { styles: true, page: true, headers: true }
  const choice = (key, label, detail) =>
    el(
      'label',
      { class: 'chk-line nd-choice' },
      el('input', { type: 'checkbox', name: key, checked: true, onchange: e => (what[key] = e.target.checked) }),
      el('span', {}, el('b', {}, label), el('small', {}, detail))
    )
  const names = [
    (saved.styles || saved.font) && 'סגנונות',
    saved.page && 'גודל הדף והשוליים',
    saved.headers && 'כותרות עמוד'
  ].filter(Boolean)
  dialog({
    title: 'קביעה כברירת מחדל',
    size: 'small',
    body: el(
      'div',
      { class: 'nd-body' },
      el('p', {}, 'כל מסמך רגיל חדש ייפתח בעיצוב של החיבור הזה:'),
      choice('styles', 'הסגנונות', `הטקסט ${text.font}, ${text.size} נק׳, הכותרות, ההערות וסגנונות שיצרתם`),
      choice(
        'page',
        'גודל הדף והשוליים',
        `${cm(page.w)} × ${cm(page.h)} ס״מ, שוליים ${[page.top, page.bottom, page.inner, page.outer].map(cm).join(' / ')}`
      ),
      choice('headers', 'כותרת עליונה, תחתונה ומספר עמוד', 'התוכן, הגופן והמיקום שלהם'),
      hint(
        names.length
          ? 'עכשיו שמורים למסמכים חדשים: ' + names.join(', ') + '.'
          : 'מסמכים שכבר קיימים, ותבניות תורניות שבוחרים במסמך חדש, לא משתנים.'
      )
    ),
    buttons: [
      {
        label: 'קביעה',
        cls: 'pri',
        click: () => {
          if (!Object.values(what).some(Boolean)) return stop('יש לסמן לפחות דבר אחד')
          saveNewDocDesign(docState.meta, what)
          toast('מעכשיו כל מסמך רגיל חדש ייפתח בעיצוב הזה')
        }
      },
      names.length > 0 && {
        label: 'חזרה לעיצוב המקורי במסמכים חדשים',
        click: () => {
          clearNewDocDesign()
          toast('מסמכים חדשים ייפתחו שוב בעיצוב המקורי של רושם')
        }
      },
      { label: 'ביטול' }
    ].filter(Boolean)
  })
}
