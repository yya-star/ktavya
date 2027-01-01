// @ts-check
// "קובץ בשימוש", כמו ב־Word: הקובץ פתוח לעריכה במקום אחר
import { el } from '../../util.js'
import { dialog } from '../dom.js'

/** @typedef {'read' | 'wait' | 'merge'} Mode */

/** @param {string} name @param {string} holder @param {boolean} mergeable @returns {Promise<Mode | null>} null – ביטול */
export function inUseDialog(name, holder, mergeable) {
  /** @param {Mode} value @param {string} label */
  const option = (value, label) =>
    el(
      'label',
      { class: 'chk-line' },
      el('input', { type: 'radio', name: 'file-in-use', value, checked: value === 'read' || null }),
      el('span', {}, label)
    )
  const choices = el(
    'div',
    { role: 'radiogroup', 'aria-label': 'איך לפתוח', style: { display: 'grid', gap: '8px' } },
    option('read', 'לפתוח עותק לקריאה בלבד'),
    mergeable ? option('merge', 'ליצור עותק לעריכה ולשלב את השינויים מאוחר יותר') : null,
    option('wait', 'לפתוח לקריאה, ולקבל הודעה כשהקובץ המקורי זמין')
  )
  return new Promise(done => {
    /** @type {Mode | null} */
    let mode = null
    const accept = () => {
      mode = /** @type {Mode} */ (/** @type {HTMLInputElement} */ (choices.querySelector('input:checked')).value)
    }
    const box = dialog({
      title: 'קובץ בשימוש',
      size: 'small',
      focus: choices.querySelector('input'),
      body: el(
        'div',
        { style: { lineHeight: 1.6 } },
        el('p', {}, el('bdi', {}, name), ' ' + holder + ', ולכן הוא נעול לעריכה.'),
        el('p', {}, 'איך לפתוח אותו?'),
        choices
      ),
      buttons: [{ label: 'אישור', cls: 'pri', click: accept }, { label: 'ביטול' }],
      onClose: () => done(mode)
    })
    choices.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return
      e.preventDefault()
      accept()
      box.close()
    })
  })
}
