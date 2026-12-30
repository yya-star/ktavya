// חלונית הערה תחתונה (מצב עריכה "panel"): עורך הביאור נפתח בתחתית חלון הכתיבה
import { docState } from '../../ctx/doc.js'
import { el } from '../../util.js'
import { closeNote, keyName } from '../../editor/notes.js'
import { groupBadge } from '../../editor/notes/groups.js'
import { makeSysNameEditable } from '../../editor/notes/rename.js'

export class NotePanel {
  constructor() {
    this.head = el('div', { class: 'note-panel-head' })
    this.body = el('div', { class: 'note-panel-body' })
    this.el = el('div', { class: 'note-panel' }, this.head, this.body)
  }

  // מחזיר את התיבה שבה ייבנה עורך הביאור
  open(nv, sys) {
    this.head.innerHTML = ''
    const l = docState.labels.get(nv.node.attrs.id)
    this.el.style.setProperty('--nc', sys.color)
    this.head.append(
      groupBadge(sys),
      (() => {
        const b = el('b', { style: { color: sys.color } }, sys.name)
        makeSysNameEditable(b, sys.id, () => nv.innerView?.focus())
        return b
      })(),
      el(
        'button',
        {
          class: 'pw-lab',
          title: 'חזרה לציון',
          onmousedown: e => e.preventDefault(),
          onclick: () => closeNote(nv),
          style: { fontFamily: '"Frank Ruhl Libre"', fontWeight: 700 }
        },
        l ? l.label : ''
      ),
      el(
        'span',
        { class: 'hint', style: { margin: 0, marginInlineStart: 'auto' } },
        'Esc או ' + keyName(sys.key) + ' לחזרה לטקסט'
      ),
      el(
        'button',
        {
          class: 'np-close',
          onmousedown: e => {
            e.preventDefault()
            closeNote(nv)
          }
        },
        '✕'
      )
    )
    this.body.innerHTML = ''
    const box = el('div', { class: 'note-panel-body-inner' })
    box.classList.add('note-panel-body')
    this.body.append(box)
    this.el.classList.add('open')
    return box
  }

  close() {
    this.el.classList.remove('open')
    this.body.innerHTML = ''
  }
}
