// חלונית מבנה: כותרות, ביאורים, הערות יתומות
import { el, debounce, stripNikud } from '../util.js'
import { app } from '../ctx.js'
import { TextSelection } from 'prosemirror-state'
import { openNoteById, closeNote } from '../editor/notes.js'
import { orphanKey } from '../editor/plugins.js'
import { StylesPane } from './stylespane.js'

export function createOutline(pane) {
  const tabs = el('div', { class: 'ol-tabs' })
  const tools = el('div', { class: 'ol-tools' })
  const body = el('div', { class: 'ol-body' })
  pane.append(tabs, tools, body)
  const T = [['struct', 'מבנה'], ['notes', 'ביאורים'], ['styles', 'סגנונות'], ['orphans', 'יתומות']]
  const styles = new StylesPane()
  let tab = app.prefs.outlineTab || 'struct'
  const filt = { sys: '', here: false, q: '' }

  function renderTabs() {
    tabs.innerHTML = ''
    for (const [k, n] of T) {
      let label = n
      if (k === 'orphans') { const c = (orphanKey.getState(app.view.state) || { bin: [] }).bin.length; if (c) label += ' (' + c + ')' }
      tabs.append(el('button', { class: 'ol-tab' + (tab === k ? ' active' : ''), onclick: () => { tab = k; app.prefs.outlineTab = k; app.savePrefs(); render() } }, label))
    }
    tabs.append(el('button', { class: 'ol-close', title: 'סגירת החלונית (Ctrl+\\). פתיחה מחדש: ☰ בשורת המצב או בלשונית תצוגה', onclick: () => app.ui.toggleOutline() }, '✕'))
  }

  function render() {
    if (pane.classList.contains('hidden') || !app.view) return
    renderTabs()
    tools.innerHTML = ''
    body.innerHTML = ''
    const doc = app.view.state.doc
    if (tab === 'struct') {
      tools.style.display = 'none'
      const sel = app.view.state.selection.from
      let curId = null
      const items = []
      doc.forEach((n, off) => {
        if (n.type.name === 'heading') { items.push({ n, pos: off }); if (off <= sel) curId = n.attrs.id }
      })
      if (!items.length) body.append(el('div', { class: 'ol-empty' }, 'אין עדיין כותרות. Alt+1 עד Alt+4 יוצרים כותרות.'))
      const heads = app.labelsHeads || new Map()
      for (const it of items) {
        const pre = heads.get(it.n.attrs.id) || ''
        body.append(el('div', {
          class: 'ol-item l' + it.n.attrs.level + (it.n.attrs.id === curId ? ' cur' : ''),
          onclick: () => go(it.pos + 1),
        }, (pre ? pre + ' ' : '') + (it.n.textContent || '(כותרת ריקה)')))
      }
    } else if (tab === 'notes') {
      tools.style.display = ''
      const q = el('input', { type: 'text', placeholder: 'חיפוש בביאורים…', value: filt.q })
      q.addEventListener('input', debounce(() => { filt.q = q.value; renderList() }, 200))
      const s = el('select', {})
      s.append(el('option', { value: '' }, 'כל המערכות'))
      for (const sy of app.meta.systems) s.append(el('option', { value: sy.id }, sy.name))
      s.value = filt.sys
      s.addEventListener('change', () => { filt.sys = s.value; renderList() })
      const here = el('label', { style: { fontSize: '12px', display: 'flex', gap: '3px', alignItems: 'center' } }, el('input', { type: 'checkbox', checked: filt.here || null, onchange: e => { filt.here = e.target.checked; renderList() } }), 'רק בפסקה הנוכחית')
      tools.append(q, s, here)
      renderList()
    } else if (tab === 'styles') {
      styles.render(tools, body)
    } else {
      tools.style.display = 'none'
      const bin = (orphanKey.getState(app.view.state) || { bin: [] }).bin
      if (!bin.length) body.append(el('div', { class: 'ol-empty' }, 'אין ביאורים שעוגנם נמחק. כאשר נמחק טקסט שהיו בו ביאורים, הם יישמרו כאן לטיפול.'))
      for (const b of [...bin].reverse()) {
        const s = app.sys(b.sys)
        body.append(el('div', { class: 'ol-note', style: { '--nc': s.color } },
          el('span', { class: 'sysn' }, s.name + ' · ' + new Date(b.time).toLocaleString('he-IL')),
          el('div', {}, b.text || '(ריק)'),
          el('div', { style: { display: 'flex', gap: '4px', marginTop: '4px' } },
            el('button', { class: 'btn sm', onclick: () => app.ui.restoreOrphan(b) }, 'הצמדה במקום הסמן'),
            el('button', { class: 'btn sm', onclick: () => navigator.clipboard && navigator.clipboard.writeText(b.text) }, 'העתקת הטקסט'),
            el('button', { class: 'btn sm danger', onclick: () => app.ui.dropOrphan(b) }, 'מחיקה סופית'))))
      }
    }
  }

  function renderList() {
    body.innerHTML = ''
    const doc = app.view.state.doc
    let range = null
    if (filt.here) {
      const $f = app.view.state.selection.$from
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
      const s = app.sys(n.attrs.sys)
      const l = app.labels.get(n.attrs.id)
      count++
      if (count > 400) return false
      body.append(el('div', { class: 'ol-note', style: { '--nc': s.color }, onclick: () => { if (app.activeInner) closeNote(app.activeInner); setTimeout(() => openNoteById(n.attrs.id), 10) } },
        el('span', { class: 'sysn' }, s.name),
        el('span', { class: 'lab' }, l ? (l.label || l.mark || '•') : ''),
        text.slice(0, 140) || el('i', { style: { color: '#999' } }, '(ריק)')))
      return true
    })
    if (!count) body.append(el('div', { class: 'ol-empty' }, 'לא נמצאו ביאורים'))
  }

  function go(pos) {
    const v = app.view
    if (app.activeInner) closeNote(app.activeInner)
    v.dispatch(v.state.tr.setSelection(TextSelection.near(v.state.doc.resolve(pos))).scrollIntoView())
    v.focus()
    const dom = v.domAtPos(pos)
    const node = dom.node.nodeType === 1 ? dom.node : dom.node.parentElement
    if (node && node.scrollIntoView) node.scrollIntoView({ block: 'center' })
  }

  const schedule = debounce(() => { if (tab === 'styles' && pane.contains(document.activeElement)) return; render() }, 400)
  app.on('doc', schedule)
  app.on('orphans', schedule)
  app.on('tab', render)
  app.on('selection', debounce(() => { if (tab === 'struct' || (tab === 'styles' && !pane.contains(document.activeElement))) render(); else if (tab === 'notes' && filt.here) renderList() }, 700))
  // פתיחת החלונית בלשונית מסוימת (למשל סגנונות)
  function show(t, focusFind) {
    tab = t; app.prefs.outlineTab = t; app.prefs.outline = true; app.savePrefs(); app.ui.applyLayout(); render()
    if (focusFind) setTimeout(() => pane.querySelector('.sty-q')?.focus(), 30)
  }
  return { render, show }
}
