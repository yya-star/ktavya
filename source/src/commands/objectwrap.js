// גלישת הטקסט סביב תמונה, צורה או תיבת טקסט: חמש האפשרויות של Word. במסמך Word פתוח הן נכתבות לציור שבקובץ;
// בחיבור רושם – מה שיש לו מקבילה בעימוד שלו.
import { NodeSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { pictureIcon } from '../ui/pictures/icons.js'
import { objectWrap, setObjectWrap, spotInEditor, WRAPS } from '../word/wordmode/objectWrap.js'
import { commands, def } from './registry.js'

const OWN = { inline: 'image_inline', square: 'image_wrap', topBottom: 'image_block' }
const ABOUT = {
  inline: 'התמונה זזה עם הטקסט, כמו אות',
  square: 'הטקסט זורם לצד התמונה',
  topBottom: 'התמונה תופסת את כל רוחב הטור, בלי טקסט לצידה',
  behind: 'התמונה היא רקע, והטקסט עובר מעליה',
  front: 'התמונה מכסה את הטקסט שבמקומה'
}
const selected = state => (state.selection instanceof NodeSelection ? state.selection.node : null)

/** הגלישה של מה שמסומן במסמך Word פתוח. אמת – היא השתנתה */
export function wrapSelected(wrap) {
  const view = docState.view,
    node = selected(view.state),
    was = objectWrap(node),
    pos = view.state.selection.from
  if (!was) {
    services.toast(
      node
        ? 'הציור הזה שמור בקובץ במבנה שאי אפשר לשנות בו את הגלישה כאן. ב־Word עצמו זה אפשרי.'
        : 'סמנו תמונה (לחיצה עליה)'
    )
    return false
  }
  // ב"עמודי Word" המקום נמדד בעמוד שמוצג, ולא בדפי הכתיבה שמאחוריו
  const done = setObjectWrap(view, pos, wrap, () => {
    const pages = services.wordPages?.view
    return pages ? pages.objects.spot(pos) : spotInEditor(view, pos)
  })
  view.focus({ preventScroll: true })
  return done
}

for (const [wrap, name] of WRAPS)
  def(
    'object_wrap_' + wrap.toLowerCase(),
    'גלישת טקסט: ' + name,
    'תמונה',
    () => {
      if (docState.meta.word) return void wrapSelected(wrap)
      if (!OWN[wrap]) return services.toast('האפשרות הזו היא של מסמך Word.')
      if (wrap === 'square' && selected(docState.view.state)?.attrs.wrap === 'around') return
      return commands.get(OWN[wrap]).run()
    },
    {
      icon: pictureIcon('wrap_' + wrap),
      short: name,
      desc: ABOUT[wrap],
      active: state => !!docState.meta?.word && objectWrap(selected(state)) === wrap
    }
  )
