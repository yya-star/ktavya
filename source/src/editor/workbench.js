// @ts-check
// שולחן עבודה לביאורים: העברת ביאור פתוח למערכת או למקום אחר
import { docState } from '../ctx/doc.js'
import { userPrefs } from '../ctx/prefs.js'
import { services } from '../ctx/services.js'
import { editorHooks } from '../ctx/editor.js'
import { dialog } from '../ui/dom.js'
import { el } from '../util.js'
import { findNote, openNoteById, createNote, closeNote } from './notes.js'
import { ensureSystemsAssigned } from '../doc/model.js'
import { usable } from '../doc/notetypes.js'
const moveManyNotes = () => import('../ui/notes/convertnotes.js').then(m => m.noteTypeDialog())
export function moveNote() {
  const nv = docState.activeInner
  if (!nv) return moveManyNotes()
  const id = nv.node.attrs.id
  const select = el('select', { class: 'rsel' })
  for (const s of docState.meta.systems.filter(
    s => (!s.nestedOnly || nv.outerView !== docState.view) && usable(docState.meta, s.id)
  ))
    select.append(el('option', { value: s.id }, s.name))
  select.value = nv.node.attrs.sys
  dialog({
    title: 'העברת ביאור למערכת',
    size: 'small',
    body: el('label', {}, 'מערכת היעד ', select),
    buttons: [
      {
        label: 'העברה',
        cls: 'pri',
        click: () => {
          const v = docState.view,
            pos = findNote(v.state.doc, id)?.pos
          if (pos == null) return
          const n = v.state.doc.nodeAt(pos)
          closeNote(nv)
          v.dispatch(v.state.tr.setNodeMarkup(pos, null, { ...n.attrs, sys: select.value }))
          setTimeout(() => openNoteById(id), 10)
        }
      },
      { label: 'כמה הערות יחד…', click: () => void setTimeout(moveManyNotes, 0) },
      { label: 'ביטול' }
    ]
  })
}
export function addQuery() {
  let s = docState.meta.systems.find(s => s.role === 'review')
  if (!s) {
    s = {
      ...docState.meta.systems[0],
      id: services.newId('s'),
      role: 'review',
      name: 'טעון בירור',
      edit: 'line',
      key: '',
      open: '',
      close: '',
      color: '#986817',
      markFmt: 'star1',
      labelFmt: 'paren-heb'
    }
    docState.meta.systems.push(s)
    ensureSystemsAssigned(docState.meta)
    editorHooks.metaChanged()
  }
  createNote(docState.activeView(), s.id)
}
export function queries() {
  dialog({
    title: 'בירורים בחיבור',
    body: (host, close) => {
      const showDone = el('input', { type: 'checkbox' }),
        list = el('div', { class: 'query-list' })
      host.append(el('label', {}, showDone, ' הצגת בירורים שהושלמו'), list)
      function draw() {
        list.replaceChildren()
        docState.view.state.doc.descendants(n => {
          if (
            n.type.name !== 'note' ||
            docState.sys(n.attrs.sys).role !== 'review' ||
            (n.attrs.done && !showDone.checked)
          )
            return true
          const done = el('input', { type: 'checkbox', checked: n.attrs.done, title: 'סימון כהושלם' })
          done.onchange = () => {
            const v = docState.view,
              f = findNote(v.state.doc, n.attrs.id)
            if (f) {
              v.dispatch(v.state.tr.setNodeMarkup(f.pos, null, { ...f.node.attrs, done: done.checked }))
              draw()
            }
          }
          list.append(
            el(
              'div',
              { class: 'query-row' },
              done,
              el(
                'button',
                {
                  class: 'btn',
                  onclick: () => {
                    close()
                    if (userPrefs.prefs.view === 'pages') services.ui.setView('split')
                    openNoteById(n.attrs.id)
                  }
                },
                n.textContent || 'בירור ריק'
              )
            )
          )
          return true
        })
        if (!list.children.length) list.textContent = 'אין בירורים ברשימה זו.'
      }
      showDone.onchange = draw
      draw()
    },
    buttons: [{ label: 'סגירה' }]
  })
}
