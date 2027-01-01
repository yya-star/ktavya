// @ts-check
// התפריט "שמורים ▾" בחלון החיפוש: שמירה של החיפוש הנוכחי, טעינה ומחיקה של חיפוש שמור, ורשימות ההחלפה
import { el, newId } from '../../util.js'
import { services } from '../../ctx/services.js'
import { allOptions, changeItem, itemOptions, newItem } from '../../shared/useritems.js'
import { listItems, removeItem, saveItem } from '../../io/useritems.js'
import { confirmDlg, menu, promptDlg } from '../dom.js'
import { fmtActive } from './findformat.js'

const COPIED = 'החיפוש הזה השתנה בינתיים בתוכנה אחרת. השינוי שלכם נשמר לצידו, עם "(עותק)" בשם'
const failed = e => {
  services.logError?.(e, 'find: שמורים')
  services.toast('לא ניתן לגשת לחיפושים השמורים')
}

/** @param {any} bar חלון החיפוש */
export function savedButton(bar) {
  const button = el(
    'button',
    { class: 'btn sm', type: 'button', title: 'חיפושים שמורים ורשימות החלפה', 'aria-haspopup': 'menu' },
    'שמורים ▾'
  )
  button.onclick = async () => {
    try {
      const { entries, unread } = await listItems('search')
      menu(button, items(bar, entries, unread))
    } catch (e) {
      failed(e)
      menu(button, items(bar, [], 0))
    }
  }
  return button
}

/** @param {any} bar @param {import('../../io/useritems.js').Entry[]} entries @param {number} unread */
function items(bar, entries, unread) {
  const label = e => e.item.name + (e.state === 'newer' ? ' (נשמר בגרסה חדשה יותר)' : '')
  const own = entries.filter(e => e.state === 'ok')
  return [
    { label: 'שמירת החיפוש הזה…', disabled: !bar.q.value, run: () => keep(bar, own).catch(failed) },
    '-',
    ...entries.map(e => ({ label: label(e), disabled: e.state !== 'ok', run: () => load(bar, e.item.data) })),
    unread ? { label: `עוד ${unread} קבצים בתיקייה לא הוצגו`, disabled: true } : null,
    '-',
    own.length
      ? { label: 'מחיקת חיפוש שמור', sub: own.map(e => ({ label: e.item.name, run: () => drop(e).catch(failed) })) }
      : null,
    {
      label: 'רשימות החלפה…',
      run: () => import('../dialogs/replacelists.js').then(m => m.replaceListsDialog()).catch(failed)
    }
  ]
}

/** @param {any} bar @param {import('../../io/useritems.js').Entry[]} own */
async function keep(bar, own) {
  if (bar.o.regex) return services.toast('חיפוש בביטוי רגולרי לא נשמר. אפשר לשמור חיפוש בתווים כלליים')
  const look = fmtActive(bar.fmt.find) || fmtActive(bar.fmt.repl)
  const name = (
    await promptDlg(
      'שמירת חיפוש',
      look ? 'שם לחיפוש. העיצוב שבחרתם לא נשמר, רק הטקסט והאפשרויות:' : 'שם לחיפוש:',
      bar.q.value.slice(0, 40)
    )
  )?.trim()
  if (!name) return
  const replacing = bar.rowR.style.display !== 'none'
  const data = {
    find: bar.q.value,
    replace: replacing ? bar.r.value : undefined,
    options: itemOptions(bar.o)
  }
  const old = own.find(e => e.item.name === name)
  if (old && !(await confirmDlg('להחליף את החיפוש השמור?', `כבר יש חיפוש בשם "${name}".`, 'החלפה'))) return
  const made = old ? changeItem(old.item, { data }) : changeItem(newItem('search', newId('u'), name, {}), { data })
  const { copied } = await saveItem(old || null, made)
  services.toast(copied ? COPIED : 'החיפוש נשמר: ' + name)
}

/** @param {import('../../io/useritems.js').Entry} entry */
async function drop(entry) {
  const { name } = entry.item
  if (!(await confirmDlg('למחוק את החיפוש השמור?', `"${name}" יימחק מכל התוכנות של רושם במחשב.`, 'מחיקה', true))) return
  services.toast((await removeItem(entry)) ? 'נמחק: ' + name : 'החיפוש השתנה בינתיים בתוכנה אחרת, ולכן לא נמחק')
}

/** @param {any} bar @param {import('../../shared/useritems.js').Pair} data */
function load(bar, { find, replace, options }) {
  Object.assign(bar.o, allOptions(options), { regex: false })
  for (const [k, box] of Object.entries(bar.checks)) box.checked = !!bar.o[k]
  bar.syncChecks()
  bar.clearFormat()
  bar.q.value = find
  bar.r.value = replace ?? ''
  bar.showReplacement(replace !== undefined)
  bar.doSearch()
  bar.q.focus()
}
