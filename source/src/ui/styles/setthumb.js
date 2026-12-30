// @ts-check
// תמונה קטנה של ערכת סגנון: עמוד מוקטן עם הכותרות והטקסט, באותם ערכים שהערכה קובעת
import { cssFont } from '../../doc/schema.js'
import { frameCss } from '../../doc/paraframe.js'
import { spacingCss } from '../../doc/spacing.js'
import { el } from '../../util.js'

const LINES = [
  ['heading.1', 'כותרת'],
  ['para.body', 'ועיקר הדברים, ככל שהלימוד מסודר והדברים כתובים בלשון בהירה, אפשר לעיין בהם.'],
  ['heading.2', 'כותרת משנה'],
  ['para.body', 'כך מתברר הקשר בין הפרטים ובין הכלל, והדברים שבים ומתיישבים.']
]

/** @param {Record<string, any>} look מ־doc/stylesets.js @param {boolean} [deco] צורת הכותרת מוצגת רק בעימוד הספר */
export function setThumb(look, deco = true) {
  const blocks = LINES.map(([path, text]) => {
    const st = k => look[path + '.' + k],
      heading = path.startsWith('heading')
    const p = el(
      'div',
      { class: 'dset-line style-preview-text', 'data-heading-deco': deco && heading ? st('deco') : null },
      text
    )
    p.style.cssText = [
      `font-family:${cssFont(st('font'))}`,
      `font-size:${st('size')}pt`,
      `font-weight:${(st('bold') ?? heading) ? 700 : 400}`,
      `line-height:${st('lh') || 1.35}`,
      `text-align:${st('align') || (heading ? 'center' : 'justify')}`,
      `color:${st('color') || '#1a1a1a'}`,
      st('italic') ? 'font-style:italic' : '',
      st('underline') ? 'text-decoration:underline' : '',
      st('firstIndent') ? `text-indent:${st('firstIndent')}em` : '',
      ...spacingCss({ track: st('track'), wordSpace: st('wordSpace') }),
      ...frameCss({ border: st('border'), borderColor: st('borderColor'), edges: st('edges'), shade: st('shade') }),
      `margin:${Math.min(8, st('spaceBefore') || 0)}pt 0 ${st('spaceAfter') || 0}pt`
    ]
      .filter(Boolean)
      .join(';')
    return p
  })
  return el(
    'span',
    { class: 'dset-thumb', dir: 'rtl', 'aria-hidden': 'true' },
    el('span', { class: 'dset-page' }, ...blocks)
  )
}
