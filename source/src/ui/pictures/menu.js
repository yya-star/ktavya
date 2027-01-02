// @ts-check
// לחיצה ימנית על תמונה: הסדר כמו ב־Word. בצורה, תיבת טקסט ותרשים – בלי מה ששייך רק לצילום.
import { docState } from '../../ctx/doc.js'
import { splitCommands } from '../shell/ribbon/catalog.js'

/** הגלישות של מסמך Word פתוח (commands/objectwrap.js) */
export const WRAP_MENU = ['inline', 'square', 'topbottom', 'behind', 'front'].map(id => 'object_wrap_' + id)
const ARRANGE = ['-']
  .concat(['right', 'center', 'left'].map(side => 'image_align_' + side))
  .concat('-', 'image_anchor_para', 'image_anchor_top', 'image_anchor_bottom')

/** @param {boolean} shaped @param {(...ids: string[]) => any[]} items פריטי הפקודות, עם הבחירה של התמונה */
export function pictureMenu(shaped, items) {
  const sub = (label, ...ids) => ({
    label,
    sub: ids.flatMap(id => (id === '-' ? '-' : items(id))).filter(Boolean)
  })
  return [
    ...items(shaped ? 'object_edit' : 'image_replace', 'image_save'),
    '-',
    ...items('caption_add'),
    ...items('image_caption').map(it => ({ ...it, label: 'כיתוב בלי מספר…' })),
    ...items('image_alt'),
    '-',
    sub('סיבוב והיפוך', 'image_rotate_right', 'image_rotate_left', 'image_flip_h', 'image_flip_v'),
    sub(
      'סידור התמונה',
      ...(docState.meta?.word ? WRAP_MENU : ['image_inline', 'image_block', 'image_wrap']),
      ...ARRANGE
    ),
    ...(shaped
      ? []
      : [sub('חיתוך', 'image_crop', '-', ...splitCommands.image_crop), ...items('image_frame', 'image_adjust')]),
    '-',
    ...(shaped ? items('image_reset') : [sub('דחיסה ואיפוס', 'image_compress', 'image_reset', 'image_reset_size')]),
    ...items('image_props')
  ]
}
