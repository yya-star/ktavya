// חלונית מבנה: כותרות, ביאורים, הערות יתומות
import { el, debounce, stripNikud } from '../../util.js'
import { tocLevel } from '../../doc/outlinelevel.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { TextSelection } from 'prosemirror-state'
import { openNoteById, closeNote } from '../../editor/notes.js'
import { orphanKey } from '../../editor/plugins.js'
import { StylesPane } from '../styles/stylespane.js'
import { renderComments, openComments } from './commentspane.js'
import { renderFeedback, FEEDBACK_PANE } from './feedbackpane.js'

export function createOutline(pane) {
  const tabs = el('div', { class: 'ol-tabs' })
  const tools = el('div', { class: 'ol-tools' })
  const body = el('div', { class: 'ol-body' })
  pane.append(tabs, tools, body)
  const T = [
    ['struct', 'מבנה'],
    ['notes', 'ביאורים'],
    ['styles', 'סגנונות'],
    ['comments', 'הערות'],
    ['orphans', 'יתומות']
  ] // + הערות מגיה
  if (FEEDBACK_PANE) T.push(['feedback', 'משוב'])
  const styles = new StylesPane()
  let tab = userPrefs.prefs.outlineTab || 'struct'
  const filt = { sys: '', here: false, q: '' }

  const headingSearch = el('input', {
    type: 'search',
    class: 'ol-search',
    placeholder: 'איתור כותרת…',
    'aria-label': 'איתור כותרת במבנה החיבור'
  })
  let headingDoc,
    headings = [],
    currentHeading = null
  headingSearch.oninput = drawHeadings
  headingSearch.onkeydown = e => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      const item = body.querySelector('.ol-item')
      if (item) {
        e.preventDefault()
        e.key === 'Enter' ? item.click() : item.focus()
      }
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      headingSearch.value = ''
      drawHeadings()
      docState.view.focus()
    }
  }
  function drawHeadings() {
    const doc = docState.view.state.doc
    if (doc !== headingDoc) {
      headings = []
      doc.forEach((node, pos) => {
        if (tocLevel(node)) headings.push({ node, pos })
      }) // גם פסקה עם רמת חלוקה
      headingDoc = doc
    }
    const words = stripNikud(headingSearch.value).trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
    const rows = document.createDocumentFragment()
    for (const { node, pos } of headings) {
      const pre = docState.labelsHeads?.get(node.attrs.id) || ''
      const label = (pre ? pre + ' ' : '') + (node.textContent || '(כותרת ריקה)')
      const normalized = stripNikud(label).toLocaleLowerCase()
      if (!words.every(word => normalized.includes(word))) continue
      const row = el(
        'button',
        {
          type: 'button',
          class: 'ol-item l' + tocLevel(node),
          'data-pos': pos,
          onclick: () => {
            if (userPrefs.prefs.view !== 'write' && userPrefs.prefs.view !== 'split') services.ui.setView('write')
            go(pos + 1)
          }
        },
        label
      )
      rows.append(row)
    }
    if (!rows.childElementCount)
      rows.append(
        el(
          'div',
          { class: 'ol-empty', role: 'status' },
          headings.length ? 'אין כותרת מתאימה' : 'אין עדיין כותרות. Alt+1 עד Alt+4 יוצרים כותרות.'
        )
      )
    body.replaceChildren(rows)
    currentHeading = null
    highlightHeading()
  }
  function highlightHeading() {
    if (tab !== 'struct' || pane.classList.contains('hidden')) return
    const at = docState.view.state.selection.from
    let lo = 0,
      hi = headings.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (headings[mid].pos <= at) lo = mid + 1
      else hi = mid
    }
    const pos = headings[lo - 1]?.pos ?? -1
    if (currentHeading === pos) return
    const old = body.querySelector('.cur')
    old?.classList.remove('cur')
    old?.removeAttribute('aria-current')
    const row = body.querySelector('[data-pos="' + pos + '"]')
    row?.classList.add('cur')
    row?.setAttribute('aria-current', 'location')
    currentHeading = pos
  }

  function renderTabs() {
    tabs.innerHTML = ''
    for (const [k, n] of T) {
      let label = n
      if (k === 'orphans') {
        const c = (orphanKey.getState(docState.view.state) || { bin: [] }).bin.length
        if (c) label += ' (' + c + ')'
      }
      if (k === 'comments') {
        const c = openComments()
        if (c) label += ' (' + c + ')'
      }
      tabs.append(
        el(
          'button',
          {
            class: 'ol-tab' + (tab === k ? ' active' : ''),
            title:
              k === 'comments' ? 'הערות מגיה' : k === 'feedback' ? 'משוב לבודקים: הערות על כתביא וצילומי מסך' : null,
            onclick: () => {
              tab = k
              userPrefs.prefs.outlineTab = k
              userPrefs.savePrefs()
              render()
            }
          },
          label
        )
      )
    }
    tabs.append(
      el(
        'button',
        {
          class: 'ol-close',
          title: 'סגירת החלונית (Ctrl+\\). פתיחה מחדש: ☰ בשורת המצב או בלשונית תצוגה',
          onclick: () => services.ui.toggleOutline()
        },
        '✕'
      )
    )
  }

  function render() {
    if (pane.classList.contains('hidden') || !docState.view || !docState.meta) return // לפני שחיבור נטען (בפתיחה) – אין מה להציג; בעבר נפל כאן ועצר את כל הטעינה
    renderTabs()
    tools.innerHTML = ''
    body.innerHTML = ''
    const doc = docState.view.state.doc
    if (tab === 'struct') {
      tools.style.display = ''
      tools.append(headingSearch)
      drawHeadings()
    } else if (tab === 'notes') {
      tools.style.display = ''
      const q = el('input', { type: 'text', placeholder: 'חיפוש בביאורים…', value: filt.q })
      q.addEventListener(
        'input',
        debounce(() => {
          filt.q = q.value
          renderList()
        }, 200)
      )
      const s = el('select', {})
      s.append(el('option', { value: '' }, 'כל המערכות'))
      for (const sy of docState.meta.systems) s.append(el('option', { value: sy.id }, sy.name))
      s.value = filt.sys
      s.addEventListener('change', () => {
        filt.sys = s.value
        renderList()
      })
      const here = el(
        'label',
        { style: { fontSize: '12px', display: 'flex', gap: '3px', alignItems: 'center' } },
        el('input', {
          type: 'checkbox',
          checked: filt.here || null,
          onchange: e => {
            filt.here = e.target.checked
            renderList()
          }
        }),
        'רק בפסקה הנוכחית'
      )
      tools.append(q, s, here)
      renderList()
    } else if (tab === 'styles') {
      styles.render(tools, body)
    } else if (tab === 'comments') {
      renderComments(tools, body)
    } else if (tab === 'feedback') {
      renderFeedback(tools, body)
    } else {
      tools.style.display = 'none'
      const bin = (orphanKey.getState(docState.view.state) || { bin: [] }).bin
      if (!bin.length)
        body.append(
          el(
            'div',
            { class: 'ol-empty' },
            'אין ביאורים שעוגנם נמחק. כאשר נמחק טקסט שהיו בו ביאורים, הם יישמרו כאן לטיפול.'
          )
        )
      for (const b of [...bin].reverse()) {
        const s = docState.sys(b.sys)
        body.append(
          el(
            'div',
            { class: 'ol-note', style: { '--nc': s.color } },
            el('span', { class: 'sysn' }, s.name + ' · ' + new Date(b.time).toLocaleString('he-IL')),
            el('div', {}, b.text || '(ריק)'),
            el(
              'div',
              { style: { display: 'flex', gap: '4px', marginTop: '4px' } },
              el('button', { class: 'btn sm', onclick: () => services.ui.restoreOrphan(b) }, 'הצמדה במקום הסמן'),
              el(
                'button',
                { class: 'btn sm', onclick: () => navigator.clipboard && navigator.clipboard.writeText(b.text) },
                'העתקת הטקסט'
              ),
              el('button', { class: 'btn sm danger', onclick: () => services.ui.dropOrphan(b) }, 'מחיקה סופית')
            )
          )
        )
      }
    }
  }

  function renderList() {
    body.innerHTML = ''
    const doc = docState.view.state.doc
    let range = null
    if (filt.here) {
      const $f = docState.view.state.selection.$from
      if ($f.depth >= 1) range = [$f.before(1), $f.after(1)]
    }
    const q = stripNikud(filt.q.trim())
    let count = 0
    doc.descendants((n, pos) => {
      if (n.type.name !== 'note') return true
      if (filt.sys && n.attrs.sys !== filt.sys) return true
      if (range && (pos < range[0] || pos > range[1])) return true
      const text = n.textContent
      if (q && !stripNikud(text).includes(q)) return true
      const s = docState.sys(n.attrs.sys)
      const l = docState.labels.get(n.attrs.id)
      count++
      if (count > 400) return false
      body.append(
        el(
          'div',
          {
            class: 'ol-note',
            style: { '--nc': s.color },
            onclick: () => {
              if (docState.activeInner) closeNote(docState.activeInner)
              setTimeout(() => openNoteById(n.attrs.id), 10)
            }
          },
          el('span', { class: 'sysn' }, s.name),
          el('span', { class: 'lab' }, l ? l.label || l.mark || '•' : ''),
          text.slice(0, 140) || el('i', { style: { color: '#999' } }, '(ריק)')
        )
      )
      return true
    })
    if (!count) body.append(el('div', { class: 'ol-empty' }, 'לא נמצאו ביאורים'))
  }

  function go(pos) {
    const v = docState.view
    if (docState.activeInner) closeNote(docState.activeInner)
    v.dispatch(v.state.tr.setSelection(TextSelection.near(v.state.doc.resolve(pos))).scrollIntoView())
    v.focus()
    const dom = v.domAtPos(pos)
    const node = dom.node.nodeType === 1 ? dom.node : dom.node.parentElement
    if (node && node.scrollIntoView) node.scrollIntoView({ block: 'center' })
  }

  const schedule = debounce(() => {
    if (tab === 'struct' && !pane.classList.contains('hidden')) {
      drawHeadings()
      return
    }
    if (tab === 'feedback') return // לא תלוי בחיבור; רענון היה מוחק את מה שבתיבה
    if ((tab === 'styles' || tab === 'comments') && pane.contains(document.activeElement)) return
    render()
  }, 400)
  events.on('doc', schedule)
  events.on('orphans', schedule)
  events.on('meta', schedule) // הערות מגיה (נשמרות ב־meta)
  events.on('tab', () => {
    headingSearch.value = ''
    render()
  })
  events.on(
    'selection',
    debounce(() => {
      if (tab === 'struct') highlightHeading()
      else if (tab === 'styles' && !pane.contains(document.activeElement)) render()
      else if (tab === 'notes' && filt.here) renderList()
    }, 700)
  )
  // פתיחת החלונית בלשונית מסוימת (למשל סגנונות)
  function show(t, focusFind) {
    tab = t
    userPrefs.prefs.outlineTab = t
    userPrefs.prefs.outline = true
    userPrefs.savePrefs()
    services.ui.applyLayout()
    render()
    if (focusFind) setTimeout(() => pane.querySelector('.sty-q')?.focus(), 30)
  }
  return { render, show }
}
