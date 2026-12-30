// הגדרות › מערכות הערות
// (הוצא מתוך חלון ההגדרות; ctx = { meta, changed, setTab } מהחלון)
// רשימה וטופס (Master-Detail) – מימין רשימת המערכות (צבע, שם, תפקיד, סדר, הוספה), משמאל כל ההגדרות של המערכת הנבחרת (systemform.js)
import { el, clone } from '../../../util.js'
import { docState } from '../../../ctx/doc.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { services } from '../../../ctx/services.js'
import { ROLES, ensureSystemsAssigned } from '../../../doc/model.js'
import { keyName } from '../../../editor/notes.js'
import { systemForm } from './systemform.js'
import { innerTabs } from '../innertabs.js'
import { systemPreview } from './systempreview.js'
import { systemPages } from './systempages.js'
import { sel, fontOpts, row } from '../controls.js'

const filters = new WeakMap()
const previewVisibility = new WeakMap()
export function selectNoteSystem(id) {
  selId = id
  if (docState.meta) filters.delete(docState.meta)
}
let selId = null // המערכת הנבחרת נשמרת בין ציורים של הלשונית

function notesIn(s) {
  let used = 0
  docState.view.state.doc.descendants(n => {
    if (n.type.name === 'note' && n.attrs.sys === s.id) used++
    return true
  })
  if (
    (docState.tab._keys.orphanKey.getState(docState.view.state)?.bin || []).some(b =>
      JSON.stringify(b.json).includes(JSON.stringify(s.id))
    )
  )
    used++
  return used
}

export function tSystems(c, redraw, ctx) {
  const { meta, changed } = ctx
  const lab = !!userPrefs.prefs.lookLab
  const organized = !!ctx.organized && userPrefs.prefs.visualNoteDialogs !== false && !lab
  const keyboard = lab || ctx.ux
  if (!organized)
    c.append(
      el(
        'div',
        { class: 'hint' },
        lab
          ? 'כל מערכת ממוספרת בנפרד. שינויים בהגדרות חלים על החיבור הנוכחי.'
          : 'כל מערכת ממוספרת בנפרד, ומשויכת למדור בעימוד. אותו קיצור פותח וסוגר את הביאור. עריכה: ״כמו כולם״ משתמש בצורה האחידה שבהגדרות › כתיבה; אפשר לבחור למערכת צורה משלה.'
      )
    )
  // שמות המדורים מעל ההערות (בעימוד הספר) ושם המערכת על קו המפריד – גופן אחד לכל החיבור
  const sharedFont = el(
    'div',
    { class: 'frm' },
    ...row(
      'גופן שמות המדורים',
      Object.assign(
        sel(fontOpts, meta.settings.noteTitleFont, v => {
          if (v) meta.settings.noteTitleFont = v
          else delete meta.settings.noteTitleFont
          changed()
        }),
        { id: 'note-title-font' }
      )
    )
  )
  if (!organized) c.append(sharedFont)
  const list = meta.systems
  const counts = new Map()
  if (lab)
    docState.view.state.doc.descendants(n => {
      if (n.type.name === 'note') counts.set(n.attrs.sys, (counts.get(n.attrs.sys) || 0) + 1)
    })
  if (!list.some(s => s.id === selId)) selId = list[0]?.id || null
  const move = (i, d) => {
    const j = i + d
    if (j < 0 || j >= list.length) return
    list.splice(j, 0, list.splice(i, 1)[0])
    changed()
    redraw()
  }
  const addSystem = () => {
    const id = 's' + Math.random().toString(36).slice(2, 6)
    const n = list.length + 1
    list.push({
      ...clone(list[0] || {}),
      id,
      name: 'מערכת ' + n,
      role: 'other',
      key: n <= 9 ? 'Mod-' + n : '',
      markFmt: 'num',
      labelFmt: 'num',
      color: '#555555',
      open: '',
      close: '',
      edit: 'default'
    })
    ensureSystemsAssigned(meta)
    selId = id
    filters.delete(meta)
    changed()
    redraw()
  }
  const side = el(
    'div',
    { class: 'sys-list', role: 'listbox', 'aria-label': 'מערכות ההערות' },
    ...list.map((s, i) =>
      el(
        'div',
        {
          class: 'sys-item' + (s.id === selId ? ' cur' : ''),
          role: 'option',
          'data-system-id': s.id,
          tabindex: keyboard ? '0' : null,
          onkeydown: keyboard
            ? e => {
                if (e.target !== e.currentTarget) return
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  e.currentTarget.click()
                } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
                  e.preventDefault()
                  const rows = [...e.currentTarget.parentElement.querySelectorAll('.sys-item:not([hidden])')]
                  const i = rows.indexOf(e.currentTarget)
                  const j =
                    e.key === 'Home'
                      ? 0
                      : e.key === 'End'
                        ? rows.length - 1
                        : (i + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length
                  rows[j]?.focus()
                }
              }
            : null,
          'aria-selected': String(s.id === selId),
          onclick: e => {
            const byKey = e.detail === 0 && keyboard
            selId = s.id
            redraw()
            if (byKey) {
              const selected = document.querySelector('.sys-item.cur')
              if (selected instanceof HTMLElement) selected.focus()
            }
          }
        },
        el('span', { class: 'sys-color', style: { background: s.color } }),
        el(
          'span',
          { class: 'sys-name' },
          el('b', {}, s.name || '(בלי שם)'),
          el('small', {}, (ROLES[s.role] || '') + (s.key ? ' · ' + keyName(s.key) : '')),
          lab ? el('small', { class: 'sys-count' }, (counts.get(s.id) || 0) + ' ביאורים בחיבור') : null
        ),
        el(
          'span',
          { class: 'sys-ord' },
          el(
            'button',
            {
              class: 'btn sm',
              title: 'הזזה למעלה',
              disabled: i ? null : true,
              onclick: e => {
                e.stopPropagation()
                move(i, -1)
              }
            },
            '▲'
          ),
          el(
            'button',
            {
              class: 'btn sm',
              title: 'הזזה למטה',
              disabled: i < list.length - 1 ? null : true,
              onclick: e => {
                e.stopPropagation()
                move(i, 1)
              }
            },
            '▼'
          )
        )
      )
    ),
    el(
      'button',
      {
        class: 'btn sys-add',
        onclick: addSystem
      },
      '+ מערכת חדשה'
    )
  )
  if (lab || (organized && list.length > 5)) {
    const search = el('input', {
      type: 'search',
      class: 'sys-search',
      placeholder: 'שם מערכת, תפקיד או קיצור',
      'aria-label': 'חיפוש מערכת',
      value: filters.get(meta) || ''
    })
    const empty = el('div', { class: 'sys-empty hint', role: 'status' })
    const apply = () => {
      const q = search.value.trim().toLowerCase()
      filters.set(meta, search.value)
      let n = 0
      for (const r of side.querySelectorAll('.sys-item')) {
        r.hidden = q && !r.textContent.toLowerCase().includes(q)
        if (!r.hidden) n++
      }
      empty.textContent = n ? n + ' מתוך ' + list.length + ' מערכות' : 'לא נמצאו מערכות'
    }
    search.addEventListener('input', apply)
    side.prepend(search, empty)
    apply()
  }
  const s = list.find(x => x.id === selId)
  const detail = el('div', { class: 'sys-detail' })
  if (s) {
    let paint = () => {}
    const form = systemForm(
      meta,
      s,
      () => {
        changed()
        paint()
      },
      redraw,
      organized
    )
    if (lab || organized) {
      const { node, update } = systemPreview(meta, s)
      paint = () => {
        update()
        const subtitle = side.querySelector('.sys-item.cur .sys-name small')
        if (subtitle) subtitle.textContent = (ROLES[s.role] || '') + (s.key ? ' · ' + keyName(s.key) : '')
      }
      if (organized) systemPages(form)
      else {
        const pages = []
        for (const child of [...form.children]) {
          if (child.matches('h4.frm-sec')) pages.push([child.textContent, []])
          else pages.at(-1)?.[1].push(child)
        }
        if (pages.length) {
          form.classList.remove('frm', 'frm2')
          form.classList.add('sys-form-tabbed')
          form.replaceChildren(innerTabs(pages, 'note-system-settings'))
        }
      }
      detail.append(
        el(
          'div',
          { class: 'sys-heading' },
          el(
            'div',
            { class: 'sys-heading-title' },
            el('span', { class: 'sys-color', style: { background: s.color } }),
            el('strong', {}, s.name || '(בלי שם)')
          ),
          el(
            'div',
            { class: 'sys-heading-meta' },
            (ROLES[s.role] || '') +
              (lab ? ' · ' + (counts.get(s.id) || 0) + ' ביאורים' : s.key ? ' · ' + keyName(s.key) : '')
          )
        )
      )
      if (organized) {
        const summary = el('summary', {}, 'תצוגת המערכת', el('small', {}, 'המחשה בלבד'))
        const disclosure = el(
          'details',
          {
            class: 'sys-sample-disclosure',
            open: (previewVisibility.get(meta) ?? matchMedia('(min-width: 821px)').matches) || null
          },
          summary,
          node
        )
        summary.addEventListener('click', () => previewVisibility.set(meta, !disclosure.open))
        form.prepend(disclosure)
      } else detail.append(node)
    }
    detail.append(
      form,
      el(
        'div',
        { class: 'sys-del' },
        el(
          'button',
          {
            class: 'btn sm danger',
            title: 'רק אם אין בה הערות',
            onclick: () => {
              const used = notesIn(s)
              if (used) {
                services.toast(`במערכת זו ${used} הערות – אי אפשר למחוק. אפשר לשנות לה שם או להסתיר את המדור.`)
                return
              }
              const i = list.indexOf(s)
              list.splice(i, 1)
              for (const sec of meta.layout.sections) sec.systems = sec.systems.filter(x => x !== s.id)
              selId = list[Math.min(i, list.length - 1)]?.id || null
              changed()
              redraw()
            }
          },
          '✕ מחיקת המערכת'
        )
      )
    )
  }
  if (organized) {
    const choose = el(
      'select',
      { class: 'sys-select', 'aria-label': 'בחירת סוג הערה' },
      ...list.map(s => el('option', { value: s.id }, s.name || '(בלי שם)'))
    )
    choose.value = selId || ''
    choose.onchange = () => {
      selId = choose.value
      filters.delete(meta)
      redraw()
    }
    const i = list.findIndex(s => s.id === selId)
    const narrow = el(
      'div',
      { class: 'sys-narrow' },
      choose,
      el('button', { class: 'btn sm', title: 'הזזה למעלה', disabled: i <= 0, onclick: () => move(i, -1) }, '▲'),
      el(
        'button',
        { class: 'btn sm', title: 'הזזה למטה', disabled: i < 0 || i === list.length - 1, onclick: () => move(i, 1) },
        '▼'
      ),
      el('button', { class: 'btn sm', onclick: addSystem }, '+ מערכת חדשה')
    )
    c.append(
      el('div', { class: 'sys-md sys-organized' }, narrow, side, detail),
      el('details', { class: 'sys-shared' }, el('summary', {}, 'הגדרות משותפות לכל סוגי ההערות'), sharedFont)
    )
  } else c.append(el('div', { class: 'sys-md' + (lab ? ' sys-manager' : '') }, side, detail))
}
