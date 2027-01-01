// שולחן הביאורים – העברה: סימון כמה הערות והעברתן יחד לסוג אחר, ובחירת מקום אחר בגוף להערה אחת
import { undo } from 'prosemirror-history'
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { isReadOnly } from '../../editor/finaldoc.js'
import { moveNotes } from '../../editor/notes/convert.js'
import { moveNoteNode, wordEnd } from '../../editor/markermove.js'
import { noteTypes } from './convertnotes.js'

const button = (label, onclick, cls = 'btn') => el('button', { type: 'button', class: cls, onclick }, label)

/** הודעה עם ביטול. הכפתור מבטל רק אם מאז לא השתנה דבר */
function moved(text) {
  const { doc } = docState.view.state
  services.toast(text, [
    {
      label: 'ביטול',
      run: () => {
        const view = docState.view
        if (view.state.doc === doc) undo(view.state, view.dispatch)
      }
    }
  ])
}

/** הפסקאות שבגוף שיש בהן טקסט, לפי הסדר */
function textBlocks(doc) {
  const out = []
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    if (node.textContent.trim()) out.push({ node, start: pos + 1 })
    return false
  })
  return out
}

const PIECE = /(\s+)|([\p{L}\p{M}\p{N}'"׳״־]+)|./gu
/** המקומות שבפסקה: כל מילה, סימן פיסוק וציון. to – המקום שאחריהם, יחסית לתחילת הפסקה */
function placesIn(block) {
  const out = []
  block.forEach((child, off) => {
    if (child.type.name === 'note') out.push({ note: child, to: off + child.nodeSize })
    else if (child.isText)
      for (const m of child.text.matchAll(PIECE)) {
        const last = out.at(-1),
          to = off + m.index + m[0].length
        if (m[1]) out.push({ text: ' ' })
        // מילה שחלק ממנה מודגש היא מילה אחת
        else if (m[2] && last?.word && last.to === off && !m.index) Object.assign(last, { text: last.text + m[0], to })
        else out.push({ text: m[0], to, word: !!m[2] })
      }
    else out.push({ text: ' ' })
  })
  return out
}

export class DeskMove {
  constructor(desk) {
    this.desk = desk
    this.ids = new Set()
    this.last = null
    this.place = null
    this.bar = el('div', { class: 'desk-move hidden', role: 'group', 'aria-label': 'ההערות המסומנות' })
  }

  /** שינוי שהשולחן עצמו עושה: הרשימה מתעדכנת מיד, והמיקוד שנקבע אחריו נשאר */
  own(change) {
    this.desk.selfChange = true
    try {
      return change()
    } finally {
      this.desk.selfChange = false
      this.desk.render()
    }
  }

  // ---------- כמה ביאורים יחד ----------
  check(card) {
    return el('input', {
      type: 'checkbox',
      class: 'desk-pick',
      checked: this.ids.has(card.id) || null,
      title: 'סימון, כדי להעביר כמה הערות יחד. עם Shift מסמנים גם את כל מה שביניהן',
      'aria-label': 'סימון ההערה',
      onclick: e => this.toggle(card, e.target.checked, e.shiftKey)
    })
  }
  toggle(card, on, range) {
    const cards = this.desk.visibleCards(),
      a = cards.findIndex(c => c.id === this.last),
      b = cards.indexOf(card)
    for (const c of range && a >= 0 ? cards.slice(Math.min(a, b), Math.max(a, b) + 1) : [card]) this.mark(c, on)
    this.last = card.id
    this.show()
  }
  mark(card, on) {
    if (on) this.ids.add(card.id)
    else this.ids.delete(card.id)
    card.headEl.querySelector('.desk-pick').checked = on
  }
  clear() {
    this.ids.clear()
    this.last = null
  }
  /** הפס שמעל הרשימה, כל עוד יש ביאור מסומן */
  show() {
    const { cards } = this.desk
    for (const id of this.ids) if (!cards.has(id)) this.ids.delete(id)
    const n = this.ids.size,
      hidden = [...this.ids].filter(id => cards.get(id).dom.classList.contains('hidden')).length
    this.bar.classList.toggle('hidden', !n)
    if (!n) return this.bar.replaceChildren()
    const to = el(
      'select',
      { class: 'rsel', 'aria-label': 'העברת המסומנות לסוג', disabled: isReadOnly() || null },
      el('option', { value: '' }, 'העברה אל…'),
      ...noteTypes().map(s => el('option', { value: s.id }, s.name))
    )
    to.onchange = () => to.value && this.moveTo(to.value)
    this.bar.replaceChildren(
      el('span', { role: 'status' }, hidden ? `מסומנות: ${n}, מהן מוסתרות בסינון: ${hidden}` : `מסומנות: ${n}`),
      to,
      button('סימון כל המוצגות', () => {
        for (const card of this.desk.visibleCards()) this.mark(card, true)
        this.show()
      }),
      button('ניקוי הסימון', () => {
        for (const card of cards.values()) this.mark(card, false)
        this.show()
      })
    )
  }
  moveTo(sysId) {
    const name = docState.sys(sysId).name,
      first = [...this.ids][0],
      { moved: n, skipped } = this.own(() => moveNotes(this.ids, sysId)),
      rest = skipped ? ` ${skipped} נשארו, כי יש בתוכן הערה פנימית.` : ''
    if (!n) {
      this.show()
      return services.toast(rest.trim() || `ההערות המסומנות כבר בסוג "${name}"`)
    }
    for (const card of this.desk.cards.values()) this.mark(card, false)
    this.show()
    this.desk.cards.get(first)?.headEl.querySelector('.desk-pick').focus()
    moved(`הערות שעברו אל "${name}": ${n}.${rest}`)
  }

  // ---------- מקום אחר לביאור אחד ----------
  placeButton(card) {
    return el(
      'button',
      {
        type: 'button',
        class: 'desk-place-btn',
        title: 'בחירת מילה אחרת בטקסט, וההערה תעמוד אחריה',
        disabled: isReadOnly() || null,
        onclick: () => this.openPlace(card)
      },
      'שינוי מקום'
    )
  }
  closePlace() {
    this.place?.remove()
    this.place = null
  }
  openPlace(card) {
    const open = this.place?.parentElement === card.dom
    this.closePlace()
    if (open) return
    const blocks = () => textBlocks(docState.view.state.doc),
      count = blocks().length,
      pos = card.getPos(),
      text = el('div', {
        class: 'desk-place-text',
        tabindex: 0,
        translate: 'no',
        role: 'listbox',
        'aria-label': 'המילים שבפסקה'
      }),
      close = () => {
        this.closePlace()
        card.headEl.querySelector('.desk-place-btn').focus()
      }
    let at = blocks().findIndex(b => pos >= b.start && pos < b.start + b.node.content.size),
      here = -1,
      words = []
    const light = i => {
      words[here]?.classList.remove('at')
      here = Math.max(0, Math.min(words.length - 1, i))
      words[here]?.classList.add('at')
      words[here]?.scrollIntoView({ block: 'nearest' })
    }
    // המקום מחושב בזמן הלחיצה, כי אפשר לערוך ביאורים בשולחן בזמן שהפסקה פתוחה
    const choose = i => {
      const { node, start } = blocks()[at],
        target = placesIn(node).filter(p => p.to)[i]
      if (!target || target.note?.attrs.id === card.id) return
      const view = docState.view
      if (!this.own(() => moveNoteNode(view, card.getPos(), wordEnd(view.state.doc, start + target.to)))) return close()
      const now = this.desk.cards.get(card.id)
      now.dom.scrollIntoView({ block: 'center' })
      now.headEl.querySelector('.desk-place-btn').focus()
      moved('ההערה עברה למקום החדש.')
    }
    const draw = () => {
      words = []
      here = -1
      text.replaceChildren(
        ...placesIn(blocks()[at].node).map(p => {
          if (!p.to) return p.text
          const i = words.length,
            own = p.note?.attrs.id === card.id,
            label = p.note && docState.labels.get(p.note.attrs.id),
            word = el(
              'span',
              { class: `w${p.note ? ' ref' : ''}${own ? ' own' : ''}`, role: 'option', onclick: () => choose(i) },
              own ? '●' : p.note ? label?.mark || label?.label || '•' : p.text
            )
          if (own) here = i
          words.push(word)
          return word
        })
      )
      prev.disabled = at <= 0
      next.disabled = at >= count - 1
    }
    const step = by => {
        at += by
        draw()
        light(0)
        text.focus()
      },
      prev = button('לפסקה הקודמת', () => step(-1)),
      next = button('לפסקה הבאה', () => step(1))
    text.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft') light(here + 1)
      else if (e.key === 'ArrowRight') light(here - 1)
      else if (e.key === 'Enter') choose(here)
      else if (e.key === 'Escape') close()
      else return
      e.preventDefault()
      e.stopPropagation()
    })
    if (at < 0) at = 0
    draw()
    this.place = el(
      'div',
      { class: 'desk-place' },
      el('div', {}, 'לוחצים על מילה, וההערה עוברת אל אחריה. ● – המקום שלה עכשיו.'),
      text,
      el('div', { class: 'desk-place-foot' }, prev, next, button('סגירה', close))
    )
    card.ctxEl.after(this.place)
    light(here)
    text.focus()
  }
}
