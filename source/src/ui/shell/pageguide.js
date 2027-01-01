// חיבור חדש ושום דבר עוד לא נכתב בו: שורת הסבר בדף, ובצורת דף תורנית – "כך ייראה הדף" בראש חלונית העימוד,
// עם המדורים בשמם. לחיצה על מדור מוסיפה בו הערה במקום הסמן.
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { events } from '../../ctx/events.js'
import { userPrefs } from '../../ctx/prefs.js'
import { runCommand } from '../../commands.js'
import { familiarUi } from './visual-flags.js'
import { currentTemplateKey } from '../dialogs/mylayouts.js'
import { currentShape } from './ribbon/shapetools.js'
import { PAGE_SHAPES, templateFigure } from './pageshapes.js'

const isBlank = doc => doc.childCount === 1 && doc.firstChild.type.name === 'paragraph' && !doc.firstChild.content.size

function guide(tab, shape, toggle) {
  const add = sys => {
    if (docState.tab === tab && currentShape(tab.meta) === shape.id) runCommand('note:' + sys.id)
  }
  const area = role => {
    if (role === 'body') return el('span', { class: 'psh-named' }, el('span', {}, 'הטקסט שלכם'))
    const sys = tab.meta.systems.find(s => s.role === role)
    if (!sys) return null
    const cell = el(
      'button',
      {
        type: 'button',
        class: 'psh-named',
        title: 'הוספת הערה: ' + sys.name,
        onmousedown: e => e.preventDefault(),
        onclick: () => add(sys)
      },
      el('strong', {}, sys.name),
      el('small', {}, 'לחצו להוספה')
    )
    cell.style.setProperty('--nc', sys.color)
    return cell
  }
  return el(
    'section',
    { class: 'page-guide', 'aria-label': 'כך ייראה הדף' },
    el(
      'div',
      { class: 'pg-text' },
      el('strong', {}, 'כך ייראה הדף: ' + shape.name),
      el(
        'p',
        {},
        'כותבים בחלון הכתיבה. כדי להוסיף הערה עומדים אחרי המילה, ולוחצים כאן על המדור או על הכפתור שלו למעלה.'
      ),
      toggle
    ),
    templateFigure(currentTemplateKey(tab.meta), area)
  )
}

export function installPageGuide({ paper, pagesPane }) {
  const hint = () => {
    const on = familiarUi() && !!docState.view && !docState.meta?.leaflet && !docState.meta?.word
    paper.classList.toggle('blank-doc', on && isBlank(docState.view.state.doc))
  }
  const draw = (focus = false) => {
    pagesPane.querySelector('.page-guide, .pg-folded')?.remove()
    const { tab, meta } = docState
    if (!tab || !familiarUi() || meta?.leaflet || meta?.word || userPrefs.prefs.view !== 'split') return
    const shape = PAGE_SHAPES.find(s => s.id === currentShape(meta))
    if (!shape || !['gemara', 'sa', 'mb'].includes(shape.id)) return
    const open = !!tab.guideOpen
    const toggle = el(
      'button',
      {
        type: 'button',
        class: open ? 'btn sm' : 'pg-folded',
        'aria-expanded': String(open),
        onmousedown: e => e.preventDefault(),
        onclick: e => {
          tab.guideOpen = !open
          draw(e.detail === 0)
        }
      },
      open ? 'קיפול המפה' : 'מפת המדורים · ' + shape.name + ' ▾'
    )
    pagesPane.querySelector('.pages-head').after(open ? guide(tab, shape, toggle) : toggle)
    if (focus) toggle.focus({ preventScroll: true })
  }
  // המפה של חיבור חדש מתקפלת בתחילת הכתיבה; מפה שנפתחה בלחיצה נשארת עד שסוגרים אותה
  events.on('doc', () => {
    hint()
    if (docState.tab?.guideOpen === 'start' && !paper.classList.contains('blank-doc')) {
      docState.tab.guideOpen = false
      draw()
    }
  })
  for (const event of ['tab', 'meta', 'view-changed'])
    events.on(event, () => {
      hint()
      draw()
    })
}
