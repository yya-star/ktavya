// @ts-check
// "גופני ערכה מותאמים": גופן לכל הכותרות וגופן לטקסט, עם תצוגה מקדימה
import { docState } from '../../ctx/doc.js'
import { cssFont } from '../../doc/schema.js'
import { themeFonts } from '../../doc/theme.js'
import { normalStyle } from '../../doc/bodylook.js'
import { useFonts } from '../../commands/design.js'
import { el } from '../../util.js'
import { box, hint, row, sel } from './actionForm.js'

export function themeFontsDialog() {
  const now = themeFonts(docState.meta),
    f = {
      heading: now.heading || docState.meta.styles.heading[1].font,
      body: now.body || normalStyle(docState.meta).font
    }
  const { word } = docState.meta
  if (word && !now.heading) f.heading = f.body
  const title = el('div', { class: 'tf-title' }, 'כותרת לדוגמה'),
    text = el('div', {}, 'ועיקר הדברים. ככל שהלימוד מסודר והדברים כתובים בלשון בהירה, אפשר לעיין בהם בנחת.')
  const paint = () => {
    title.style.fontFamily = cssFont(f.heading)
    text.style.fontFamily = cssFont(f.body)
  }
  const field = key =>
    sel('font-req', f[key], v => {
      f[key] = v
      paint()
    })
  paint()
  box(
    'גופני ערכה מותאמים',
    el(
      'div',
      {},
      el('div', { class: 'frm' }, ...row('גופן הכותרות', field('heading')), ...row('גופן הטקסט', field('body'))),
      el('div', { class: 'tf-sample', dir: 'rtl' }, title, text),
      hint(
        word
          ? 'אלה גופני הערכה של הקובץ. משתנה כל מה שכתוב בהם, וסגנון או מילים שנקבע להם גופן אחר נשארים.'
          : 'הגופן של הטקסט חל גם על ההערות ועל סגנונות שנראו כמו הטקסט. גופן שנקבע ישירות על מילים לא משתנה.'
      )
    ),
    'החלה על כל החיבור',
    () => {
      useFonts(f.heading, f.body)
    }
  )
}
