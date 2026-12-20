// Search and page through notes without changing the document or its numbering.
import { docState } from '../../ctx/doc.js'
import { el, stripNikud } from '../../util.js'
import { openNoteById, closeNote } from '../../editor/notes.js'
import { events } from '../../ctx/events.js'

const PAGE_SIZE = 100
const normalize = text => stripNikud(text).toLocaleLowerCase()
const paragraphAt = $pos => {
  for (let d = $pos.depth; d > 0; d--)
    if ($pos.node(d).isTextblock && $pos.node(d).type.name !== 'note') return $pos.before(d)
  return null
}

export class NoteList {
  constructor() {
    this.filters = { sys: '', query: '', here: false, empty: false }
    this.limit = PAGE_SIZE
    this.lastDoc = null
    this.entries = []
  }

  selectSystem(sys) {
    this.filters.sys = sys
    this.filters.query = ''
    this.filters.here = false
    this.filters.empty = false
    this.limit = PAGE_SIZE
  }

  scan(doc) {
    if (doc === this.lastDoc) return this.entries
    const entries = []
    doc.descendants((node, pos) => {
      if (node.type.name !== 'note') return true
      const text = node.textContent
      // A container with an embedded note or non-text content is not empty.
      const empty =
        !text.trim() &&
        !Array.from({ length: node.childCount }, (_, i) => node.child(i)).some(
          child => !child.isText && child.type.name !== 'hard_break'
        )
      entries.push({
        id: node.attrs.id,
        sys: node.attrs.sys,
        paragraph: paragraphAt(doc.resolve(pos)),
        text,
        normalized: normalize(text),
        empty
      })
      return true
    })
    this.entries = entries
    this.lastDoc = doc
    return entries
  }

  attach(tools, body) {
    this.tools = tools
    this.body = body
    tools.style.display = ''
    const update = () => {
      this.limit = PAGE_SIZE
      this.paint()
    }
    const query = el('input', {
      type: 'search',
      class: 'nl-query',
      placeholder: 'חיפוש בביאורים…',
      'aria-label': 'חיפוש בביאורים',
      oninput: e => {
        this.filters.query = e.target.value
        update()
      }
    })
    query.value = this.filters.query
    query.onkeydown = e => {
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        e.preventDefault()
        const first = body.querySelector('.nl-result')
        if (e.key === 'Enter') first?.click()
        else first?.focus()
      }
    }
    this.system = el('select', {
      class: 'nl-system',
      'aria-label': 'מערכת ביאורים',
      onchange: e => {
        this.filters.sys = e.target.value
        update()
      }
    })
    const tick = (key, label) =>
      el(
        'label',
        { class: 'nl-check' },
        el('input', {
          type: 'checkbox',
          checked: this.filters[key],
          'data-note-filter': key,
          onchange: e => {
            this.filters[key] = e.target.checked
            update()
          }
        }),
        label
      )
    this.status = el('div', { class: 'nl-count', role: 'status', 'aria-live': 'polite' })
    tools.replaceChildren(
      query,
      this.system,
      el('div', { class: 'nl-filters' }, tick('here', 'רק בפסקה הנוכחית'), tick('empty', 'ריקים בלבד')),
      this.status
    )
    this.systemOptions()
    this.paint()
  }

  systemOptions() {
    if (!this.system?.isConnected) return
    const systems = docState.meta.systems
    const key = JSON.stringify(systems.map(s => [s.id, s.name]))
    if (key !== this.systemKey || !this.system.options.length) {
      this.system.replaceChildren(
        el('option', { value: '' }, 'כל המערכות'),
        ...systems.map(s => el('option', { value: s.id }, s.name))
      )
      this.systemKey = key
    }
    if (this.filters.sys && !systems.some(s => s.id === this.filters.sys)) this.filters.sys = ''
    this.system.value = this.filters.sys
  }

  refresh() {
    this.systemOptions()
    this.paint(true)
  }

  paint(preserveScroll = false) {
    if (!docState.view || !this.system?.isConnected) return
    const doc = docState.view.state.doc,
      entries = this.scan(doc)
    const { sys, query, here, empty } = this.filters
    const paragraph = paragraphAt(docState.view.state.selection.$from)
    const words = normalize(query).trim().split(/\s+/).filter(Boolean)
    const found = entries.filter(
      e =>
        (!sys || e.sys === sys) &&
        (!here || (paragraph !== null && e.paragraph === paragraph)) &&
        (!empty || e.empty) &&
        words.every(word => e.normalized.includes(word))
    )
    const shown = Math.min(this.limit, found.length)
    this.status.textContent =
      'מוצגים ' +
      shown +
      ' מתוך ' +
      found.length +
      ' · ' +
      found.filter(e => e.empty).length +
      ' ריקים' +
      (entries.length !== found.length ? ' · סה״כ בחיבור ' + entries.length : '')
    const tab = docState.tab
    const rows = found.slice(0, this.limit).map(entry => {
      const system = docState.sys(entry.sys),
        l = docState.labels.get(entry.id)
      const row = el(
        'button',
        {
          type: 'button',
          class: 'ol-note nl-result',
          'data-note-id': entry.id,
          onclick: () => {
            if (docState.tab !== tab) return
            if (docState.activeInner) closeNote(docState.activeInner)
            setTimeout(() => {
              if (docState.tab === tab) openNoteById(entry.id)
            }, 10)
          }
        },
        el('span', { class: 'sysn' }, system.name),
        el('span', { class: 'lab' }, l?.label || l?.mark || '•'),
        entry.text.slice(0, 180) || el('i', {}, '(ריק)')
      )
      row.style.setProperty('--nc', system.color)
      return row
    })
    if (!found.length) rows.push(el('div', { class: 'ol-empty' }, 'לא נמצאו ביאורים'))
    if (shown < found.length)
      rows.push(
        el(
          'button',
          {
            type: 'button',
            class: 'btn nl-more',
            onclick: () => {
              const firstNew = found[shown]?.id
              this.limit += PAGE_SIZE
              this.paint(true)
              Array.from(this.body.querySelectorAll('.nl-result'))
                .find(b => b.getAttribute('data-note-id') === firstNew)
                ?.focus()
            }
          },
          'הצגת ' + Math.min(PAGE_SIZE, found.length - shown) + ' נוספים'
        )
      )
    const position = preserveScroll ? this.body.scrollTop : 0
    const focused = document.activeElement?.getAttribute('data-note-id')
    this.body.replaceChildren(...rows)
    this.body.scrollTop = position
    if (focused)
      Array.from(this.body.querySelectorAll('.nl-result'))
        .find(b => b.getAttribute('data-note-id') === focused)
        ?.focus({ preventScroll: true })
  }
}

export function showSystemNotes(sys = '') {
  events.emit('show-system-notes', sys)
}
