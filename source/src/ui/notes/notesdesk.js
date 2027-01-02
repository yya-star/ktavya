// שולחן הביאורים: עריכת כל הביאורים ברצף, כל אחד עם ההקשר שלו בגוף.
// מיועד למי שמתמקד בכתיבת ההערות. כל שינוי נכתב ישר לחיבור (אותו עץ, אותו Undo).
import { flatBackspace, noteBreak, noteEnter, noteLinePlugin } from '../../editor/flatedit.js'
import { fixedFormatPlugin } from '../../editor/fixedformat.js'
import { bracketLivePlugin } from '../../editor/bracketlive.js'
import { EditorState, TextSelection, Plugin } from 'prosemirror-state'
import { EditorView } from 'prosemirror-view'
import { StepMap } from 'prosemirror-transform'
import { undo, redo } from 'prosemirror-history'
import { keydownHandler } from 'prosemirror-keymap'
import { baseKeymap } from 'prosemirror-commands'
import { el, debounce, stripNikud } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { editorHooks } from '../../ctx/editor.js'
import { events } from '../../ctx/events.js'
import { NoteView, keyName } from '../../editor/notes.js'
import { refreshNoteLabels } from '../../editor/plugins.js'
import { clipboardProps } from '../../editor/clipattrs.js'
import { isReadOnly, refusesEdit } from '../../editor/finaldoc.js'
import { trackComposePlugin } from '../../editor/track/compose.js'
import { noteEdit, tracked } from '../../editor/track/dispatch.js'
import { DeskMove } from './deskmove.js'

const CTX_WORDS = 14

function deskButton(node, label, run) {
  node.setAttribute('role', 'button')
  node.setAttribute('aria-label', label)
  node.tabIndex = 0
  node.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    e.stopPropagation()
    run()
  })
}

// כל הביאורים שבגוף (לא המקוננים – הם נערכים בתוך ההורה שלהם), לפי הסדר
function bodyNotes(doc) {
  const out = []
  doc.descendants((n, pos, parent) => {
    if (n.type.name === 'note') {
      out.push({ node: n, pos, parent })
      return false
    }
    return true
  })
  return out
}
function findPos(doc, id) {
  let at = null
  doc.descendants((n, pos) => {
    if (at != null) return false
    if (n.type.name === 'note') {
      if (n.attrs.id === id) at = pos
      return false
    }
    return true
  })
  return at
}
function wordsTail(t, n) {
  const w = t.split(/\s+/).filter(Boolean)
  return (w.length > n ? '… ' : '') + w.slice(-n).join(' ')
}
function wordsHead(t, n) {
  const w = t.split(/\s+/).filter(Boolean)
  return w.slice(0, n).join(' ') + (w.length > n ? ' …' : '')
}

// ההקשר בגוף: המילים שלפני הציון, ה"עוגן" (המילה או הטווח המסומן) והמילים שאחריו
function context(doc, pos) {
  const $p = doc.resolve(pos)
  const para = $p.parent,
    start = $p.start()
  let before = '',
    after = ''
  para.forEach((c, off) => {
    const at = start + off
    const txt = c.isText ? c.text : c.type.name === 'hard_break' ? ' ' : ''
    if (at < pos) before += txt
    else if (at > pos) after += txt
  })
  const m = before.match(/(\S+)\s*$/)
  const anchor = m ? m[1] : ''
  const pre = m ? before.slice(0, before.length - m[0].length) : before
  return { pre: wordsTail(pre, CTX_WORDS), anchor, post: wordsHead(after, 8), heading: headingFor(doc, pos) }
}
function headingFor(doc, pos) {
  let h = null
  doc.forEach((n, off) => {
    if (off < pos && n.type.name === 'heading') h = n.textContent
  })
  return h
}

const selectedId = () => (docState.activeInner?.isDesk ? docState.activeInner.id : null)

// ---------- כרטיס: ביאור אחד בשולחן, עם עורך משלו שכותב ישר לחיבור ----------
class Card {
  constructor(desk, node, pos) {
    this.desk = desk
    this.id = node.attrs.id
    this.node = node
    this.outerView = docState.view
    this.isDesk = true
    this.dom = el('div', { class: 'desk-card', 'data-nid': this.id })
    this.ctxEl = el('div', { class: 'desk-ctx', title: 'לחיצה: מעבר למקום בגוף' })
    if (userPrefs.prefs.uxNotes !== false) {
      const go = () => desk.gotoBody(this.id)
      deskButton(this.ctxEl, 'מעבר לציון הביאור בגוף החיבור', go)
      this.ctxEl.addEventListener('click', e => {
        if (e.detail === 0) go()
      })
    }
    this.headEl = el('div', { class: 'desk-card-head' })
    this.mount = el('div', { class: 'desk-editor' })
    this.dom.append(this.headEl, this.ctxEl, this.mount)
    this.installDrag()
    this.ctxEl.addEventListener('mousedown', e => {
      if (e.button === 0) {
        e.preventDefault()
        desk.gotoBody(this.id)
      }
    })
    this.innerView = new EditorView(this.mount, {
      state: EditorState.create({
        doc: node,
        plugins: [
          new Plugin({ props: { handleKeyDown: this.keyHandler() } }),
          noteLinePlugin,
          fixedFormatPlugin,
          bracketLivePlugin,
          trackComposePlugin
        ]
      }),
      dispatchTransaction: tr => this.dispatchInner(tr),
      nodeViews: { note: (n, v, g) => new NoteView(n, v, g) },
      editable: () => !isReadOnly(),
      attributes: () => ({
        class: 'note-editor ky-doc',
        dir: 'rtl',
        spellcheck: userPrefs.prefs?.spellcheck ? 'true' : 'false',
        'data-sys': this.node.attrs.sys,
        'data-note-id': this.id
      }),
      handleTextInput: (view, from, to, text) => editorHooks.triggerInput(view, text),
      handleDOMEvents: {
        focus: () => {
          docState.activeInner = this
          this.dom.classList.add('cur')
          desk.showBody(this.id)
          events.emit('selection', 'focus')
          return false
        },
        blur: () => {
          this.dom.classList.remove('cur')
          return false
        }
      },
      ...clipboardProps,
      handlePaste: editorHooks.handlePaste,
      transformPasted: editorHooks.transformPasted,
      transformPastedHTML: (html, view) => editorHooks.transformPastedHTML(html, view)
    })
    this.update(node, pos)
  }

  // סדר המטפלים: שינוי סדר (Alt+חץ) לפני הפקודות הכלליות, ואז מקשי השולחן והמקשים הבסיסיים
  keyHandler() {
    const desk = this.desk
    const keys = keydownHandler({
      'Mod-z': () => undo(docState.view.state, docState.view.dispatch),
      'Mod-y': () => redo(docState.view.state, docState.view.dispatch),
      'Shift-Mod-z': () => redo(docState.view.state, docState.view.dispatch),
      Enter: noteEnter,
      Backspace: flatBackspace,
      'Shift-Enter': noteBreak,
      ArrowDown: state => NotesDesk.atEdge(state, 1) && desk.focusSibling(this, 1, 'start'),
      ArrowUp: state => NotesDesk.atEdge(state, -1) && desk.focusSibling(this, -1, 'end'),
      'Mod-Enter': () => desk.focusSibling(this, 1, 'end'),
      Tab: () => desk.focusSibling(this, 1, 'end', null, userPrefs.prefs.uxNotes !== false),
      'Shift-Tab': () => desk.focusSibling(this, -1, 'end', null, userPrefs.prefs.uxNotes !== false),
      Escape: () => {
        desk.gotoBody(this.id)
        return true
      }
    })
    const base = keydownHandler(baseKeymap)
    const order = keydownHandler({
      'Alt-ArrowUp': () => {
        desk.moveBy(this, -1)
        return true
      },
      'Alt-ArrowDown': () => {
        desk.moveBy(this, 1)
        return true
      }
    })
    // Ctrl+Enter בכרטיס = לביאור הבא (כמו שכתוב בשולחן). קודם הקיצור הכללי "מעבר עמוד" תפס אותו ראשון
    const deskFirst = keydownHandler({ 'Mod-Enter': () => desk.focusSibling(this, 1, 'end') })
    return (v, e) => order(v, e) || deskFirst(v, e) || services.handleKey(v, e) || keys(v, e) || base(v, e)
  }

  // גרירה לשינוי סדר: התוכן עובר בין הביאורים של אותה מערכת, הציונים נשארים במקומם
  installDrag() {
    const desk = this.desk,
      dom = this.dom
    const source = () => {
      const from = desk.dragId && desk.cards.get(desk.dragId)
      return from && from !== this && from.node.attrs.sys === this.node.attrs.sys ? from : null
    }
    const isAfter = e => {
      const r = dom.getBoundingClientRect()
      return e.clientY > r.top + r.height / 2
    }
    dom.addEventListener('dragstart', e => {
      if (!e.target.closest?.('.desk-grip')) {
        e.preventDefault()
        return
      }
      desk.dragId = this.id
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', this.id)
      dom.classList.add('dragging')
    })
    dom.addEventListener('dragend', () => {
      desk.dragId = null
      dom.classList.remove('dragging')
      desk.list
        .querySelectorAll('.drop-before,.drop-after')
        .forEach(x => x.classList.remove('drop-before', 'drop-after'))
    })
    dom.addEventListener('dragover', e => {
      if (!source()) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      const after = isAfter(e)
      dom.classList.toggle('drop-after', after)
      dom.classList.toggle('drop-before', !after)
    })
    dom.addEventListener('dragleave', () => dom.classList.remove('drop-before', 'drop-after'))
    dom.addEventListener('drop', e => {
      const from = source()
      dom.classList.remove('drop-before', 'drop-after')
      if (!from) return
      e.preventDefault()
      desk.reorder(from.id, this.id, isAfter(e))
    })
  }

  getPos() {
    return findPos(docState.view.state.doc, this.id)
  }
  outerRoot() {
    return docState.view
  }
  sysCfg() {
    return docState.sys(this.node.attrs.sys)
  }
  close() {}
  next() {
    this.desk.focusSibling(this, 1, 'end', this.node.attrs.sys)
  }

  update(node, pos) {
    this.node = node
    const s = this.sysCfg()
    this.dom.style.setProperty('--nc', s.color)
    const lab = docState.labels.get(this.id)
    const c = context(docState.view.state.doc, pos)
    this.headEl.innerHTML = ''
    this.headEl.append(
      this.desk.moving.check(this),
      el(
        'span',
        { class: 'desk-grip', draggable: 'true', title: 'גרירה לשינוי הסדר בתוך המערכת (או Alt+חץ למעלה/למטה)' },
        '⋮⋮'
      ),
      el('span', { class: 'desk-sys' }, s.name),
      el('span', { class: 'desk-lab' }, lab ? lab.label : ''),
      el('span', { class: 'desk-h' }, c.heading || ''),
      el('span', { class: 'desk-n' }, node.textContent.trim() ? '' : 'ריק'),
      this.desk.moving.placeButton(this)
    )
    this.ctxEl.innerHTML = ''
    this.ctxEl.append(
      el('span', {}, c.pre + ' '),
      el('b', { class: 'desk-anchor' }, c.anchor),
      el('span', { class: 'desk-mark' }, lab ? lab.mark || '' : ''),
      el('span', {}, ' ' + c.post)
    )
    if (!this.innerView.state.doc.eq(node)) {
      // עדכון מבחוץ (ביטול, שינוי בגוף) – מחליפים את התוכן ושומרים את מיקום הסמן ככל האפשר
      const sel = this.innerView.state.selection
      let st = EditorState.create({ doc: node, plugins: this.innerView.state.plugins })
      const at = Math.min(sel.from, node.content.size + 1)
      try {
        st = st.apply(st.tr.setSelection(TextSelection.near(st.doc.resolve(Math.max(1, at)))))
      } catch (e) {}
      this.innerView.updateState(st)
    }
    refreshNoteLabels(this.mount)
  }

  // עריכה בכרטיס עוברת כצעדים ממופים לעורך הראשי (אותו Undo)
  dispatchInner(tr) {
    if (refusesEdit(tr)) return
    const { state, transactions } = this.innerView.state.applyTransaction(tracked(this.innerView.state, tr))
    this.innerView.updateState(state)
    const pos = this.getPos()
    if (pos == null || !transactions.some(t => t.docChanged)) {
      events.emit('selection')
      return
    }
    const outerTr = noteEdit(docState.view, tr)
    const offset = StepMap.offset(pos + 1)
    for (const t of transactions) for (const step of t.steps) outerTr.step(step.map(offset))
    this.desk.selfChange = true
    try {
      docState.view.dispatch(outerTr)
    } finally {
      this.desk.selfChange = false
    }
    this.node = docState.view.state.doc.nodeAt(pos)
    const empty = !this.node.textContent.trim()
    this.headEl.querySelector('.desk-n').textContent = empty ? 'ריק' : ''
    events.emit('selection')
  }

  destroy() {
    this.innerView.destroy()
    this.dom.remove()
  }
}

export class NotesDesk {
  constructor(pane) {
    this.head = el('div', { class: 'desk-head' })
    this.list = el('div', { class: 'desk-list' })
    this.side = el('div', { class: 'desk-body', 'aria-label': 'גוף החיבור' })
    this.main = el('div', { class: 'desk-main' }, this.list, this.side)
    this.dragId = null
    this.filt = { sys: userPrefs.prefs.deskSys || '', q: '', empty: false }
    this.cards = new Map() // id -> card
    this.moving = new DeskMove(this)
    pane.append(this.head, this.moving.bar, this.main)
    this.selfChange = false
    this._active = false
    this.bodyOn = userPrefs.prefs.deskBody !== false
    this.bodyDoc = null
    // שינוי בחיבור שלא בא מהשולחן (ביטול, עריכה בגוף, החלפת לשונית) – מעדכנים
    this.refresh = debounce(() => this.refreshNow(), 60)
    this.bodyRefresh = debounce(() => {
      if (this._active && this.bodyOn) this.redrawBody()
    }, 400)
    events.on('doc', () => {
      if (!this.selfChange) this.refresh()
      else this.bodyRefresh()
    })
    events.on('meta', () => {
      if (this._active) this.render()
    })
    events.on('tab', () => {
      this.moving.clear()
      this.destroyCards()
      if (this._active) this.render()
    })
  }

  get active() {
    return this._active
  }

  show() {
    this._active = true
    this.render()
    // מתחילים בביאור שליד הסמן בגוף, או בראשון
    const sel = docState.view.state.selection.from
    let target = null
    for (const c of this.visibleCards()) {
      const p = c.getPos()
      if (p != null && p >= sel - 1) {
        target = c
        break
      }
    }
    target = target || this.visibleCards().at(-1)
    if (target) setTimeout(() => this.focusCard(target, 'end'), 0)
  }

  hide() {
    this._active = false
    if (docState.activeInner?.isDesk) docState.activeInner = null
    this.destroyCards()
    this.list.innerHTML = ''
  }

  destroyCards() {
    for (const c of this.cards.values()) c.destroy()
    this.cards.clear()
  }

  // ---------- ניווט ----------
  static atEdge(state, dir) {
    const { $head, empty } = state.selection
    if (!empty) return false
    return dir > 0 ? $head.pos >= state.doc.content.size - 1 : $head.pos <= 1
  }
  visibleCards() {
    return [...this.list.querySelectorAll('.desk-card:not(.hidden)')]
      .map(d => this.cards.get(d.dataset.nid))
      .filter(Boolean)
  }
  focusSibling(card, dir, where, systemId, allowExit = false) {
    const sequence = this.visibleCards().filter(item => !systemId || item.node.attrs.sys === systemId)
    const index = sequence.indexOf(card)
    if (index < 0) return true
    const next = sequence[index + dir]
    if (!next) return !allowExit
    this.focusCard(next, where)
    return true
  }
  focusCard(card, where = 'end') {
    const iv = card.innerView
    const sel = where === 'start' ? TextSelection.atStart(iv.state.doc) : TextSelection.atEnd(iv.state.doc)
    iv.dispatch(iv.state.tr.setSelection(sel))
    iv.focus()
    card.dom.scrollIntoView({ block: 'nearest' })
  }
  gotoBody(id) {
    const pos = findPos(docState.view.state.doc, id)
    services.ui.setView(
      userPrefs.prefs.prevView && userPrefs.prefs.prevView !== 'notes' ? userPrefs.prefs.prevView : 'write'
    )
    if (pos == null) return
    const v = docState.view
    v.dispatch(
      v.state.tr
        .setSelection(TextSelection.near(v.state.doc.resolve(pos + v.state.doc.nodeAt(pos).nodeSize)))
        .scrollIntoView()
    )
    v.focus()
  }

  // ---------- שינוי סדר ----------
  // הסדר של ביאורים נקבע לפי מקום הציון בגוף. "הזזה" מעבירה את תוכן הביאור למקום אחר ברצף של אותה מערכת,
  // ושאר התכנים זזים מקום אחד. הציונים בגוף לא זזים. כל ההזזה היא צעד אחד ב־Undo.
  reorder(fromId, toId, after) {
    const doc = docState.view.state.doc
    const sys = this.cards.get(fromId).node.attrs.sys
    const slots = bodyNotes(doc).filter(x => x.node.attrs.sys === sys)
    const ids = slots.map(x => x.node.attrs.id)
    const i = ids.indexOf(fromId)
    let j = ids.indexOf(toId)
    if (i < 0 || j < 0) return
    const contents = slots.map(x => x.node.content)
    const [moved] = contents.splice(i, 1)
    if (j > i) j--
    contents.splice(after ? j + 1 : j, 0, moved)
    const tr = docState.view.state.tr
    for (let k = slots.length - 1; k >= 0; k--) {
      if (contents[k] === slots[k].node.content) continue
      const { pos, node } = slots[k]
      tr.replaceWith(pos + 1, pos + node.nodeSize - 1, contents[k])
    }
    if (!tr.docChanged) return
    const target = ids[contents.indexOf(moved)]
    docState.view.dispatch(tr)
    this.render()
    const c = this.cards.get(target)
    if (c) setTimeout(() => this.focusCard(c, 'end'), 0)
    services.toast('סדר הביאורים עודכן. Ctrl+Z מבטל.')
  }
  moveBy(card, dir) {
    const seq = bodyNotes(docState.view.state.doc)
      .filter(x => x.node.attrs.sys === card.node.attrs.sys)
      .map(x => x.node.attrs.id)
    const i = seq.indexOf(card.id),
      j = i + dir
    if (i < 0 || j < 0 || j >= seq.length) return
    this.reorder(card.id, seq[j], dir > 0)
  }

  // ---------- הגוף לצד השולחן ----------
  openFromBody(id) {
    const card = this.cards.get(id)
    if (card && !card.dom.classList.contains('hidden')) return this.focusCard(card, 'end')
    if (userPrefs.prefs.uxNotes === false) return
    const tab = docState.tab
    services.toast('הסינון מסתיר את הביאור.', [
      {
        label: 'ניקוי הסינון ומעבר לביאור',
        run: () => {
          if (!this._active || docState.tab !== tab || findPos(docState.view.state.doc, id) == null) return
          this.filt = { sys: '', q: '', empty: false }
          userPrefs.prefs.deskSys = ''
          userPrefs.savePrefs()
          this.render()
          const target = this.cards.get(id)
          if (target) this.focusCard(target, 'end')
        }
      }
    ])
  }
  drawBody() {
    const doc = docState.view.state.doc,
      side = this.side
    if (this.bodyDoc === doc) return
    this.bodyDoc = doc
    side.innerHTML = ''
    const inline = (node, host) =>
      node.forEach(c => {
        if (c.isText) host.append(c.text)
        else if (c.type.name === 'hard_break') host.append(el('br'))
        else if (c.type.name === 'note') {
          const lab = docState.labels.get(c.attrs.id),
            s = docState.sys(c.attrs.sys)
          const ref = el(
            'sup',
            {
              class: 'desk-ref',
              'data-nid': c.attrs.id,
              title: s.name + ' – לחיצה לעריכה',
              style: { '--nc': s.color }
            },
            lab ? lab.mark || lab.label || '•' : '•'
          )
          const open = () => this.openFromBody(c.attrs.id)
          if (userPrefs.prefs.uxNotes !== false) deskButton(ref, 'עריכת ' + s.name + ' ' + ref.textContent, open)
          ref.addEventListener('click', open)
          host.append(ref)
        } else host.append(c.textContent)
      })
    doc.forEach(n => {
      if (n.isTextblock) {
        const p = el(n.type.name === 'heading' ? 'h4' : 'p', {})
        inline(n, p)
        side.append(p)
      } else
        n.descendants(c => {
          if (c.isTextblock) {
            const p = el('p', { class: 'sub' })
            inline(c, p)
            side.append(p)
            return false
          }
          return true
        })
    })
  }
  showBody(id) {
    if (!this.bodyOn) return
    const side = this.side
    this.drawBody()
    side.querySelectorAll('.desk-ref.cur').forEach(x => x.classList.remove('cur'))
    const ref = id && side.querySelector('.desk-ref[data-nid="' + CSS.escape(id) + '"]')
    if (ref) {
      ref.classList.add('cur')
      const p = ref.parentElement
      const top = p.offsetTop - side.clientHeight / 3
      side.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
    }
  }
  redrawBody() {
    this.bodyDoc = null
    this.showBody(selectedId())
  }
  setBody(on) {
    this.bodyOn = on
    userPrefs.prefs.deskBody = on
    userPrefs.savePrefs()
    this.main.classList.toggle('with-body', on)
    if (on) this.redrawBody()
  }

  // ---------- כותרת השולחן: סינון והוספה ----------
  renderHead() {
    const head = this.head,
      filt = this.filt
    head.innerHTML = ''
    const accessible = userPrefs.prefs.uxNotes !== false
    const systems = docState.meta.systems.filter(s => !accessible || !s.nestedOnly)
    if (accessible && !systems.some(s => s.id === filt.sys)) filt.sys = ''
    const sel = el('select', { class: 'rsel', title: 'אילו מערכות להציג' })
    sel.append(el('option', { value: '' }, 'כל המערכות'))
    for (const s of systems) sel.append(el('option', { value: s.id }, s.name))
    sel.value = filt.sys
    sel.addEventListener('change', () => {
      filt.sys = sel.value
      userPrefs.prefs.deskSys = sel.value
      userPrefs.savePrefs()
      this.render()
    })
    const q = el('input', { type: 'search', class: 'desk-q', placeholder: 'חיפוש בביאורים ובהקשר…', value: filt.q })
    q.addEventListener(
      'input',
      debounce(() => {
        if (accessible && !q.isConnected) return
        filt.q = q.value
        this.applyFilter()
      }, 150)
    )
    const chapter = el(
      'select',
      { class: 'rsel', 'aria-label': 'סינון לפי כותרת' },
      el('option', { value: '' }, 'כל הכותרות')
    )
    const headings = new Set()
    docState.view.state.doc.forEach((node, pos) => {
      if (node.type.name === 'heading') {
        const id = node.attrs.id || String(pos)
        headings.add(id)
        chapter.append(el('option', { value: id }, node.textContent || 'כותרת ריקה'))
      }
    })
    if (!headings.has(filt.chapter)) filt.chapter = ''
    chapter.value = filt.chapter
    chapter.onchange = () => {
      filt.chapter = chapter.value
      this.applyFilter()
    }
    const children = el(
      'label',
      { class: 'desk-chk' },
      el('input', {
        type: 'checkbox',
        checked: filt.children || null,
        onchange: e => {
          filt.children = e.target.checked
          this.applyFilter()
        }
      }),
      'עם ביאור פנימי'
    )
    const empty = el(
      'label',
      { class: 'desk-chk' },
      el('input', {
        type: 'checkbox',
        checked: filt.empty || null,
        onchange: e => {
          filt.empty = e.target.checked
          this.applyFilter()
        }
      }),
      'רק ריקים'
    )
    if (accessible) {
      sel.setAttribute('aria-label', 'סינון לפי מערכת ביאורים')
      q.setAttribute('aria-label', 'חיפוש בביאורים ובהקשר')
    }
    this.countEl = el('span', { class: 'desk-count', role: accessible ? 'status' : null })
    head.append(
      el('b', { class: 'desk-title' }, '❖ שולחן הביאורים'),
      sel,
      chapter,
      q,
      empty,
      children,
      this.countEl,
      el(
        'span',
        { class: 'desk-hint' },
        'Tab / Ctrl+Enter – לביאור הבא · Esc – למקום בגוף · ' + keyName('F8') + ' – חזרה לכתיבה'
      ),
      el(
        'label',
        { class: 'desk-chk', title: 'הצגת גוף החיבור לצד הביאורים' },
        el('input', { type: 'checkbox', checked: this.bodyOn || null, onchange: e => this.setBody(e.target.checked) }),
        'הגוף לצד'
      ),
      el('button', { class: 'btn', onclick: () => this.gotoBody(selectedId()) }, 'חזרה לגוף')
    )
  }
  applyFilter() {
    const filt = this.filt,
      q = stripNikud(filt.q.trim())
    let n = 0,
      total = 0
    for (const c of this.cards.values()) {
      if (!c.dom.isConnected) continue
      total++
      const txt = stripNikud(c.node.textContent + ' ' + c.ctxEl.textContent)
      let child = false
      if (filt.children)
        c.node.forEach(n => {
          if (n.type.name === 'note') child = true
        })
      const ok =
        (!filt.chapter || this.chapters?.get(c.id) === filt.chapter) &&
        (!filt.children || child) &&
        (!q || txt.includes(q)) &&
        (!filt.empty || !c.node.textContent.trim())
      c.dom.classList.toggle('hidden', !ok)
      if (ok) n++
    }
    this.moving.show()
    if (this.countEl) this.countEl.textContent = n === total ? total + ' ביאורים' : n + ' מתוך ' + total
  }

  // ---------- בנייה ועדכון ----------
  render() {
    if (!this._active) return
    this.moving.closePlace()
    this.renderHead()
    const doc = docState.view.state.doc,
      filt = this.filt,
      cards = this.cards,
      list = this.list
    const chapters = new Map()
    let chapter = ''
    doc.forEach((node, pos) => {
      if (node.type.name === 'heading') chapter = node.attrs.id || String(pos)
      node.descendants(n => {
        if (n.type.name === 'note') {
          chapters.set(n.attrs.id, chapter)
          return false
        }
        return true
      })
    })
    this.chapters = chapters
    const notes = bodyNotes(doc).filter(x => !filt.sys || x.node.attrs.sys === filt.sys)
    const keep = new Set(notes.map(x => x.node.attrs.id))
    for (const [id, c] of cards)
      if (!keep.has(id)) {
        c.destroy()
        cards.delete(id)
      }
    list.innerHTML = ''
    if (!notes.length)
      list.append(
        el(
          'div',
          { class: 'desk-empty' },
          filt.sys ? 'אין ביאורים במערכת זו.' : 'אין עדיין ביאורים בחיבור. בגוף, Ctrl+1 פותח ביאור חדש.'
        )
      )
    for (const { node, pos } of notes) {
      let c = cards.get(node.attrs.id)
      if (c) c.update(node, pos)
      else {
        c = new Card(this, node, pos)
        cards.set(c.id, c)
      }
      list.append(c.dom)
    }
    this.applyFilter()
    this.main.classList.toggle('with-body', this.bodyOn)
    if (this.bodyOn) this.redrawBody()
  }

  refreshNow() {
    if (!this._active || this.selfChange) return
    const focused = docState.activeInner?.isDesk ? docState.activeInner : null
    const off = focused ? focused.innerView.state.selection.from : null
    this.render()
    if (focused && this.cards.get(focused.id) === focused && focused.dom.isConnected) {
      const iv = focused.innerView
      try {
        iv.dispatch(
          iv.state.tr.setSelection(TextSelection.near(iv.state.doc.resolve(Math.min(off, iv.state.doc.content.size))))
        )
      } catch (e) {}
      iv.focus()
    }
  }
}

export const createNotesDesk = pane => new NotesDesk(pane)
