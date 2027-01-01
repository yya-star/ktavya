// @ts-check
// "הרווח בין טורי ההערות: כמו בגוף" – אותו פקד בכל מקום שקובעים בו טורים (doc/notecolgap.js)
import { el } from '../../util.js'
import { gapSynced, ownNoteGap } from '../../doc/notecolgap.js'
import { chk, num, row } from './controls.js'

export const SYNC_LABEL = 'כמו בגוף, כשמספר הטורים שווה'
export const GAP_LABEL = 'רווח בין טורי ההערות'

/** @typedef {{ on: boolean, gap: number | null, body: number, set: (on: boolean, gap: number | null) => void }} GapSource */

/** ההגדרה של החיבור כולו @param {any} meta @returns {GapSource} */
export const docGap = meta => ({
  get on() {
    return gapSynced(meta)
  },
  get gap() {
    return ownNoteGap(meta)
  },
  get body() {
    return +meta.layout.body.colGap || 4
  },
  set(on, gap) {
    // הבחירה בחיבור גוברת על מה שהתבנית ביקשה
    delete meta.layout.body.noteGapSync
    delete meta.layout.body.noteColGap
    meta.settings.noteGapSync = on
    if (gap) meta.settings.noteColGap = gap
    else delete meta.settings.noteColGap
  }
})

/** ההגדרה בתבנית, ביוצר התבניות @param {any} meta הטיוטה @returns {GapSource} */
export const templateGap = meta => ({
  get on() {
    return gapSynced(meta)
  },
  get gap() {
    return ownNoteGap(meta)
  },
  get body() {
    return +meta.layout.body.colGap || 4
  },
  set(on, gap) {
    Object.assign(meta.layout.body, { noteGapSync: on })
    if (gap) meta.layout.body.noteColGap = gap
    else delete meta.layout.body.noteColGap
  }
})

/** טיוטה לחלון עם "אישור": apply() כותב לחיבור @param {any} meta */
export function draftGap(meta) {
  const real = docGap(meta),
    start = { on: real.on, gap: real.gap }
  return {
    ...start,
    body: real.body,
    /** @param {boolean} on @param {number | null} gap */
    set(on, gap) {
      this.on = on
      this.gap = gap
    },
    dirty() {
      return this.on !== start.on || this.gap !== start.gap
    },
    apply() {
      if (this.dirty()) real.set(this.on, this.gap)
    }
  }
}

// אותה הגדרה מוצגת לפעמים פעמיים באותו חלון: שינוי באחת מעדכן את השנייה
/** @type {Set<{ box: HTMLElement, show: () => void }>} */
const open = new Set()

/** שורה: תיבת הסנכרון, והרווח עצמו כשהיא כבויה @param {GapSource} source @param {() => void} [changed]
 * @param {'doc'} [scope] תגית "נשמר בחיבור", במקום שלשאר השורות יש */
export function gapSyncRow(source, changed = () => {}, scope) {
  const put = (on, gap) => {
    source.set(on, gap)
    for (const o of open) o.box.isConnected ? o.show() : open.delete(o)
    show()
    changed()
  }
  const gap = num(source.gap, v => put(false, v == null ? null : Math.max(1, Math.min(30, v))), 0.5, 1, 30)
  gap.setAttribute('aria-label', GAP_LABEL + ' (מ״מ)')
  gap.placeholder = 'רגיל'
  // בכיבוי מתחילים מהרווח שרואים עכשיו
  const sync = chk(source.on, on => put(on, on ? source.gap : source.gap || source.body), SYNC_LABEL),
    own = el('span', { class: 'gap-own' }, gap, ' מ״מ'),
    box = el('span', { class: 'gap-sync' }, sync, ' ', own)
  const show = () => {
    const check = /** @type {HTMLInputElement} */ (sync.querySelector('input'))
    check.checked = source.on
    own.hidden = source.on
    gap.value = source.gap == null ? '' : String(source.gap)
  }
  show()
  open.add({ box, show })
  return row(GAP_LABEL, box, scope)
}
