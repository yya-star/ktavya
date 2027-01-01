// @ts-check
// הבחירה של סוגי ההערות, כשמסמך Word שיש בו סגנונות הערה זרים הופך לחיבור (word/foreignnotes.js)
import { el } from '../../util.js'
import { shownSystems } from '../../doc/notetypes.js'
import { docState } from '../../ctx/doc.js'
import { foreignOf } from '../../word/foreignnotes.js'
import { dialog } from '../dom.js'

const HINT =
  'יש במסמך הערות בסגנונות שרושם לא מכיר. סוג חדש נספר לבד ועומד לבד בעמוד; הערות שמצטרפות לסוג קיים נספרות יחד איתו.'

/** הסוגים שאפשר להצטרף אליהם: אלה של החיבור, וסגנונות "רושם – …" שיש בהם הערות @param {any} meta @param {any} doc */
function targets(meta, doc) {
  const used = new Set()
  doc.descendants(n => void (n.type.name === 'note' && used.add(n.attrs.sys)))
  return shownSystems(meta)
    .filter(s => (s.word ? s.word.own && used.has(s.id) : !['end', 'side', 'review'].includes(s.role)))
    .map(s => s.name)
}

/** @param {import('../../word/foreignnotes.js').Foreign[]} found @param {string[]} names
 * @returns {{ el: HTMLElement, value: () => import('../../word/foreignnotes.js').Choice }} */
function section(found, names) {
  const picks = found.map(f => {
    const select = el(
      'select',
      { class: 'rsel', 'aria-label': f.name },
      el('option', { value: '' }, 'סוג הערות חדש בשם הזה'),
      ...names.map(name => el('option', { value: name }, 'חלק מ: ' + name))
    )
    return { f, select }
  })
  return {
    el: el(
      'div',
      { class: 'brackets-dlg foreign-notes' },
      el('p', { class: 'hint' }, HINT),
      ...picks.map(({ f, select }) =>
        el('div', { class: 'br-row' }, el('span', { class: 'l' }, `${f.name} (${f.notes.length})`), select)
      )
    ),
    value: () => Object.fromEntries(picks.map(({ f, select }) => [f.name, select.value]))
  }
}

/** בתוך החלון של המרת קובץ. null כשאין סגנונות זרים @param {any[]} found @param {any} meta @param {any} doc */
export const foreignSection = (found, meta, doc) => (found?.length ? section(found, targets(meta, doc)) : null)

/** לפני ההמרה של מסמך Word פתוח. null – המשתמש ביטל
 * @returns {Promise<import('../../word/foreignnotes.js').Choice | null>} */
export function askForeign() {
  const { meta } = docState,
    { doc } = docState.view.state,
    found = foreignOf(doc, meta)
  if (!found.length) return Promise.resolve({})
  const part = section(found, targets(meta, doc))
  return new Promise(resolve =>
    dialog({
      title: 'סוגי ההערות בחיבור',
      size: 'small',
      body: part.el,
      buttons: [{ label: 'המרה', cls: 'pri', click: () => resolve(part.value()) }, { label: 'ביטול' }],
      onClose: () => resolve(null)
    })
  )
}
