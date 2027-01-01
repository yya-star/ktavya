// @ts-check
// "העיטורים שלי": הוספת עיטור מקובץ SVG, ומחיקה מהרשימה. משותף לחלון המפרידים ולדף השער
import { services } from '../ctx/services.js'
import { listItems, removeItem, saveItem } from '../io/useritems.js'
import { useOwn } from '../ornaments/own.js'
import { readSvg } from '../ornaments/readsvg.js'
import { newItem } from '../shared/useritems.js'
import { el } from '../util.js'
import { confirmDlg } from './dom.js'

/** @typedef {import('../shared/ornaments/format.js').Piece} Piece */
/** @typedef {{ rec: Piece, entry: import('../io/useritems.js').Entry }} Mine */

/** @type {Mine[]} */
let mine = []
const failed = e => {
  services.logError?.(e, 'עיטורים')
  services.toast('לא ניתן לגשת לעיטורים השמורים')
}
/** העיטורים ששמורים במחשב, לפי השם @returns {Piece[]} */
export const ownOrnaments = () => mine.map(m => m.rec)
async function load() {
  const { entries } = await listItems('ornament')
  mine = entries.flatMap(entry => {
    const rec = entry.state === 'ok' ? useOwn(entry.item.name, entry.item.data) : null
    return rec ? [{ rec, entry }] : []
  })
}

/** מוסיף קובץ לרשימה @param {string} text @param {string} name @returns {Promise<Piece | null>} null – לא נוסף, וההודעה הוצגה */
export async function addOwnFile(text, name) {
  let rec
  try {
    rec = useOwn(name, readSvg(text))
    if (!rec) throw Error('אי אפשר לקרוא את הצורות שבו')
  } catch (e) {
    services.toast(`הקובץ לא נוסף: ${/** @type {Error} */ (e).message}.`, [], 9000)
    return null
  }
  const there = mine.find(m => m.rec.id === rec.id)
  if (there) {
    services.toast(`העיטור הזה כבר ברשימה, בשם "${there.rec.name}"`)
    return there.rec
  }
  const entry = await saveItem(null, newItem('ornament', rec.id, name, { box: rec.box, paths: rec.paths }))
  mine.push({ rec, entry })
  return rec
}

/** @param {{ now: () => string | null | undefined, changed: (added: string | null) => void }} how
 *   now – העיטור שנבחר; changed – הרשימה השתנתה, ומה נוסף
 * @returns {{ el: HTMLElement, show: () => void }} */
export function ownBar({ now, changed }) {
  const file = el('input', { type: 'file', accept: '.svg,image/svg+xml', hidden: true, 'aria-hidden': 'true' }),
    add = el(
      'button',
      {
        ...{ type: 'button', class: 'btn sm', onclick: () => file.click() },
        title: 'ציור מצורות בלבד. הוא יקבל את הצבע שתבחרו, ויישמר גם בתוך החיבור'
      },
      'הוספת עיטור מקובץ SVG…'
    ),
    drop = el('button', { type: 'button', class: 'btn sm', onclick: () => remove().catch(failed) }, 'הסרה מהרשימה'),
    chosen = () => mine.find(m => m.rec.id === now()),
    show = () => (drop.hidden = !chosen())
  file.onchange = async () => {
    const f = file.files?.[0]
    file.value = ''
    if (!f) return
    try {
      const rec = await addOwnFile(
        await f.text(),
        f.name
          .replace(/\.svg$/i, '')
          .trim()
          .slice(0, 60) || 'עיטור'
      )
      if (rec) changed(rec.id)
    } catch (e) {
      failed(e)
    }
    show()
  }
  async function remove() {
    const it = chosen()
    if (!it) return
    const text = `"${it.rec.name}" יוסר מהרשימה. בחיבורים שכבר משתמשים בו הוא יישאר.`
    if (!(await confirmDlg('להסיר את העיטור מהרשימה?', text, 'הסרה', true))) return
    if (!(await removeItem(it.entry))) return services.toast('הקובץ של העיטור השתנה בינתיים, ולכן הוא לא הוסר')
    mine = mine.filter(m => m !== it)
    changed(null)
    show()
  }
  load()
    .then(() => mine.length && changed(null))
    .catch(failed)
    .finally(show)
  show()
  return { el: el('div', { class: 'own-bar' }, add, drop, file), show }
}
