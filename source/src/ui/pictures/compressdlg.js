// @ts-check
// חלון "דחיסת תמונות": תמונה אחת או כל החיבור, הרזולוציה, ודיווח כמה נחסך.
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { ImageView } from '../../editor/imageview.js'
import { box, hint, row, sel, stop } from '../dialogs/actionForm.js'
import { chk } from '../dialogs/controls.js'
import { toast } from '../dom.js'
import { compressImages, rasterImages } from './compress.js'

const size = bytes => (bytes >= 1e6 ? (bytes / 1e6).toFixed(1) + ' מ״ב' : Math.max(1, Math.round(bytes / 1e3)) + ' ק״ב')

export function compressDialog() {
  const view = docState.view,
    all = rasterImages(view.state.doc)
  if (!all.length) return stop('אין בחיבור תמונות שאפשר לדחוס.')
  const chosen = ImageView.selected(view),
    one = all.filter(x => x.pos === chosen?.pos)
  let scope = one.length ? 'one' : 'all',
    dpi = 220,
    dropCrop = true
  const which = sel(
    [
      ['one', 'התמונה המסומנת בלבד'],
      ['all', `כל התמונות בחיבור (${all.length})`]
    ],
    scope,
    v => (scope = v)
  )
  if (!one.length) which.options[0].disabled = true
  const target = sel(
    [
      ['220', '220 – הדפסה'],
      ['150', '150 – הדפסה ביתית ומסך'],
      ['96', '96 – שליחה בדואר']
    ],
    String(dpi),
    v => (dpi = Number(v))
  )
  box(
    'דחיסת תמונות',
    el(
      'div',
      {},
      el(
        'div',
        { class: 'frm' },
        ...row('מה לדחוס', which),
        ...row('נקודות לאינץ׳', target),
        ...row(
          'חיתוך',
          chk(true, on => (dropCrop = on), 'מחיקת החלקים שנחתכו')
        )
      ),
      hint('הרזולוציה נמדדת לפי גודל התמונה בעמוד. להדפסה בבית דפוס עדיף להשאיר את התמונות המקוריות (300 ומעלה).')
    ),
    'דחיסה',
    async () => {
      const done = await compressImages(view, scope === 'one' ? one : all, { dpi, dropCrop })
      if (!done) return stop('החיבור השתנה בזמן הדחיסה. נסו שוב.')
      toast(
        done.changed
          ? `נדחסו תמונות: ${done.changed}. הגודל ירד מ־${size(done.before)} ל־${size(done.after)}.`
          : 'התמונות כבר ברזולוציה מתאימה, ולא היה מה לדחוס.',
        [],
        7000
      )
    }
  )
  return true
}
