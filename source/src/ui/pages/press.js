// הפקה לדפוס: PDF בגודל העמוד המדויק, עם גלישה וסימני חיתוך לבית הדפוס.
// ההדפסה עוברת דרך חלון ההדפסה של Windows / הדפדפן: בוחרים "שמירה כ־PDF" או "Microsoft Print to PDF".
// הגופנים מוטמעים בקובץ ה־PDF אוטומטית.
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { dialog } from '../dom.js'

export class PressDialog {
  static open() {
    const P = docState.meta.layout.page,
      pr = userPrefs.prefs.press || (userPrefs.prefs.press = { bleed: 3, marks: true })
    const n = services.pv.state.result?.pages.length || 0
    const num = (v, min, max, step = 1) =>
      el('input', { type: 'number', class: 'inp', value: v, min, max, step, style: { width: '70px' } })
    const bleed = num(pr.bleed ?? 3, 0, 10, 0.5),
      marks = el('input', { type: 'checkbox', checked: pr.marks ? true : null })
    const from = num(1, 1, n || 9999),
      to = num('', 1, n || 9999)
    to.placeholder = 'הסוף'
    const rangeError = el('p', { class: 'range-error', role: 'alert', hidden: true })
    const body = el(
      'div',
      { style: { lineHeight: 1.7 } },
      el(
        'div',
        { class: 'hint' },
        `גודל העמוד: ${P.w}×${P.h} מ״מ. ה־PDF נוצר מאותו עימוד שבתצוגת העמודים, והגופנים מוטמעים בו.`
      ),
      el(
        'label',
        { style: { display: 'block', marginTop: '8px' } },
        'גלישה (bleed) במ״מ: ',
        bleed,
        el('span', { class: 'hint' }, '  בדרך כלל 3 מ״מ; 0 = בלי')
      ),
      el('label', { style: { display: 'block' } }, marks, ' סימני חיתוך ופרטי עמוד בשוליים'),
      el('label', { style: { display: 'block' } }, 'עמודים: מ־', from, ' עד ', to),
      rangeError,
      el(
        'div',
        { class: 'hint', style: { marginTop: '10px' } },
        'בחלון ההדפסה שייפתח: יעד "שמירה כ־PDF" (או Microsoft Print to PDF), שוליים "ללא", קנה מידה 100%, ולסמן "גרפיקת רקע".'
      )
    )
    dialog({
      title: 'הפקה לדפוס (PDF)',
      size: 'small',
      body,
      buttons: [
        {
          label: 'יצירת PDF',
          cls: 'pri',
          click: () => {
            if (
              !bleed.checkValidity() ||
              !from.checkValidity() ||
              !to.checkValidity() ||
              (to.value && +to.value < (+from.value || 1))
            ) {
              rangeError.hidden = false
              rangeError.textContent = 'יש לבחור טווח עמודים בסדר עולה וגלישה בין 0 ל־10 מ״מ.'
              return false
            }
            pr.bleed = Math.max(0, +bleed.value || 0)
            pr.marks = marks.checked
            userPrefs.savePrefs?.()
            services.pv.print({ bleed: pr.bleed, marks: pr.marks, from: +from.value || 1, to: +to.value || 0 })
          }
        },
        { label: 'ביטול' }
      ]
    })
  }
}
