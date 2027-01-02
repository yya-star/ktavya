// @ts-check
// מפתח עניינים ורשימת איורים במסמך Word. העיצוב של השורות – בסגנונות שבקובץ.
import { insertWordIndex, removeWordIndex, updateWordIndex, wordIndexOptions } from '../../commands/wordindex.js'
import {
  figureNames,
  figuresHere,
  insertWordFigures,
  removeWordToc,
  updateWordToc,
  wordTocOptions
} from '../../commands/wordtoc.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { el } from '../../util.js'
import { dialog } from '../dom.js'
import { chk, row, sel } from './controls.js'
import { wideHint } from './refblock.js'
import { lookRows } from './wordtoc.js'

/** הכפתורים של חלון כזה: הוספה, או עדכון והסרה של מה שקיים
 * @param {boolean} exists @param {{ add: () => void, update: () => void, remove: () => void }} run */
function buttons(exists, { add, update, remove }) {
  const view = docState.view,
    still = act => () => {
      if (docState.view === view) act()
    }
  return exists
    ? [
        { label: 'עדכון', cls: 'pri', click: still(update) },
        { label: 'הסרה', click: still(remove) },
        { label: 'ביטול' }
      ]
    : [{ label: 'הוספה', cls: 'pri', click: still(add) }, { label: 'ביטול' }]
}
/** רק מה ששונה בחלון @template {object} T @param {T} st @param {T} was @returns {Partial<T>} */
const edited = (st, was) => /** @type {any} */ (Object.fromEntries(Object.entries(st).filter(([k, v]) => v !== was[k])))

export function wordIndexDialog() {
  const { exists, ...was } = wordIndexOptions(),
    st = { ...was }
  dialog({
    title: 'מפתח עניינים',
    size: 'small ref-dialog',
    body: el(
      'div',
      { class: 'frm' },
      ...row(
        'טורים',
        sel(
          [...new Set([1, 2, 3, 4, st.cols])].map(n => [n, String(n)]),
          st.cols,
          v => (st.cols = +v)
        )
      ),
      ...row(
        'תתי־ערכים',
        sel(
          [
            ['', 'כל אחד בשורה משלו'],
            ['1', 'באותה שורה']
          ],
          st.runin ? '1' : '',
          v => (st.runin = !!v)
        )
      ),
      ...row(
        '',
        chk(st.letters, v => (st.letters = v), 'אות לפני כל קבוצה (א, ב, ג)')
      ),
      wideHint('המפתח נבנה מכל הערכים המסומנים במסמך, גם בהערות, ולא מתעדכן מעצמו. אחרי שינויים לוחצים כאן "עדכון".')
    ),
    buttons: buttons(exists, {
      add: () => insertWordIndex(st),
      update: () => updateWordIndex(edited(st, was)),
      remove: removeWordIndex
    })
  })
}

export function wordFiguresDialog() {
  const here = figuresHere(),
    names = figureNames()
  if (!here && !names.length) return services.toast('אין במסמך כיתובים ממוספרים. מוסיפים אותם ב"הוספת כיתוב".')
  const { exists, depth, ...was } = wordTocOptions(),
    st = here ? { ...was } : { pages: true, leader: 'dot' }
  let name = names[0]
  void exists
  void depth
  dialog({
    title: 'רשימת איורים וטבלאות',
    size: 'small ref-dialog',
    body: el(
      'div',
      { class: 'frm' },
      ...(here
        ? []
        : row(
            'הכיתובים',
            sel(
              names.map(n => [n, n.replace(/_/g, ' ')]),
              name,
              v => (name = v)
            )
          )),
      ...lookRows(st),
      wideHint('הרשימה לא מתעדכנת מעצמה. אחרי שינויים מעמידים בה את הסמן, פותחים את החלון הזה ולוחצים "עדכון".')
    ),
    buttons: buttons(!!here, {
      add: () => insertWordFigures(name, st),
      update: () => updateWordToc(edited(st, was)),
      remove: removeWordToc
    })
  })
}
