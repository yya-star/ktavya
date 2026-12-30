// @ts-check
// חלונות הציטוטים: ניהול המקורות של החיבור, הוספת ציטוט במקום הסמן, ורשימת המקורות.
import { NodeSelection } from 'prosemirror-state'
import { editorHooks } from '../../ctx/editor.js'
import { docState } from '../../ctx/doc.js'
import { settleFields } from '../../doc/autofields.js'
import { schema } from '../../doc/schema.js'
import {
  CITE_STYLES,
  citeStyle,
  cleanSource,
  fullSource,
  shortCite,
  SOURCE_FIELDS,
  SOURCE_TYPES,
  sourceName,
  sourcesOf
} from '../../doc/sources.js'
import { findBlock } from '../../editor/refblocks.js'
import { refreshXrefs } from '../../editor/xref.js'
import { el, newId } from '../../util.js'
import { confirmDlg, dialog } from '../dom.js'
import { stop } from './actionForm.js'
import { chk, row, sel, txt } from './controls.js'
import { blockDialog, wideHint } from './refblock.js'

const byName = new Intl.Collator('he', { numeric: true })

/** @param {(settings: any) => void} change */
function saveSettings(change) {
  change(docState.meta.settings)
  editorHooks.metaChanged({ keepEditors: true })
  refreshXrefs()
}
/** @param {any[]} list */
const saveSources = list => saveSettings(s => (list.length ? (s.sources = list) : delete s.sources))

/** מקור חדש או עריכה של קיים @param {any} source @param {(saved: any) => void} done */
function sourceForm(source, done) {
  const st = cleanSource(source || {}),
    grid = el('div', { class: 'frm' }),
    sample = el('output', { class: 'cap-sample' })
  const draw = () => (sample.textContent = st.title || st.author ? fullSource(st) : '')
  const fill = () => {
    grid.replaceChildren(
      ...row(
        'סוג',
        sel(SOURCE_TYPES, st.type, v => {
          st.type = v
          fill()
        })
      ),
      ...SOURCE_FIELDS.filter(f => f[2].includes(st.type)).flatMap(([key, name]) => {
        const input = el('input', { type: 'text', value: st[key], 'data-source': key, style: { width: '100%' } })
        input.oninput = () => {
          st[key] = input.value
          draw()
        }
        return row(name, input)
      }),
      ...row('ברשימה', sample)
    )
    draw()
  }
  fill()
  dialog({
    title: source ? 'עריכת מקור' : 'מקור חדש',
    size: 'small ref-dialog',
    focus: () => grid.querySelector('[data-source=author]'),
    body: grid,
    buttons: [
      {
        label: 'שמירה',
        cls: 'pri',
        click: () => {
          const saved = cleanSource({ ...st, id: st.id || newId('src') })
          if (!saved.author && !saved.title) return stop('כתבו לפחות מחבר או שם.')
          const list = sourcesOf(docState.meta),
            at = list.findIndex(s => s.id === saved.id)
          if (at < 0) list.push(saved)
          else list[at] = saved
          saveSources(list)
          done(saved)
        }
      },
      { label: 'ביטול' }
    ]
  })
}

/** רשימת מקורות לבחירה, לפי א״ב @param {string} chosen @param {{ pick: (id: string) => void, open: (id: string) => void }} on */
function sourceList(chosen, on) {
  const box = el('div', { class: 'ref-list src-list', role: 'listbox', tabindex: '0', 'aria-label': 'המקורות שבחיבור' })
  const state = { chosen }
  const rows = () => /** @type {HTMLElement[]} */ ([...box.querySelectorAll('.ref-row')])
  const pick = id => {
    state.chosen = id
    for (const r of rows()) {
      const mine = r.dataset.id === id
      r.classList.toggle('cur', mine)
      r.setAttribute('aria-selected', String(mine))
      if (mine) r.scrollIntoView({ block: 'nearest' })
    }
    on.pick(id)
  }
  const fill = () => {
    const list = sourcesOf(docState.meta).sort((a, b) => byName.compare(sourceName(a), sourceName(b)))
    if (!list.some(s => s.id === state.chosen)) state.chosen = list[0]?.id || ''
    box.replaceChildren(
      ...list.map(s =>
        el(
          'div',
          {
            class: 'ref-row',
            role: 'option',
            'data-id': s.id,
            title: fullSource(s),
            onclick: () => pick(s.id),
            ondblclick: () => on.open(s.id)
          },
          sourceName(s) + (s.year ? ' (' + s.year + ')' : '')
        )
      )
    )
    if (!list.length) box.append(el('div', { class: 'ref-empty' }, 'עדיין אין מקורות. הוסיפו מקור חדש.'))
    pick(state.chosen)
  }
  box.addEventListener('keydown', e => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const all = rows(),
      i = all.findIndex(r => r.dataset.id === state.chosen)
    const next = all[Math.max(0, Math.min(all.length - 1, i + step))]
    if (next) pick(next.dataset.id || '')
  })
  return { box, fill, pick, chosen: () => state.chosen }
}
const sourceBy = id => sourcesOf(docState.meta).find(s => s.id === id)
const button = (label, run, cls = '') => el('button', { type: 'button', class: 'btn sm ' + cls, onclick: run }, label)

const stylePicker = changed =>
  sel(CITE_STYLES, citeStyle(docState.meta), v => {
    saveSettings(s => (v === 'author' ? delete s.citeStyle : (s.citeStyle = v)))
    changed()
  })

export function sourcesDialog() {
  const full = el('div', { class: 'cap-sample', 'aria-live': 'polite' })
  const edit = id => sourceForm(sourceBy(id), s => (list.fill(), list.pick(s.id)))
  const list = sourceList('', {
    pick: id => {
      const s = sourceBy(id)
      full.textContent = s ? fullSource(s) : ''
      for (const b of [change, remove]) b.disabled = !s
    },
    open: edit
  })
  const change = button('עריכה…', () => edit(list.chosen())),
    remove = button('מחיקה', async () => {
      const s = sourceBy(list.chosen())
      if (!s) return
      let used = 0
      docState.view.state.doc.descendants(n => {
        if (n.type.name === 'cite' && n.attrs.src === s.id) used++
        return true
      })
      const text = sourceName(s) + (used ? ` – מצוטט בחיבור ${used} פעמים, והציטוטים יסומנו כחסרים.` : '')
      if (!(await confirmDlg('מחיקת מקור', text, 'מחיקה', true))) return
      saveSources(sourcesOf(docState.meta).filter(x => x.id !== s.id))
      list.fill()
    })
  list.fill()
  dialog({
    title: 'ניהול מקורות',
    size: 'small ref-dialog src-dialog',
    body: el(
      'div',
      {},
      el(
        'div',
        { class: 'src-tools' },
        button('מקור חדש…', () => sourceForm(null, s => (list.fill(), list.pick(s.id)))),
        change,
        remove
      ),
      list.box,
      full,
      el(
        'div',
        { class: 'frm' },
        ...row(
          'צורת הציטוט',
          stylePicker(() => {})
        )
      )
    ),
    buttons: [{ label: 'סגירה', cls: 'pri' }]
  })
}

export function citeDialog() {
  const view = docState.activeView(),
    { selection } = view.state,
    cur = selection instanceof NodeSelection && selection.node.type === schema.nodes.cite ? selection.node : null,
    sample = el('output', { class: 'cap-sample' })
  let page = cur?.attrs.page || ''
  const draw = () => {
    const s = sourceBy(list.chosen())
    // המספר ברשימה ידוע רק אחרי ההוספה
    sample.textContent = s ? shortCite(s, page, citeStyle(docState.meta), 1) : ''
  }
  const at = el('input', { type: 'text', value: page, placeholder: 'לא חובה', style: { width: '120px' } })
  at.oninput = () => {
    page = at.value.trim()
    draw()
  }
  const ok = () => {
    const src = list.chosen()
    if (!src) return stop('הוסיפו מקור ובחרו אותו.')
    const { tr } = view.state
    tr.replaceSelectionWith(schema.nodes.cite.create({ src, page }), true)
    if (view === docState.view) settleFields(tr, docState.meta)
    view.dispatch(tr.scrollIntoView())
    if (view !== docState.view) refreshXrefs()
    view.focus()
  }
  const list = sourceList(cur?.attrs.src || '', { pick: () => draw(), open: () => ok() !== false && win.close(null) })
  list.fill()
  const win = dialog({
    title: cur ? 'עריכת ציטוט' : 'הוספת ציטוט ממקור',
    size: 'small ref-dialog src-dialog',
    focus: list.box,
    body: el(
      'div',
      {},
      list.box,
      el(
        'div',
        { class: 'src-tools' },
        button('מקור חדש…', () => sourceForm(null, s => (list.fill(), list.pick(s.id))))
      ),
      el('div', { class: 'frm' }, ...row('עמוד', at), ...row('צורת הציטוט', stylePicker(draw)), ...row('תצוגה', sample))
    ),
    buttons: [{ label: cur ? 'עדכון' : 'הוספה', cls: 'pri', click: ok }, { label: 'ביטול' }]
  })
}

/** @param {number | null} [pos] */
export function bibDialog(pos = null) {
  const node = pos == null ? null : docState.view.state.doc.nodeAt(pos),
    at = node ? { pos: /** @type {number} */ (pos), node } : findBlock('bib_block')
  blockDialog('bib_block', at, 'רשימת מקורות', st => [
    ...row(
      'כותרת',
      txt(st.title, v => (st.title = v))
    ),
    ...row(
      '',
      chk(st.all, v => (st.all = v), 'גם מקורות ששמורים בחיבור ולא צוטטו')
    ),
    wideHint('הרשימה נבנית מהמקורות שצוטטו ומתעדכנת לבד. את המקורות מנהלים ב"ניהול מקורות".')
  ])
}
