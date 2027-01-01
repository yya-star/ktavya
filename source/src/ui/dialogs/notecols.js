// "סוגי הערות" בחלון הטורים: לכל סוג הערה – מספר הטורים בפריסת הדפסה ובעימוד הספר, זה לצד זה.
// אותם שדות כמו בחלון הסגנון של המערכת (pwCols, footCols) ובהגדרות המדורים (section.columns) – רק במקום אחד.
// השינויים נשמרים רק באישור (apply).
import { userPrefs } from '../../ctx/prefs.js'
import { plBasic } from '../pages/printlayout.js'
import { usesWritingPages } from '../pages/printmode.js'
import { el } from '../../util.js'
import { noteColsOf } from '../../doc/model.js'
import { draftGap, gapSyncRow } from './gapsync.js'

const PRINT_MAX = 3,
  BOOK_MAX = 4

const clamp = (v, max) => Math.max(1, Math.min(max, Math.round(+v) || 1))

/** המדור בתחתית העמוד שהמערכת נכנסת אליו בעימוד הספר, או null */
export function bookSectionOf(meta, sys) {
  return meta.layout.sections?.find(s => s.position === 'bottom' && s.systems?.includes(sys.id)) || null
}

/** הסוגים שיש להם טורים: לא הערות סוף ולא כותרות צד */
export const noteKinds = meta => meta.systems.filter(s => s.role !== 'end' && s.role !== 'side')

export function noteColsPanel(meta) {
  const ux = userPrefs.prefs.uxPrint !== false
  const kinds = noteKinds(meta)
  const rows = kinds.map(sys => {
    const sec = bookSectionOf(meta, sys)
    return { sys, sec, print: noteColsOf(meta, sys), book: sec ? clamp(sec.columns || 1, BOOK_MAX) : null }
  })
  const start = rows.map(r => [r.print, r.book]),
    gap = draftGap(meta)
  const pick = (value, max, on) => {
    const s = el('select', {})
    for (let k = 1; k <= max; k++) s.append(el('option', { value: String(k) }, String(k)))
    s.value = String(value)
    s.addEventListener('change', () => on(+s.value))
    return s
  }
  const body = el('tbody')
  for (const r of rows) {
    const shared = r.sec && r.sec.systems.length > 1
    const same = el('button', { type: 'button', class: 'btn sm', title: 'מספר הטורים בפריסת הדפסה כמו בעימוד הספר' })
    same.textContent = 'השווה'
    const printSel = pick(r.print, PRINT_MAX, v => {
      r.print = v
      sync()
    })
    printSel.setAttribute('aria-label', 'טורים בפריסת הדפסה – ' + r.sys.name)
    const bookCell = r.sec
      ? pick(r.book, BOOK_MAX, v => {
          r.book = v
          // למדור משותף יש ערך אחד, גם אם הוא מופיע בכמה שורות.
          if (ux && shared) {
            for (const other of rows) {
              if (other.sec !== r.sec || other === r) continue
              other.book = v
              other.bookCell.value = String(v)
              other.sync()
            }
          }
          sync()
        })
      : el('span', { class: 'hint' }, 'לא בתחתית העמוד')
    if (r.sec) bookCell.setAttribute('aria-label', 'טורים בעימוד הספר – ' + r.sys.name)
    const sync = () => {
      same.hidden = !r.sec || Math.min(r.book, PRINT_MAX) === r.print
    }
    Object.assign(r, { bookCell, sync })
    same.onclick = () => {
      r.print = Math.min(r.book, PRINT_MAX)
      printSel.value = String(r.print)
      sync()
    }
    sync()
    body.append(
      el(
        'tr',
        { 'data-sys': r.sys.id },
        el('th', { scope: 'row' }, r.sys.name),
        el('td', {}, printSel),
        el('td', {}, bookCell, shared ? el('div', { class: 'hint' }, 'מדור משותף: ' + r.sec.title) : ''),
        el('td', {}, same)
      )
    )
  }
  const panel = el(
    'div',
    { class: 'notecols' },
    ux &&
      kinds.length > 0 &&
      !meta.word &&
      !meta.leaflet &&
      el(
        'p',
        { class: 'hint' },
        plBasic(meta)
          ? 'בעימוד בסיסי ההדפסה משתמשת בטורים של פריסת ההדפסה.'
          : usesWritingPages(meta)
            ? 'דפי הכתיבה יודפסו לפי הטורים של פריסת ההדפסה.'
            : 'ההדפסה תשתמש בטורים של עימוד הספר.'
      ),
    kinds.length
      ? el(
          'table',
          { class: 'notecols-tbl' },
          el(
            'thead',
            {},
            el(
              'tr',
              {},
              el('th', {}, 'סוג ההערה'),
              el('th', {}, 'פריסת הדפסה'),
              el('th', {}, 'עימוד הספר'),
              el('th', {}, '')
            )
          ),
          body
        )
      : el('div', { class: 'hint' }, 'אין בחיבור סוגי הערות שמוצגים בתחתית העמוד.'),
    kinds.length > 0 && el('div', { class: 'frm' }, ...gapSyncRow(gap)),
    el(
      'div',
      { class: 'hint' },
      'הערות של כל סוג בתחתית העמוד מתחלקות לטורים מאוזנים. בפריסת הדפסה עד 3 טורים, בעימוד הספר עד 4. ' +
        'בקובץ Word נשמר מספר הטורים של הערות השוליים.'
    )
  )
  return {
    el: panel,
    gap,
    dirty: () => gap.dirty() || rows.some((r, i) => r.print !== start[i][0] || r.book !== start[i][1]),
    apply() {
      gap.apply()
      rows.forEach((r, i) => {
        if (r.print !== start[i][0]) {
          // גם טור אחד נשמר: בעימוד הבסיסי ברירת המחדל שני טורים (doc/basiclayout.js)
          r.sys.pwCols = r.print
          // הערות שוליים: אותו מספר גם בקובץ Word (w15:footnoteColumns)
          if (r.sys.role === 'foot') {
            if (r.print > 1) meta.settings.footCols = r.print
            else delete meta.settings.footCols
          }
        }
        if (r.sec && r.book !== start[i][1]) {
          r.sec.columns = r.book
          r.sec.colsManual = true
        }
      })
    }
  }
}
