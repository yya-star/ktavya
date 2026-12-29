// הערות שוליים בתחתית דף הכתיבה, כמו ב־Word: כל ביאור במערכת מסוג "הערות שוליים" (role: foot)
// מוצג עם המספר שלו מתחת לטקסט. לחיצה פותחת את ההערה לעריכה במקומה. אין כאן עותק של התוכן: הכול נגזר מהעץ.
import { el, debounce } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { events } from '../../ctx/events.js'
import { openNoteById } from '../../editor/notes.js'

export class FootnoteArea {
  constructor(paper) {
    this.box = el('div', { class: 'paper-foot', 'aria-label': 'הערות שוליים' })
    paper.append(this.box)
    this.lastDoc = null
    this.refresh = debounce(() => this.render(), 200)
    for (const ev of ['doc', 'tab', 'meta']) events.on(ev, this.refresh)
  }
  render() {
    const doc = docState.view?.state.doc
    if (!doc || (doc === this.lastDoc && !this.metaChanged())) return
    this.lastDoc = doc
    const foot = new Set((docState.meta?.systems || []).filter(s => s.role === 'foot').map(s => s.id))
    const notes = []
    doc.descendants(n => {
      if (n.type.name === 'note') {
        if (foot.has(n.attrs.sys)) notes.push(n)
        return false
      }
      return true
    })
    this.box.replaceChildren()
    this.box.hidden = !notes.length
    if (!notes.length) return
    this.box.append(el('div', { class: 'pf-rule' }))
    for (const n of notes) {
      const lab = docState.labels.get(n.attrs.id)
      const row = el(
        'div',
        { class: 'pf-row', title: 'לחיצה לעריכת ההערה' },
        el(
          'span',
          { class: 'pf-lab', style: { color: docState.sys(n.attrs.sys).color } },
          lab ? lab.label || lab.mark || '' : ''
        ),
        el('span', { class: 'pf-text' }, n.textContent || '(הערה ריקה)')
      )
      row.addEventListener('mousedown', e => {
        e.preventDefault()
        openNoteById(n.attrs.id)
      })
      this.box.append(row)
    }
  }
  metaChanged() {
    const sig = JSON.stringify(docState.meta?.systems?.map(s => [s.id, s.role]))
    const ch = sig !== this.sig
    this.sig = sig
    return ch
  }
}
