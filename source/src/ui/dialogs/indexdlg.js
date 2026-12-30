// @ts-check
// סימון ערכים למפתח – חלון שנשאר פתוח מסימון לסימון, כמו ב־Word – והחלון של מפתח העניינים עצמו.
import { NodeSelection } from 'prosemirror-state'
import { docState } from '../../ctx/doc.js'
import { events } from '../../ctx/events.js'
import { markAll, markHere } from '../../editor/indexmarks.js'
import { findBlock } from '../../editor/refblocks.js'
import { schema } from '../../doc/schema.js'
import { el } from '../../util.js'
import { dialog } from '../dom.js'
import { chk, row, sel, txt } from './controls.js'
import { floatPanel } from './floatpanel.js'
import { blockDialog, wideHint } from './refblock.js'

/** @type {{ box: HTMLElement, close: () => void } | null} */
let open = null

const selectedText = state => state.doc.textBetween(state.selection.from, state.selection.to, ' ').trim().slice(0, 80)

/** השדות של ערך אחד. input – הערך עצמו @param {any} st */
function entryFields(st) {
  const wide = { style: { width: '100%' } },
    line = (key, attrs = {}) => {
      const input = el('input', { type: 'text', value: st[key] || '', ...wide, ...attrs })
      input.oninput = () => (st[key] = input.value.trim() || (key === 'term' ? '' : null))
      return input
    },
    term = line('term'),
    look = el(
      'span',
      { class: 'sf-pair' },
      chk(st.bold, v => (st.bold = v), 'מודגש'),
      chk(st.italic, v => (st.italic = v), 'נטוי')
    )
  return {
    term,
    rows: [
      ...row('ערך', term),
      ...row('תת־ערך', line('sub', { placeholder: '(לא חובה)' })),
      ...row('ראה', line('see', { placeholder: 'הפניה לערך אחר במקום מספר (לא חובה)' })),
      ...row('מספר העמוד', look)
    ]
  }
}
const HINT = 'הסימון אינו נראה בהדפסה. המפתח עצמו נבנה מכל הסימונים: הפניות › מפתח עניינים.'

export function indexEntryDialog() {
  const { selection } = docState.activeView().state
  if (selection instanceof NodeSelection && selection.node.type === schema.nodes.index_entry) editEntry(selection.node)
  else markPanel()
}

function editEntry(node) {
  const view = docState.activeView(),
    st = { ...node.attrs }
  dialog({
    title: 'עריכת ערך במפתח',
    size: 'small ref-dialog',
    body: el('div', { class: 'frm' }, ...entryFields(st).rows, wideHint(HINT)),
    buttons: [
      {
        label: 'עדכון',
        cls: 'pri',
        click: () => {
          if (!st.term) return false
          view.dispatch(view.state.tr.replaceSelectionWith(schema.nodes.index_entry.create(st), false).scrollIntoView())
          view.focus()
        }
      },
      { label: 'ביטול' }
    ]
  })
}

function markPanel() {
  open?.close()
  const st = { term: selectedText(docState.activeView().state), sub: null, see: null, bold: false, italic: false }
  let word = st.term // הטקסט שמחפשים ב"סימון כל ההופעות"; נשאר גם כשמנסחים את הערך אחרת
  const { term, rows } = entryFields(st),
    status = el('div', { class: 'hint', role: 'status', style: { gridColumn: '1 / -1' } }, HINT)
  const checked = run => () => {
    if (!st.term) return void (status.textContent = 'כתבו ערך, או סמנו מילה בטקסט.')
    if (docState.activeView().editable) status.textContent = run()
  }
  const one = checked(() => {
      markHere({ ...st })
      return `סומן: ${st.term}. אפשר לסמן מילה אחרת בטקסט ולהמשיך.`
    }),
    all = checked(() => {
      const n = markAll(word || st.term, { ...st })
      return n > 1 ? `סומנו ${n} מקומות (הראשון בכל פסקה).` : n ? 'סומן מקום אחד.' : 'לא נמצא מקום חדש לסימון.'
    })
  // בחירה חדשה בטקסט היא הערך הבא
  const follow = () => {
    if (box.contains(document.activeElement)) return
    const text = docState.view && selectedText(docState.activeView().state)
    if (!text || text === word) return
    word = st.term = term.value = text
  }
  const { box, close } = (open = floatPanel({
    title: 'סימון ערך למפתח',
    size: 'small ref-dialog index-panel',
    body: el('div', { class: 'frm' }, ...rows, status),
    buttons: [{ label: 'סימון', cls: 'pri', run: one }, { label: 'סימון כל ההופעות', run: all }, { label: 'סגירה' }],
    onClose: () => {
      open = null
      for (const off of listeners) off()
      docState.activeView()?.focus()
    }
  }))
  term.addEventListener('keydown', e => {
    if (e.key === 'Enter') one()
  })
  const listeners = [events.on('selection', follow), events.on('tab', close)]
  term.focus()
  term.select()
}

/** @param {number | null} [pos] */
export function indexDialog(pos = null) {
  const node = pos == null ? null : docState.view.state.doc.nodeAt(pos),
    at = node ? { pos: /** @type {number} */ (pos), node } : findBlock('index_block')
  const flag = (st, key, label) =>
    row(
      '',
      chk(st[key], v => (st[key] = v), label)
    )
  blockDialog(
    'index_block',
    at,
    'מפתח עניינים',
    st => [
      ...row(
        'כותרת',
        txt(st.title, v => (st.title = v))
      ),
      ...row(
        'מספרים לפי',
        sel(
          [
            ['page', 'עמודים'],
            ['seif', 'סימנים / כותרות']
          ],
          st.by,
          v => (st.by = v)
        )
      ),
      ...row(
        'טורים',
        sel(
          ['1', '2', '3'].map(n => [n, n]),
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
      ...flag(st, 'letters', 'אות לפני כל קבוצה (א, ב, ג)'),
      ...flag(st, 'ranges', 'עמודים רצופים כטווח (3–5)'),
      wideHint('הערכים נאספים מכל סימוני "ערך במפתח" בגוף ובביאורים, וממוינים לפי א״ב.')
    ],
    { start: { ranges: true } }
  )
}
