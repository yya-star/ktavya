// @ts-check
// אפשרויות תוכן העניינים במסמך Word. כל השאר (הזחות, גופן) בסגנונות TOC שבקובץ.
import { insertWordToc, updateWordToc, wordTocOptions } from '../../commands/wordtoc.js'
import { docState } from '../../ctx/doc.js'
import { el } from '../../util.js'
import { dialog } from '../dom.js'
import { chk, row, sel } from './controls.js'

const LEADERS = [
  ['dot', 'נקודות'],
  ['hyphen', 'מקפים'],
  ['underscore', 'קו'],
  ['none', 'בלי']
]

/** מספרי העמודים והמילוי שלפניהם @param {{ pages: boolean, leader: string }} st */
export function lookRows(st) {
  const leader = sel(LEADERS, LEADERS.some(([id]) => id === st.leader) ? st.leader : 'dot', v => (st.leader = v)),
    pages = chk(
      st.pages,
      v => {
        st.pages = v
        leader.disabled = !v
      },
      ''
    )
  leader.disabled = !st.pages
  return [...row('מספרי עמודים', pages), ...row('מילוי לפני המספר', leader)]
}

export function wordTocDialog() {
  const view = docState.view,
    { exists, ...was } = wordTocOptions(),
    st = { ...was }
  const ok = () => {
    if (docState.view !== view) return
    // רק מה ששונה נכתב בשדה
    const set = Object.fromEntries(Object.entries(st).filter(([k, v]) => !exists || v !== was[k]))
    if (exists) updateWordToc(set)
    else insertWordToc(set)
  }
  dialog({
    title: exists ? 'תוכן עניינים – אפשרויות' : 'תוכן עניינים',
    size: 'small ref-dialog',
    body: el(
      'div',
      { class: 'frm' },
      ...row(
        'עד רמה',
        sel(
          Array.from({ length: 9 }, (_, i) => [i + 1, String(i + 1)]),
          st.depth,
          v => (st.depth = +v)
        )
      ),
      ...lookRows(st)
    ),
    buttons: [{ label: exists ? 'עדכון' : 'הוספה', cls: 'pri', click: ok }, { label: 'ביטול' }]
  })
}
