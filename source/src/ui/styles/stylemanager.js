import { draftSummary } from './draftsummary.js'
// מנהל הסגנונות: מרכז את עורכי הסגנון הקיימים. בחירה, חיפוש ותצוגה אינם משנים את החיבור.
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { editorHooks } from '../../ctx/editor.js'
import { cssFont } from '../../doc/schema.js'
import { setStyle } from '../../commands.js'
import { selectStyle } from '../../editor/styleselect.js'
import { dialog, confirmDlg } from '../dom.js'
import { chk, num, row, sel, scope } from '../dialogs/controls.js'
import { createStyleEditor, validateStyleFields } from './stylecard.js'
import { createSystemStyleEditor, describeSystem } from './notestyles.js'
import { newStyleFromPara, styleEntries, usedCharStyles, describe } from './stylelist.js'

const GROUPS = [
  ['all', 'כל הסגנונות'],
  ['para', 'פסקאות'],
  ['heading', 'כותרות'],
  ['notes', 'ביאורים'],
  ['char', 'תווים']
]
function entries() {
  const meta = docState.meta,
    S = meta.styles
  const all = styleEntries().map(e => ({ ...e, key: e.kind + ':' + e.id, group: e.kind }))
  const usedC = usedCharStyles()
  const notes = new Map()
  let lead = false
  docState.view.state.doc.descendants(n => {
    if (n.type.name === 'note') notes.set(n.attrs.sys, (notes.get(n.attrs.sys) || 0) + 1)
    if (n.type.name === 'paragraph') {
      const st = S.para[n.attrs.style || meta.settings.defaultStyle || 'body']
      if ((n.attrs.lead ?? st?.lead) || (n.attrs.leadEnd ?? st?.leadEnd)) lead = true
    }
  })
  if (!meta.word) {
    if (S.para.note)
      all.push({
        key: 'notes:body',
        group: 'notes',
        kind: 'para',
        id: 'note',
        name: 'גוף הביאורים',
        st: S.para.note,
        used: notes.size > 0,
        desc: describe(S.para.note)
      })
    for (const sys of meta.systems || [])
      all.push({
        key: 'notes:' + sys.id,
        group: 'notes',
        kind: 'system',
        id: sys.id,
        name: sys.name || sys.id,
        st: sys,
        used: notes.has(sys.id),
        desc: [describeSystem(sys), (notes.get(sys.id) || 0) + ' ביאורים'].filter(Boolean).join(' · ')
      })
  }
  for (const [id, st] of Object.entries(S.chars || {}))
    all.push({
      key: 'char:' + id,
      group: 'char',
      kind: 'char',
      id,
      name: st.name || id,
      st,
      used: id === 'lead' ? lead : usedC.has(id),
      desc: [st.font || 'גופן הפסקה', Math.round((st.scale || 1) * 100) + '%', st.bold ? 'מודגש' : '']
        .filter(Boolean)
        .join(' · ')
    })
  return all
}
function currentKey() {
  const $f = docState.view.state.selection.$from
  for (let d = $f.depth; d >= 0; d--) {
    const n = $f.node(d)
    if (n.type.name === 'heading') return 'heading:h' + n.attrs.level
    if (n.type.name === 'paragraph') return 'para:' + (n.attrs.style || docState.meta.settings.defaultStyle || 'body')
  }
  return ''
}
function charEditor(entry) {
  const st = entry.st,
    draft = { font: st.font || '', bold: !!st.bold, scale: st.scale || 1 }
  const sample = el('p', { class: 'style-specimen' })
  const paint = () => {
    const mark = el(
      'span',
      {
        class: 'style-preview-lead',
        style: {
          fontFamily: cssFont(draft.font),
          fontWeight: draft.bold ? '700' : '400',
          fontSize: draft.scale + 'em',
          letterSpacing: entry.id === 'spaced' ? '.16em' : ''
        }
      },
      'הדברים שנתבארו'
    )
    sample.replaceChildren('לפי ', mark, ' לעיל, אפשר להמשיך ולעיין בפרטי העניין.')
  }
  const set = k => v => {
    draft[k] = v
    paint()
  }
  const scale = num(draft.scale, v => set('scale')(v || 1), 0.05, 0.5, 2)
  scale.required = true
  scale.addEventListener('input', () => scale.dispatchEvent(new Event('change')))
  const body = el(
    'div',
    { class: 'style-ed' },
    el('p', { class: 'style-impact' }, 'עיצוב תו בתוך הטקסט. ההגדרות נשמרות בחיבור.'),
    el(
      'div',
      { class: 'style-ed-main' },
      el(
        'div',
        { class: 'frm' },
        ...row('גופן', sel('font-opt', draft.font, set('font'))),
        ...row('מודגש', chk(draft.bold, set('bold'))),
        ...row('קנה מידה (1 = 100%)', scale)
      )
    ),
    el(
      'div',
      { class: 'style-preview-box' },
      sample,
      el('small', { class: 'style-preview-note' }, 'המחשה בלבד – בתוך פסקה')
    )
  )
  paint()
  return {
    body,
    apply: () => {
      if (!validateStyleFields(body)) return false
      Object.assign(st, draft)
      editorHooks.metaChanged()
      return true
    }
  }
}

function matchesSearch(entry, query) {
  const group = GROUPS.find(x => x[0] === entry.group)?.[1]
  return [entry.name, entry.desc, entry.st.font, group].join(' ').toLocaleLowerCase().includes(query)
}

// חשיפת הסגנון הנערך אינה מחליפה עורך ואינה מאפסת טיוטה או מסנן שעדיין מתאים.
export function revealStyleFilters(active, group, search, only) {
  if (!matchesSearch(active, search.value.trim().toLocaleLowerCase())) search.value = ''
  if (!active.used) only.checked = false
  return group === active.group ? group : 'all'
}

export function openStyleManager(initialKey) {
  if (document.querySelector('.dlg.style-manager')) return
  const ux = userPrefs.prefs.uxSettings !== false
  const visual = userPrefs.prefs.visualStyles !== false
  let all = entries(),
    active = all.find(e => e.key === (initialKey || currentKey())) || all[0]
  if (!active) return
  let group = initialKey?.startsWith('notes:') ? 'notes' : 'all',
    dirty = false,
    editor = null,
    switching = false
  const search = el('input', {
    type: 'search',
    class: 'sm-search',
    placeholder: 'חיפוש לפי שם או גופן',
    'aria-label': 'חיפוש סגנון'
  })
  let diff
  const filter = visual ? el('select', { class: 'sm-kind' }) : el('div', { class: 'style-filter', role: 'group' })
  const changeGroup = id => {
    group = id
    drawList()
  }
  if (visual) filter.addEventListener('change', () => changeGroup(filter.value))
  for (const [id, label] of GROUPS)
    filter.append(
      visual
        ? el('option', { value: id, 'data-kind': id }, label)
        : el('button', { type: 'button', 'data-kind': id, onclick: () => changeGroup(id) }, label)
    )
  filter.setAttribute('aria-label', 'סוג סגנון')
  const only = el('input', { type: 'checkbox' })
  const list = el('div', { class: 'sm-list', role: 'group', 'aria-label': 'סגנונות החיבור' })
  const count = el('span', { class: 'sm-count', role: 'status' })
  const alert = visual
    ? el(
        'div',
        { class: 'sm-filter-alert', hidden: true },
        el(
          'button',
          {
            type: 'button',
            class: 'btn sm',
            onclick: () => {
              group = revealStyleFilters(active, group, search, only)
              drawList()
              const current = list.querySelector('.sm-row.active')
              current?.scrollIntoView({ block: 'nearest' })
              current?.focus({ preventScroll: true })
            }
          },
          'הצגה ברשימה'
        )
      )
    : null
  const title = el('h3', { class: 'sm-title' })
  const context = el('div', { class: 'sm-context' })
  const holder = el('div', { class: 'sm-editor' })
  const status = el('span', { class: 'sm-status', role: 'status' })
  const applyBtn = el(
    'button',
    {
      class: 'btn pri',
      type: 'button',
      onclick: () => {
        if (!dirty || !editor.apply()) return
        dirty = false
        diff?.commit()
        all = entries()
        active = all.find(e => e.key === active.key) || active
        drawList()
        heading()
        update('השינויים הוחלו בחיבור')
      }
    },
    ux ? 'עדכון הסגנון בחיבור' : 'החלת שינויים'
  )
  const revert = el(
    'button',
    {
      class: 'btn',
      type: 'button',
      onclick: () => {
        dirty = false
        drawEditor()
        update('הטיוטה בוטלה')
      }
    },
    'ביטול שינויים'
  )
  const applyStyle = el(
    'button',
    {
      class: 'btn sm',
      type: 'button',
      onclick: async () => {
        const id = active.id
        if (await dlg.close()) setStyle(id)
      }
    },
    ux ? 'החלת הסגנון על הפסקה' : 'החלה על הפסקה'
  )
  const select = el(
    'button',
    {
      class: 'btn sm',
      type: 'button',
      onclick: async () => {
        const id = active.id
        if (await dlg.close()) selectStyle(id)
      }
    },
    'בחירת כל המופעים'
  )
  const update = message => {
    applyBtn.disabled = revert.disabled = !dirty
    status.textContent = message || (dirty ? 'שינויים שלא הוחלו' : 'אין שינויים ממתינים')
    status.classList.toggle('pending', dirty)
  }
  const confirmDiscard = async () =>
    !dirty ||
    (await confirmDlg(
      'שינויים שלא הוחלו',
      'הטיוטה של הסגנון הנוכחי לא הוחלה על החיבור. להמשיך בלי לשמור?',
      'המשך בלי לשמור'
    ))
  const choose = async key => {
    if (key === active.key || switching) return
    switching = true
    try {
      if (!(await confirmDiscard())) return
      active = all.find(e => e.key === key) || active
      dirty = false
      drawList()
      drawEditor()
    } finally {
      switching = false
    }
  }
  function drawList() {
    const q = search.value.trim().toLocaleLowerCase()
    const matches = all.filter(e => (!only.checked || e.used) && matchesSearch(e, q))
    for (const b of filter.children) {
      const id = b.dataset.kind
      const total = matches.filter(e => id === 'all' || e.group === id).length
      b.textContent = GROUPS.find(g => g[0] === id)[1] + ' · ' + total
      if (!visual) b.setAttribute('aria-pressed', String(group === id))
    }
    if (visual) filter.value = group
    const shown = matches.filter(e => group === 'all' || e.group === group)
    count.textContent = shown.length + ' מתוך ' + all.length + ' סגנונות'
    const outside = !shown.some(e => e.key === active.key)
    if ((ux || visual) && outside) count.textContent += ' · עדיין עורכים את ״' + active.name + '״ מחוץ לתוצאות'
    if (alert) {
      alert.hidden = !outside
      if (outside) alert.prepend(count)
      else if (alert.contains(count)) list.before(count)
    }
    list.replaceChildren()
    for (const [key, label] of GROUPS.slice(1)) {
      const rows = shown.filter(e => e.group === key)
      if (!rows.length) continue
      list.append(el('div', { class: 'sm-group' }, label))
      for (const e of rows)
        list.append(
          el(
            'button',
            {
              type: 'button',
              class: 'sm-row' + (e.key === active.key ? ' active' : ''),
              'data-key': e.key,
              'aria-pressed': String(e.key === active.key),
              onclick: () => choose(e.key),
              title: e.name + (e.desc ? '\n' + e.desc : '')
            },
            el(
              'span',
              { class: 'sm-row-head' },
              el('strong', {}, e.name),
              e.used ? el('span', { class: 'sm-used' }, 'בשימוש') : null
            ),
            el('span', { class: 'sm-desc' }, e.desc || 'ללא עיצוב מיוחד')
          )
        )
    }
    if (!shown.length) list.append(el('p', { class: 'hint' }, 'לא נמצאו סגנונות.'))
  }
  function heading() {
    title.textContent = active.name
    context.textContent =
      GROUPS.find(g => g[0] === active.group)?.[1] + ' · ' + (active.used ? 'בשימוש בחיבור' : 'לא זוהה שימוש בחיבור')
    applyStyle.hidden = select.hidden = !['para', 'heading'].includes(active.group)
  }
  let previewOpen = false
  function drawEditor() {
    heading()
    editor =
      active.kind === 'system'
        ? createSystemStyleEditor(active.st, { onBodyStyle: () => choose('notes:body') })
        : active.kind === 'char'
          ? charEditor(active)
          : createStyleEditor(active, { manager: true })
    if (visual) {
      const preview = editor.body.querySelector('.style-preview-box')
      if (preview) {
        const toggle = el(
          'button',
          {
            class: 'btn sm sm-preview-toggle',
            type: 'button',
            'aria-expanded': String(previewOpen),
            onclick: () => {
              previewOpen = !previewOpen
              toggle.setAttribute('aria-expanded', String(previewOpen))
            }
          },
          'תצוגה מקדימה'
        )
        preview.before(toggle)
      }
    }
    diff = editor.draft ? draftSummary(editor) : null
    holder.replaceChildren(...(diff ? [diff.summary] : []), editor.body)
    holder.scrollTop = 0
    const change = () => {
      dirty = true
      diff?.refresh()
      update()
    }
    editor.body.addEventListener('input', change)
    editor.body.addEventListener('change', change)
    update()
  }
  search.addEventListener('input', drawList)
  only.addEventListener('change', drawList)
  const create = el(
    'button',
    {
      type: 'button',
      class: 'btn sm',
      onclick: async () => {
        if (!(await confirmDiscard())) return
        if (await newStyleFromPara()) {
          dirty = false
          all = entries()
          active = all.find(e => e.key === currentKey()) || active
          group = 'all'
          search.value = ''
          only.checked = false
          drawList()
          drawEditor()
          search.focus()
        }
      }
    },
    '＋ סגנון חדש מהפסקה והחלה'
  )
  const advanced = el(
    'button',
    {
      class: 'btn sm',
      type: 'button',
      onclick: async () => {
        if (await dlg.close()) services.ui.settings('styles')
      }
    },
    'טבלת סגנונות מתקדמת'
  )
  const dlg = dialog({
    title: 'מנהל הסגנונות',
    size: 'style-manager',
    focus: search,
    beforeClose: confirmDiscard,
    body: el(
      'div',
      { class: 'sm-workspace' },
      el(
        'aside',
        { class: 'sm-sidebar' },
        search,
        filter,
        el(
          'div',
          { class: 'style-options' },
          el('label', { class: 'sm-only' }, only, 'רק בשימוש'),
          el(
            'button',
            {
              class: 'btn sm',
              type: 'button',
              onclick: () => {
                only.checked = false
                search.value = ''
                group = 'all'
                drawList()
                search.focus()
              }
            },
            'איפוס סינון'
          )
        ),
        count,
        list,
        create
      ),
      el(
        'section',
        { class: 'sm-detail' },
        el(
          'div',
          { class: 'sm-head' },
          el('div', {}, context, title),
          el('div', { class: 'sm-actions' }, applyStyle, select),
          alert
        ),
        holder,
        el('div', { class: 'sm-save' }, status, revert, applyBtn)
      ),
      el(
        'div',
        { class: 'sm-footer' },
        scope('doc'),
        advanced,
        el('button', { class: 'btn', type: 'button', onclick: () => dlg.close() }, 'סגירה')
      )
    )
  })
  drawList()
  drawEditor()
}
