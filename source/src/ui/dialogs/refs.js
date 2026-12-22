// חלונות ההפניות – קישור (Ctrl+K), הפניה צולבת, סימון ערך למפתח, מפתח עניינים, תוכן עניינים.
// כל חלון עובד על העורך שבו היה הסמן כשנפתח (גם בתוך ביאור). היעדים – doc/targets.js.
import { NodeSelection, TextSelection } from 'prosemirror-state'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { el, newId, stripNikud } from '../../util.js'
import { schema } from '../../doc/schema.js'
import { listTargets, targetText } from '../../doc/targets.js'
import { dialog } from '../dom.js'
import { sel, txt, chk, row } from './controls.js'
import { insertBlock } from '../../commands/insert.js'

const KINDS = [
  ['heading', 'כותרות'],
  ['seif', 'סעיפים ממוספרים'],
  ['note', 'ביאורים'],
  ['bookmark', 'סימניות']
]

// בורר יעד מקובץ לפי סוג, עם חיפוש. רשימה מעוצבת (כמו בורר הגופנים) במקום select size=10; חצים ו־Enter במקלדת
function targetPicker(targets, cur) {
  const ux = userPrefs.prefs.uxReferences !== false
  const list = el('div', { class: 'ref-list', tabindex: '0', role: 'listbox' })
  const status = el('div', { class: 'hint ref-status', role: 'status', style: { overflowWrap: 'anywhere' } })
  // סימנייה וכותרת יכולות להפנות לאותו מזהה. שומרים את השורה שנבחרה, גם כשהסינון מסתיר אותה.
  let chosen = targets.find(t => t.id === cur)
  const options = new Map()
  const prefix = ux ? newId('ref-') : null
  const sync = () => {
    if (!ux) return
    const active = list.querySelector('.ref-row.cur')
    if (active) list.setAttribute('aria-activedescendant', active.id)
    else list.removeAttribute('aria-activedescendant')
    status.textContent = chosen
      ? 'היעד שנבחר — ' + chosen.label + (active ? '' : ' (מוסתר בסינון)')
      : cur
        ? 'היעד המקורי חסר. בחרו יעד אחר.'
        : 'בחרו יעד מהרשימה.'
    const ok = list.closest('.dlg')?.querySelector('.dlg-foot .pri')
    if (ok) ok.disabled = !chosen && !list.closest('[hidden]')
  }
  const pick = row => {
    for (const r of list.querySelectorAll('.ref-row.cur')) {
      r.classList.remove('cur')
      if (ux) r.setAttribute('aria-selected', 'false')
    }
    row.classList.add('cur')
    row.setAttribute('aria-selected', 'true')
    chosen = options.get(row)
    sync()
    row.scrollIntoView({ block: 'nearest' })
  }
  const normalize = s => (ux ? stripNikud(s).toLowerCase() : s)
  const fill = () => {
    const q = normalize(search.value.trim())
    list.replaceChildren()
    options.clear()
    for (const [k, name] of KINDS) {
      if (kind?.value && kind.value !== k) continue
      const items = targets.filter(t => t.kind === k && (!q || normalize(t.label).includes(q)))
      if (!items.length) continue
      list.append(el('div', { class: 'ref-group' }, name))
      for (const t of items) {
        const current = ux ? t === chosen : t.id === cur
        const r = el(
          'div',
          {
            class: 'ref-row' + (current ? ' cur' : ''),
            role: 'option',
            id: ux ? prefix + '-' + options.size : null,
            'aria-selected': ux ? String(current) : null,
            'data-id': t.id,
            title: t.label,
            style: { paddingInlineStart: 10 + 14 * Math.max(0, (t.level || 1) - 1) + 'px' }
          },
          t.label
        )
        options.set(r, t)
        r.addEventListener('click', () => pick(r))
        list.append(r)
      }
    }
    if (!options.size)
      list.append(
        el(
          'div',
          { class: 'ref-empty' },
          targets.length ? 'לא נמצא יעד' : 'אין עדיין כותרות, סעיפים ממוספרים, ביאורים או סימניות'
        )
      )
    sync()
    if (ux) list.querySelector('.ref-row.cur')?.scrollIntoView({ block: 'nearest' })
  }
  list.addEventListener('keydown', e => {
    if (ux && e.key === 'Enter' && list.querySelector('.ref-row.cur')) {
      e.preventDefault()
      list.closest('.dlg')?.querySelector('.dlg-foot .pri')?.click()
      return
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    const rows = [...options.keys()]
    if (!rows.length) return
    const i = rows.findIndex(r => r.classList.contains('cur'))
    pick(rows[Math.max(0, Math.min(rows.length - 1, i < 0 ? 0 : i + (e.key === 'ArrowDown' ? 1 : -1)))])
    e.preventDefault()
  })
  const search = el('input', {
    type: 'search',
    placeholder: 'חיפוש יעד…',
    style: { width: '100%', minWidth: ux ? 0 : '', marginBottom: '4px' }
  })
  const kind = ux ? sel([['', 'כל הסוגים'], ...KINDS], '', fill) : null
  if (ux) {
    search.setAttribute('aria-label', 'חיפוש יעד')
    kind.setAttribute('aria-label', 'סוג היעד')
    list.setAttribute('aria-label', 'יעדים בחיבור')
  }
  search.addEventListener('input', fill)
  search.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') {
      list.focus()
      if (!ux || !list.querySelector('.ref-row.cur'))
        list.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }))
      e.preventDefault()
    }
  })
  fill()
  const fields = ux
    ? el('div', { class: 'ref-filters', style: { display: 'flex', alignItems: 'start', gap: '6px' } }, search, kind)
    : search
  return {
    body: el(
      'div',
      { class: 'ref-picker', style: { gridColumn: '1 / -1', minWidth: ux ? 0 : '' } },
      fields,
      list,
      ux ? status : null
    ),
    target: () => chosen?.id ?? (ux ? null : cur),
    sync,
    mounted: () => {
      sync()
      list.querySelector('.ref-row.cur')?.scrollIntoView({ block: 'nearest' })
    }
  }
}

const nodeAtSel = (state, name) =>
  state.selection instanceof NodeSelection && state.selection.node.type.name === name ? state.selection.node : null

// טווח הקישור שתחת הסמן (להסרה/עריכה)
function linkRange(state) {
  const type = schema.marks.link,
    { $from, from, to } = state.selection
  if (from !== to) {
    let m = null
    state.doc.nodesBetween(from, to, n => {
      m = m || type.isInSet(n.marks)
    })
    return m ? { from, to, mark: m } : null
  }
  const parent = $from.parent,
    idx = $from.index()
  const hit = i => i >= 0 && i < parent.childCount && type.isInSet(parent.child(i).marks)
  let i = hit(idx) ? idx : hit(idx - 1) ? idx - 1 : -1
  if (i < 0) return null
  const mark = type.isInSet(parent.child(i).marks)
  let a = i,
    b = i
  while (a > 0 && mark.isInSet(parent.child(a - 1).marks)) a--
  while (b < parent.childCount - 1 && mark.isInSet(parent.child(b + 1).marks)) b++
  const start = $from.start()
  let pos = start
  for (let k = 0; k < a; k++) pos += parent.child(k).nodeSize
  let end = pos
  for (let k = a; k <= b; k++) end += parent.child(k).nodeSize
  return { from: pos, to: end, mark }
}

export function linkDialog() {
  const view = docState.activeView(),
    state = view.state
  const cur = linkRange(state)
  const sel0 = cur || { from: state.selection.from, to: state.selection.to }
  const st = {
    kind: cur?.mark.attrs.to ? 'in' : 'url',
    href: cur?.mark.attrs.href || '',
    text: state.doc.textBetween(sel0.from, sel0.to, ' ')
  }
  const targets = listTargets(docState.view.state.doc, docState.meta)
  const urlPart = el(
    'div',
    { class: 'frm' },
    ...row(
      'כתובת',
      txt(
        st.href,
        v => {
          st.href = v.trim()
        },
        { placeholder: 'https://…', dir: 'ltr', style: { width: '100%' } }
      )
    )
  )
  const picker = targetPicker(targets, cur?.mark.attrs.to || null)
  const inPart = el('div', { class: 'frm' }, picker.body)
  const show = () => {
    urlPart.hidden = st.kind !== 'url'
    inPart.hidden = st.kind !== 'in'
    picker.sync()
  }
  const body = el(
    'div',
    {},
    el(
      'div',
      { class: 'frm' },
      ...row(
        'טקסט להצגה',
        txt(
          st.text,
          v => {
            st.text = v
          },
          { style: { width: '100%' } }
        )
      ),
      ...row(
        'קישור אל',
        sel(
          [
            ['url', 'כתובת אינטרנט / דוא״ל'],
            ['in', 'מקום בתוך החיבור']
          ],
          st.kind,
          v => {
            st.kind = v
            show()
          }
        )
      )
    ),
    urlPart,
    inPart,
    el('div', { class: 'hint' }, 'בעריכה: Ctrl+לחיצה על הקישור פותחת אותו. בייצוא ל־Word נשמר כקישור אמיתי.')
  )
  show()
  const ok = () => {
    let href = null,
      to = null
    if (st.kind === 'url') {
      href = st.href
      if (!href) return false
      if (!/^[a-z]+:/i.test(href)) href = (href.includes('@') ? 'mailto:' : 'https://') + href
    } else {
      to = picker.target()
      if (!to) return false
    }
    const mark = schema.marks.link.create({ href, to })
    const v = view,
      tr = v.state.tr
    const text = st.text || href || targets.find(t => t.id === to)?.text || 'קישור'
    const original = v.state.doc.textBetween(sel0.from, sel0.to, ' ')
    if (sel0.from === sel0.to || text !== original) {
      const marks = v.state.doc
        .resolve(sel0.from)
        .marks()
        .filter(m => m.type !== schema.marks.link)
      tr.replaceWith(sel0.from, sel0.to, schema.text(text, [...marks, mark]))
      tr.setSelection(TextSelection.create(tr.doc, sel0.from + text.length))
    } else tr.removeMark(sel0.from, sel0.to, schema.marks.link).addMark(sel0.from, sel0.to, mark)
    v.dispatch(tr.scrollIntoView())
    v.focus()
  }
  /** @type {Array<{label:string,cls?:string,click?:()=>void|boolean}>} */
  const buttons = [{ label: cur ? 'עדכון' : 'הוספה', cls: 'pri', click: ok }]
  if (cur)
    buttons.push({
      label: 'הסרת הקישור',
      click: () => {
        removeLink(view)
      }
    })
  buttons.push({ label: 'ביטול' })
  dialog({ title: cur ? 'עריכת קישור' : 'הוספת קישור', size: 'small ref-dialog', body, buttons })
  picker.mounted()
}

export function removeLink(view = docState.activeView()) {
  const r = linkRange(view.state)
  if (!r) return false
  view.dispatch(view.state.tr.removeMark(r.from, r.to, schema.marks.link))
  view.focus()
  return true
}

// הפניה צולבת: עריכה כשהסמן על הפניה קיימת
export function xrefDialog() {
  const view = docState.activeView()
  const cur = nodeAtSel(view.state, 'xref')
  const st = { show: cur?.attrs.show || 'text' }
  const targets = listTargets(docState.view.state.doc, docState.meta)
  const picker = targetPicker(targets, cur?.attrs.to || null)
  const body = el(
    'div',
    { class: 'frm' },
    ...row(
      'להציג',
      sel(
        [
          ['text', 'הטקסט של היעד'],
          ['num', 'המספר (סעיף / כותרת / ביאור)'],
          ['page', 'מספר העמוד']
        ],
        st.show,
        v => {
          st.show = v
        }
      )
    ),
    picker.body,
    el(
      'div',
      { class: 'hint', style: { gridColumn: '1 / -1' } },
      'ההפניה מתעדכנת לבד כשהיעד משתנה או זז. מספר העמוד מתמלא בתצוגת העמודים ובהדפסה.'
    )
  )
  const ok = () => {
    const to = picker.target()
    if (!to) return false
    const t = targets.find(x => x.id === to)
    const node = schema.nodes.xref.create({
      to,
      show: st.show,
      cache: st.show === 'page' ? '' : targetText(t, st.show)
    })
    const tr = view.state.tr.replaceSelectionWith(node, false)
    view.dispatch(tr.scrollIntoView())
    view.focus()
  }
  dialog({
    title: cur ? 'עריכת הפניה צולבת' : 'הפניה צולבת',
    focus: userPrefs.prefs.uxReferences !== false ? () => body.querySelector('input[type=search]') : undefined,
    size: 'small ref-dialog',
    body,
    buttons: [{ label: cur ? 'עדכון' : 'הוספה', cls: 'pri', click: ok }, { label: 'ביטול' }]
  })
  picker.mounted()
}

// סימון ערך במפתח: ברירת המחדל – הטקסט המסומן
export function indexEntryDialog() {
  const view = docState.activeView(),
    state = view.state
  const cur = nodeAtSel(state, 'index_entry')
  const st = cur
    ? { ...cur.attrs }
    : {
        term: state.doc.textBetween(state.selection.from, state.selection.to, ' ').trim().slice(0, 80),
        sub: null,
        see: null
      }
  const body = el(
    'div',
    { class: 'frm' },
    ...row(
      'ערך',
      txt(
        st.term,
        v => {
          st.term = v.trim()
        },
        { style: { width: '100%' } }
      )
    ),
    ...row(
      'תת־ערך',
      txt(
        st.sub,
        v => {
          st.sub = v.trim() || null
        },
        { style: { width: '100%' }, placeholder: '(לא חובה)' }
      )
    ),
    ...row(
      'ראה',
      txt(
        st.see,
        v => {
          st.see = v.trim() || null
        },
        { style: { width: '100%' }, placeholder: 'הפניה לערך אחר במקום מספר (לא חובה)' }
      )
    ),
    el(
      'div',
      { class: 'hint', style: { gridColumn: '1 / -1' } },
      'הסימון אינו נראה בהדפסה. המפתח עצמו נבנה מכל הסימונים: הוספה › מפתח עניינים.'
    )
  )
  const ok = () => {
    if (!st.term) return false
    const node = schema.nodes.index_entry.create(st)
    const tr = view.state.tr
    if (cur) tr.replaceSelectionWith(node, false)
    else tr.insert(view.state.selection.to, node)
    view.dispatch(tr.scrollIntoView())
    view.focus()
  }
  dialog({
    title: cur ? 'עריכת ערך במפתח' : 'סימון ערך למפתח',
    size: 'small ref-dialog',
    body,
    buttons: [{ label: cur ? 'עדכון' : 'סימון', cls: 'pri', click: ok }, { label: 'ביטול' }]
  })
}

// מפתח עניינים / תוכן עניינים: pos = בלוק קיים (עריכה בלחיצה כפולה) או null להוספה
function blockDialog(type, pos, title, fields) {
  const view = docState.view
  const n = pos != null ? view.state.doc.nodeAt(pos) : nodeAtSel(view.state, type)
  if (pos == null && n) pos = view.state.selection.from
  const st = { ...schema.nodes[type].create().attrs, ...(n ? n.attrs : {}) }
  const body = el('div', { class: 'frm' }, ...fields(st))
  const ok = () => {
    const attrs = { ...st, id: n ? n.attrs.id : newId() }
    if (n) {
      const tr = view.state.tr.setNodeMarkup(pos, null, attrs)
      tr.setSelection(NodeSelection.create(tr.doc, pos))
      view.dispatch(tr)
    } else insertBlock(schema.nodes[type].create(attrs))
    view.focus()
  }
  dialog({
    title: n ? title + ' – אפשרויות' : title,
    size: 'small ref-dialog',
    body,
    buttons: [{ label: n ? 'עדכון' : 'הוספה', cls: 'pri', click: ok }, { label: 'ביטול' }]
  })
}

export const indexDialog = (pos = null) =>
  blockDialog('index_block', pos, 'מפתח עניינים', st => [
    ...row(
      'כותרת',
      txt(st.title, v => {
        st.title = v
      })
    ),
    ...row(
      'מספרים לפי',
      sel(
        [
          ['page', 'עמודים'],
          ['seif', 'סימנים / כותרות']
        ],
        st.by,
        v => {
          st.by = v
        }
      )
    ),
    ...row(
      'טורים',
      sel(
        [
          ['1', '1'],
          ['2', '2'],
          ['3', '3']
        ],
        st.cols,
        v => {
          st.cols = +v
        }
      )
    ),
    el(
      'div',
      { class: 'hint', style: { gridColumn: '1 / -1' } },
      'הערכים נאספים מכל סימוני "ערך במפתח" בגוף ובביאורים, וממוינים לפי א״ב.'
    )
  ])

export const tocDialog = (pos = null) =>
  blockDialog('toc', pos, 'תוכן עניינים', st => [
    ...row(
      'כותרת',
      txt(st.title, v => {
        st.title = v
      })
    ),
    ...row(
      'רמות כותרת',
      sel(
        [
          ['1', '1'],
          ['2', '2'],
          ['3', '3'],
          ['4', '4']
        ],
        st.depth,
        v => {
          st.depth = +v
        }
      )
    ),
    ...row(
      '',
      chk(
        st.pages,
        v => {
          st.pages = v
        },
        'מספרי עמודים'
      )
    ),
    ...row(
      '',
      chk(
        st.dots,
        v => {
          st.dots = v
        },
        'נקודות מוליכות'
      )
    )
  ])
