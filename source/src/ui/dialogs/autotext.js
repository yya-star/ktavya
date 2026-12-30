// @ts-check
// "קטעים מוכנים": שמירת הבחירה בשם, רשימה עם תצוגה מקדימה להוספה, שינוי שם ומחיקה, והוספה לפי השם שהוקלד (F3).
import { DOMSerializer } from 'prosemirror-model'
import { el } from '../../util.js'
import { schema } from '../../doc/schema.js'
import { V, runCommand } from '../../commands.js'
import { canWrite, stillSelected } from '../../commands/transaction.js'
import { remember } from '../../commands/repeat.js'
import {
  LIMITS,
  allBlocks,
  blockAtCaret,
  deleteBlock,
  insertBlockText,
  renameBlock,
  saveBlock,
  savedBlocks,
  sliceOf
} from '../../editor/typing/autotext.js'
import { confirmDlg, dialog, promptDlg, toast } from '../dom.js'
import { box, hint, row, stop } from './actionForm.js'

/** @typedef {import('../../editor/typing/autotext.js').Block} Block */

const OTHER_VERSION = 'הקטע נשמר בגרסה אחרת של רושם, ואי אפשר להוסיף אותו כאן.'
const failed = (/** @type {string} */ message) => (message ? stop(message) : true)

export function saveBlockDialog() {
  const v = V()
  if (!canWrite(v)) return stop('קטעים מוכנים זמינים בחיבור רגיל.')
  const { state } = v
  if (state.selection.empty) return stop('סמנו קודם את הטקסט שיישמר כקטע מוכן.')
  const text = state.doc.textBetween(state.selection.from, state.selection.to, ' ', ' ')
  const first = text.trim().split(/\s+/).slice(0, 4).join(' ').slice(0, LIMITS.name)
  const name = el('input', { type: 'text', value: first, maxlength: LIMITS.name })
  box(
    'שמירה כקטע מוכן',
    el(
      'div',
      {},
      el('div', { class: 'frm' }, ...row('שם הקטע', name)),
      hint('להוספה: כותבים את השם בטקסט ולוחצים F3, או בוחרים בהוספה › קטעים מוכנים. קטע קיים באותו שם יוחלף.')
    ),
    'שמירה',
    () => {
      const title = name.value.trim()
      if (!title) return stop('יש לתת לקטע שם.')
      if (!stillSelected(v, state)) return stop('הבחירה השתנתה. סמנו שוב את הטקסט.')
      const problem = saveBlock(state.selection, title)
      if (problem) return stop(problem)
      toast('הקטע "' + title + '" נשמר')
      return true
    }
  )
  setTimeout(() => name.select(), 60)
  return true
}

/** מוסיף קטע במקום הסמן, גם מהתפריט שברצועה @param {Block} block */
export function useBlock(block) {
  const v = V()
  if (!canWrite(v)) return stop('קטעים מוכנים זמינים בחיבור רגיל.')
  if (!insertBlockText(v, block)) return stop(OTHER_VERSION)
  remember(() => useBlock(block))
  v.focus()
  return true
}

export function expandBlock() {
  const v = V()
  if (!canWrite(v)) return false
  const found = blockAtCaret(v.state)
  if (!found) {
    toast('לא נמצא קטע מוכן בשם שלפני הסמן.', [{ label: 'קטעים מוכנים…', run: () => runCommand('autotext') }])
    return true
  }
  if (!insertBlockText(v, found.block, found.range)) return stop(OTHER_VERSION)
  remember(() => useBlock(found.block))
  return true
}

/** @param {Block} block */
function preview(block) {
  const slice = sliceOf(block)
  if (!slice) return hint(OTHER_VERSION)
  const page = el('div', { class: 'ky-doc at-page' })
  page.append(DOMSerializer.fromSchema(schema).serializeFragment(slice.content))
  return page
}

export function blocksDialog() {
  const v = V()
  if (!canWrite(v)) return stop('קטעים מוכנים זמינים בחיבור רגיל.')
  let current = allBlocks()[0]?.id || ''
  const list = el('div', { class: 'at-list', role: 'listbox', 'aria-label': 'קטעים מוכנים' }),
    view = el('div', { class: 'at-view', 'aria-label': 'תצוגה מקדימה' }),
    search = el('input', {
      type: 'text',
      role: 'searchbox',
      placeholder: 'חיפוש קטע',
      'aria-label': 'חיפוש קטע',
      oninput: () => draw()
    })
  const tool = (label, run) => el('button', { type: 'button', class: 'btn', onclick: run }, label)
  const rename = tool('שינוי שם…', async () => {
    const block = picked()
    if (!block) return
    const name = (await promptDlg('שינוי שם', 'שם הקטע', block.name))?.trim()
    if (!name || name === block.name) return
    if (savedBlocks().some(b => b.id !== block.id && b.name === name)) return void toast('יש כבר קטע בשם הזה.')
    if (failed(renameBlock(block.id, name))) draw()
  })
  const remove = tool('מחיקה', async () => {
    const block = picked()
    if (!block || !(await confirmDlg('מחיקת קטע מוכן', 'למחוק את הקטע "' + block.name + '"?', 'מחיקה', true))) return
    if (failed(deleteBlock(block.id))) draw()
  })
  const picked = () => allBlocks().find(b => b.id === current)
  const choose = id => {
    current = id
    for (const node of list.children) {
      const on = node.dataset.id === id
      node.setAttribute('aria-selected', String(on))
      node.tabIndex = on ? 0 : -1
    }
    const block = picked()
    view.replaceChildren(
      block ? preview(block) : hint('אין עדיין קטעים מוכנים. סמנו טקסט ולחצו Alt+F3 כדי לשמור אותו.')
    )
    rename.disabled = remove.disabled = !block || !!block.tool
  }
  const draw = () => {
    const query = search.value.trim().toLowerCase(),
      shown = allBlocks().filter(b => b.name.toLowerCase().includes(query))
    list.replaceChildren(
      ...shown.map(b =>
        el(
          'div',
          {
            class: 'at-item',
            role: 'option',
            'data-id': b.id,
            onclick: e => (choose(b.id), e.currentTarget.focus()),
            ondblclick: () => add()
          },
          el('span', {}, b.name),
          b.tool ? el('small', {}, 'כלי כתיבה') : ''
        )
      )
    )
    if (query && !shown.length) list.append(hint('לא נמצא קטע בשם הזה.'))
    choose(shown.some(b => b.id === current) ? current : shown[0]?.id || '')
  }
  const add = () => {
    const block = picked()
    if (!block) return stop('בחרו קטע מהרשימה.')
    window.close()
    return useBlock(block)
  }
  list.addEventListener('keydown', e => {
    if (e.key === 'Enter') return add()
    const items = [...list.querySelectorAll('.at-item')],
      step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const next = items[items.findIndex(n => n.dataset.id === current) + step]
    if (!next) return
    choose(next.dataset.id)
    next.focus()
  })
  draw()
  const window = dialog({
    title: 'קטעים מוכנים',
    size: 'autotext-dlg',
    focus: () => list.querySelector('[aria-selected=true]') || search,
    body: el(
      'div',
      { class: 'autotext' },
      el('div', { class: 'at-side' }, search, list, el('div', { class: 'at-tools' }, rename, remove)),
      view
    ),
    buttons: [
      { label: 'הוספה', cls: 'pri', click: () => (picked() ? void add() : add()) },
      ...(v.state.selection.empty
        ? []
        : [{ label: 'שמירת הבחירה כקטע…', click: () => void setTimeout(() => runCommand('autotext_save'), 0) }]),
      { label: 'סגירה' }
    ]
  })
  return true
}
