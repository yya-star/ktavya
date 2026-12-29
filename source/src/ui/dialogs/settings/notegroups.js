// "הסדר בתחתית העמוד": אילו מדורים עומדים זה מתחת לזה ואילו זה לצד זה, ומה קורה כשאחד מהזוג חסר בעמוד
import { el } from '../../../util.js'
import { groupsOf, joinPair, moveGroup, splitPair, startGroups, swapPair } from '../../../doc/notegroups.js'
import { sel } from '../controls.js'
import { groupsOff } from './layoutitems.js'

const COLS = [
  [1, 'טור אחד'],
  [2, 'שני טורים'],
  [3, 'שלושה טורים']
]

/** @param {any} L @param {{ nameOf?: (s: any) => string, changed: () => void, redraw: () => void }} ctx @returns {HTMLElement | null} */
export function bottomGroups(L, { nameOf = s => s.title || 'מדור', changed, redraw }) {
  if (groupsOff(L) || !L.sections.some(s => s.position === 'bottom' && s.systems?.length)) return null
  const act = fn => () => {
    fn()
    changed()
    redraw()
  }
  const button = (text, title, fn, disabled = false) =>
    el('button', { type: 'button', class: 'btn sm', title, 'aria-label': title, disabled, onclick: act(fn) }, text)
  const head = el('h4', {}, 'הסדר בתחתית העמוד'),
    groups = groupsOf(L)
  if (!groups)
    return el(
      'div',
      { class: 'ng' },
      head,
      el('div', { class: 'hint' }, 'המדורים מסודרים לפי התבנית. אפשר לקבוע מי מתחת למי, ומי זה לצד זה.'),
      button('סידור בקבוצות', 'קביעת הסדר, הטורים והזוגות של המדורים שבתחתית', () => startGroups(L))
    )
  // תבנית מגרסה 0.3.88: הזוג שלה נרשם כקבוצה בשינוי הראשון
  const edit = fn => () => (startGroups(L), fn()),
    singles = groups.filter(g => g.length === 1).map(g => g[0])
  const row = (g, i) => {
    const [s, other] = g,
      names = g.map(nameOf),
      whole = names.join(' ו'),
      free = singles.filter(x => x !== s)
    return el(
      'div',
      { class: 'ng-row', 'data-group': s.id },
      el('span', { class: 'ng-num' }, String(i + 1)),
      el(
        'div',
        { class: 'ng-names' + (other ? ' two' : '') },
        ...names.map(n => el('b', {}, n)),
        other
          ? el('small', {}, 'זה לצד זה. בעמוד שיש בו רק אחד מהם, הוא מתפרס לבדו בשני טורים.')
          : el(
              'div',
              { class: 'lm-flex' },
              labelled(
                'מספר הטורים של ' + whole,
                sel(COLS, Math.min(3, s.columns || 1), v => {
                  startGroups(L)
                  s.columns = +v
                  s.colsManual = true
                  changed()
                })
              ),
              free.length
                ? labelled(
                    'בן זוג ל' + whole,
                    sel([['', 'לבדו'], ...free.map(x => [x.id, 'לצד ' + nameOf(x)])], '', v => {
                      if (v) act(edit(() => joinPair(L, s.id, v)))()
                    })
                  )
                : null
            )
      ),
      el(
        'div',
        { class: 'ng-tools' },
        button(
          '▲',
          'העלאה: ' + whole,
          edit(() => moveGroup(L, s.id, -1)),
          !i
        ),
        button(
          '▼',
          'הורדה: ' + whole,
          edit(() => moveGroup(L, s.id, 1)),
          i === groups.length - 1
        ),
        other
          ? button(
              '⇄',
              'החלפת הצדדים: ' + whole,
              edit(() => swapPair(L, s.id))
            )
          : null,
        other
          ? button(
              'פירוק',
              'פירוק הזוג: ' + whole,
              edit(() => splitPair(L, s.id))
            )
          : null
      )
    )
  }
  return el(
    'div',
    { class: 'ng' },
    head,
    el('div', { class: 'ng-list' }, ...groups.map(row)),
    button('חזרה לסידור של התבנית', 'ביטול הקבוצות. המדורים והעיצוב שלהם נשארים', () => {
      delete L.groups
      for (const s of L.sections) delete s.pair
    })
  )
}
function labelled(name, control) {
  control.setAttribute('aria-label', name)
  return control
}
