// שולחן הביאורים: עריכת כל הביאורים ברצף, כל אחד עם ההקשר שלו בגוף.
// מיועד למי שמתמקד בכתיבת ההערות. כל שינוי נכתב ישר לחיבור (אותו עץ, אותו Undo).
import { EditorState, TextSelection, Plugin } from 'prosemirror-state'
import { EditorView } from 'prosemirror-view'
import { StepMap } from 'prosemirror-transform'
import { undo, redo } from 'prosemirror-history'
import { keydownHandler } from 'prosemirror-keymap'
import { baseKeymap } from 'prosemirror-commands'
import { el, debounce, stripNikud } from '../util.js'
import { app } from '../ctx.js'
import { schema } from '../schema.js'
import { NoteView, keyName } from '../editor/notes.js'
import { refreshNoteLabels } from '../editor/plugins.js'

const CTX_WORDS = 14

// כל הביאורים שבגוף (לא המקוננים – הם נערכים בתוך ההורה שלהם), לפי הסדר
function bodyNotes(doc) {
  const out = []
  doc.descendants((n, pos, parent) => {
    if (n.type.name === 'note') { out.push({ node: n, pos, parent }); return false }
    return true
  })
  return out
}
function findPos(doc, id) {
  let at = null
  doc.descendants((n, pos) => {
    if (at != null) return false
    if (n.type.name === 'note') { if (n.attrs.id === id) at = pos; return false }
    return true
  })
  return at
}
function wordsTail(t, n) { const w = t.split(/\s+/).filter(Boolean); return (w.length > n ? '… ' : '') + w.slice(-n).join(' ') }
function wordsHead(t, n) { const w = t.split(/\s+/).filter(Boolean); return w.slice(0, n).join(' ') + (w.length > n ? ' …' : '') }

// ההקשר בגוף: המילים שלפני הציון, ה"עוגן" (המילה או הטווח המסומן) והמילים שאחריו
function context(doc, pos) {
  const $p = doc.resolve(pos)
  const para = $p.parent, start = $p.start()
  let before = '', after = ''
  para.forEach((c, off) => {
    const at = start + off
    const txt = c.isText ? c.text : (c.type.name === 'hard_break' ? ' ' : '')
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
  doc.forEach((n, off) => { if (off < pos && n.type.name === 'heading') h = n.textContent })
  return h
}

export function createNotesDesk(pane) {
  const head = el('div', { class: 'desk-head' })
  const list = el('div', { class: 'desk-list' })
  const side = el('div', { class: 'desk-body', 'aria-label': 'גוף החיבור' })
  const main = el('div', { class: 'desk-main' }, list, side)
  pane.append(head, main)
  let dragId = null
  const filt = { sys: app.prefs.deskSys || '', q: '', empty: false }
  const cards = new Map() // id -> card
  let selfChange = false
  let active = false

  // ---------- כרטיס ----------
  class Card {
    constructor(node, pos) {
      this.id = node.attrs.id
      this.node = node
      this.outerView = app.view
      this.isDesk = true
      this.dom = el('div', { class: 'desk-card', 'data-nid': this.id })
      this.ctxEl = el('div', { class: 'desk-ctx', title: 'לחיצה: מעבר למקום בגוף' })
      this.headEl = el('div', { class: 'desk-card-head' })
      this.mount = el('div', { class: 'desk-editor' })
      this.dom.append(this.headEl, this.ctxEl, this.mount)
      // גרירה לשינוי סדר: התוכן עובר בין הביאורים של אותה מערכת, הציונים נשארים במקומם
      this.dom.addEventListener('dragstart', e => { if (!e.target.closest?.('.desk-grip')) { e.preventDefault(); return } dragId = this.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', this.id); this.dom.classList.add('dragging') })
      this.dom.addEventListener('dragend', () => { dragId = null; this.dom.classList.remove('dragging'); list.querySelectorAll('.drop-before,.drop-after').forEach(x => x.classList.remove('drop-before', 'drop-after')) })
      this.dom.addEventListener('dragover', e => {
        const from = dragId && cards.get(dragId)
        if (!from || from === this || from.node.attrs.sys !== this.node.attrs.sys) return
        e.preventDefault(); e.dataTransfer.dropEffect = 'move'
        const r = this.dom.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2
        this.dom.classList.toggle('drop-after', after); this.dom.classList.toggle('drop-before', !after)
      })
      this.dom.addEventListener('dragleave', () => this.dom.classList.remove('drop-before', 'drop-after'))
      this.dom.addEventListener('drop', e => {
        const from = dragId && cards.get(dragId)
        this.dom.classList.remove('drop-before', 'drop-after')
        if (!from || from === this || from.node.attrs.sys !== this.node.attrs.sys) return
        e.preventDefault()
        const r = this.dom.getBoundingClientRect()
        reorder(from.id, this.id, e.clientY > r.top + r.height / 2)
      })
      this.ctxEl.addEventListener('mousedown', e => { e.preventDefault(); gotoBody(this.id) })
      const card = this
      const keys = keydownHandler({
        'Mod-z': () => undo(app.view.state, app.view.dispatch),
        'Mod-y': () => redo(app.view.state, app.view.dispatch),
        'Shift-Mod-z': () => redo(app.view.state, app.view.dispatch),
        'Enter': (state, dispatch) => { dispatch(state.tr.replaceSelectionWith(schema.nodes.hard_break.create()).scrollIntoView()); return true },
        'Shift-Enter': (state, dispatch) => { dispatch(state.tr.replaceSelectionWith(schema.nodes.hard_break.create()).scrollIntoView()); return true },
        'ArrowDown': (state) => atEdge(state, 1) && focusSibling(card, 1, 'start'),
        'ArrowUp': (state) => atEdge(state, -1) && focusSibling(card, -1, 'end'),
        'Mod-Enter': () => focusSibling(card, 1, 'end'),
        'Tab': () => focusSibling(card, 1, 'end'),
        'Shift-Tab': () => focusSibling(card, -1, 'end'),
        'Escape': () => { gotoBody(card.id); return true },
      })
      const base = keydownHandler(baseKeymap)
      const order = keydownHandler({ 'Alt-ArrowUp': () => { moveBy(card, -1); return true }, 'Alt-ArrowDown': () => { moveBy(card, 1); return true } })
      this.innerView = new EditorView(this.mount, {
        state: EditorState.create({ doc: node, plugins: [new Plugin({ props: { handleKeyDown: (v, e) => order(v, e) || app.handleKey(v, e) || keys(v, e) || base(v, e) } })] }),
        dispatchTransaction: tr => this.dispatchInner(tr),
        nodeViews: { note: (n, v, g) => new NoteView(n, v, g) },
        attributes: { class: 'note-editor ky-doc', dir: 'rtl', spellcheck: 'false', 'data-sys': node.attrs.sys, 'data-note-id': this.id },
        handleTextInput: (view, from, to, text) => app.triggerInput(view, text),
        handleDOMEvents: {
          focus: () => { app.activeInner = card; this.dom.classList.add('cur'); showBody(card.id); app.emit('selection'); return false },
          blur: () => { this.dom.classList.remove('cur'); return false },
        },
        handlePaste: app.handlePaste,
        transformPasted: app.transformPasted,
      })
      this.update(node, pos)
    }
    getPos() { return findPos(app.view.state.doc, this.id) }
    outerRoot() { return app.view }
    sysCfg() { return app.sys(this.node.attrs.sys) }
    close() {}
    next() { focusSibling(this, 1, 'end', this.node.attrs.sys) }
    update(node, pos) {
      this.node = node
      const s = this.sysCfg()
      this.dom.style.setProperty('--nc', s.color)
      const lab = app.labels.get(this.id)
      const c = context(app.view.state.doc, pos)
      this.headEl.innerHTML = ''
      this.headEl.append(
        el('span', { class: 'desk-grip', draggable: 'true', title: 'גרירה לשינוי הסדר בתוך המערכת (או Alt+חץ למעלה/למטה)' }, '⋮⋮'),
        el('span', { class: 'desk-sys' }, s.name),
        el('span', { class: 'desk-lab' }, lab ? lab.label : ''),
        c.heading ? el('span', { class: 'desk-h' }, c.heading) : null,
        el('span', { class: 'desk-n' }, node.textContent.trim() ? '' : 'ריק'))
      this.ctxEl.innerHTML = ''
      this.ctxEl.append(el('span', {}, c.pre + ' '), el('b', { class: 'desk-anchor' }, c.anchor), el('span', { class: 'desk-mark' }, lab ? lab.mark || '' : ''), el('span', {}, ' ' + c.post))
      if (!this.innerView.state.doc.eq(node)) {
        // עדכון מבחוץ (ביטול, שינוי בגוף) – מחליפים את התוכן ושומרים את מיקום הסמן ככל האפשר
        const sel = this.innerView.state.selection
        let st = EditorState.create({ doc: node, plugins: this.innerView.state.plugins })
        const at = Math.min(sel.from, node.content.size + 1)
        try { st = st.apply(st.tr.setSelection(TextSelection.near(st.doc.resolve(Math.max(1, at))))) } catch (e) {}
        this.innerView.updateState(st)
      }
      refreshNoteLabels(this.mount)
    }
    dispatchInner(tr) {
      const { state, transactions } = this.innerView.state.applyTransaction(tr)
      this.innerView.updateState(state)
      const pos = this.getPos()
      if (pos == null || !transactions.some(t => t.docChanged)) { app.emit('selection'); return }
      const outerTr = app.view.state.tr
      const offset = StepMap.offset(pos + 1)
      for (const t of transactions) for (const step of t.steps) outerTr.step(step.map(offset))
      selfChange = true
      try { app.view.dispatch(outerTr) } finally { selfChange = false }
      this.node = app.view.state.doc.nodeAt(pos)
      const empty = !this.node.textContent.trim()
      this.headEl.querySelector('.desk-n').textContent = empty ? 'ריק' : ''
      app.emit('selection')
    }
    destroy() { this.innerView.destroy(); this.dom.remove() }
  }

  function atEdge(state, dir) {
    const { $head, empty } = state.selection
    if (!empty) return false
    return dir > 0 ? $head.pos >= state.doc.content.size - 1 : $head.pos <= 1
  }
  function visibleCards() { return [...list.querySelectorAll('.desk-card:not(.hidden)')].map(d => cards.get(d.dataset.nid)).filter(Boolean) }
  function focusSibling(card, dir, where, systemId) {
    const sequence = visibleCards().filter(item => !systemId || item.node.attrs.sys === systemId)
    const index = sequence.indexOf(card)
    if (index < 0) return true
    const next = sequence[index + dir]
    if (!next) return true
    focusCard(next, where)
    return true
  }
  function focusCard(card, where = 'end') {
    const iv = card.innerView
    const sel = where === 'start' ? TextSelection.atStart(iv.state.doc) : TextSelection.atEnd(iv.state.doc)
    iv.dispatch(iv.state.tr.setSelection(sel))
    iv.focus()
    card.dom.scrollIntoView({ block: 'nearest' })
  }
  function gotoBody(id) {
    const pos = findPos(app.view.state.doc, id)
    app.ui.setView(app.prefs.prevView && app.prefs.prevView !== 'notes' ? app.prefs.prevView : 'write')
    if (pos == null) return
    const v = app.view
    v.dispatch(v.state.tr.setSelection(TextSelection.near(v.state.doc.resolve(pos + v.state.doc.nodeAt(pos).nodeSize))).scrollIntoView())
    v.focus()
  }


  // ---------- שינוי סדר ----------
  // הסדר של ביאורים נקבע לפי מקום הציון בגוף. "הזזה" מעבירה את תוכן הביאור למקום אחר ברצף של אותה מערכת,
  // ושאר התכנים זזים מקום אחד. הציונים בגוף לא זזים. כל ההזזה היא צעד אחד ב־Undo.
  function reorder(fromId, toId, after) {
    const doc = app.view.state.doc
    const sys = cards.get(fromId).node.attrs.sys
    const slots = bodyNotes(doc).filter(x => x.node.attrs.sys === sys)
    const ids = slots.map(x => x.node.attrs.id)
    const i = ids.indexOf(fromId)
    let j = ids.indexOf(toId)
    if (i < 0 || j < 0) return
    const contents = slots.map(x => x.node.content)
    const [moved] = contents.splice(i, 1)
    if (j > i) j--
    contents.splice(after ? j + 1 : j, 0, moved)
    const tr = app.view.state.tr
    for (let k = slots.length - 1; k >= 0; k--) {
      if (contents[k] === slots[k].node.content) continue
      const { pos, node } = slots[k]
      tr.replaceWith(pos + 1, pos + node.nodeSize - 1, contents[k])
    }
    if (!tr.docChanged) return
    const target = ids[contents.indexOf(moved)]
    app.view.dispatch(tr)
    render()
    const c = cards.get(target)
    if (c) setTimeout(() => focusCard(c, 'end'), 0)
    app.toast('סדר הביאורים עודכן. Ctrl+Z מבטל.')
  }
  function moveBy(card, dir) {
    const seq = bodyNotes(app.view.state.doc).filter(x => x.node.attrs.sys === card.node.attrs.sys).map(x => x.node.attrs.id)
    const i = seq.indexOf(card.id), j = i + dir
    if (i < 0 || j < 0 || j >= seq.length) return
    reorder(card.id, seq[j], dir > 0)
  }

  // ---------- הגוף לצד השולחן ----------
  let bodyOn = app.prefs.deskBody !== false, bodyDoc = null
  function drawBody() {
    const doc = app.view.state.doc
    if (bodyDoc === doc) return
    bodyDoc = doc
    side.innerHTML = ''
    const inline = (node, host) => node.forEach(c => {
      if (c.isText) host.append(c.text)
      else if (c.type.name === 'hard_break') host.append(el('br'))
      else if (c.type.name === 'note') {
        const lab = app.labels.get(c.attrs.id), s = app.sys(c.attrs.sys)
        const ref = el('sup', { class: 'desk-ref', 'data-nid': c.attrs.id, title: s.name + ' – לחיצה לעריכה', style: { '--nc': s.color } }, lab ? (lab.mark || lab.label || '•') : '•')
        ref.addEventListener('click', () => { const card = cards.get(c.attrs.id); if (card && !card.dom.classList.contains('hidden')) focusCard(card, 'end') })
        host.append(ref)
      } else host.append(c.textContent)
    })
    doc.forEach(n => {
      if (n.isTextblock) { const p = el(n.type.name === 'heading' ? 'h4' : 'p', {}); inline(n, p); side.append(p) }
      else n.descendants(c => { if (c.isTextblock) { const p = el('p', { class: 'sub' }); inline(c, p); side.append(p); return false } return true })
    })
  }
  function showBody(id) {
    if (!bodyOn) return
    drawBody()
    side.querySelectorAll('.desk-ref.cur').forEach(x => x.classList.remove('cur'))
    const ref = id && side.querySelector('.desk-ref[data-nid="' + CSS.escape(id) + '"]')
    if (ref) { ref.classList.add('cur'); const p = ref.parentElement; const top = p.offsetTop - side.clientHeight / 3; side.scrollTo({ top: Math.max(0, top), behavior: 'smooth' }) }
  }
  function setBody(on) { bodyOn = on; app.prefs.deskBody = on; app.savePrefs(); main.classList.toggle('with-body', on); if (on) { bodyDoc = null; showBody(app.activeInner?.isDesk ? app.activeInner.id : null) } }

  // ---------- כותרת השולחן: סינון והוספה ----------
  function renderHead() {
    head.innerHTML = ''
    const sel = el('select', { class: 'rsel', title: 'אילו מערכות להציג' })
    sel.append(el('option', { value: '' }, 'כל המערכות'))
    for (const s of app.meta.systems) sel.append(el('option', { value: s.id }, s.name))
    sel.value = filt.sys
    sel.addEventListener('change', () => { filt.sys = sel.value; app.prefs.deskSys = sel.value; app.savePrefs(); render() })
    const q = el('input', { type: 'search', class: 'desk-q', placeholder: 'חיפוש בביאורים ובהקשר…', value: filt.q })
    q.addEventListener('input', debounce(() => { filt.q = q.value; applyFilter() }, 150))
    const empty = el('label', { class: 'desk-chk' }, el('input', { type: 'checkbox', checked: filt.empty || null, onchange: e => { filt.empty = e.target.checked; applyFilter() } }), 'רק ריקים')
    const count = el('span', { class: 'desk-count' })
    head.append(el('b', { class: 'desk-title' }, '❖ שולחן הביאורים'), sel, q, empty, count,
      el('span', { class: 'desk-hint' }, 'Tab / Ctrl+Enter – לביאור הבא · Esc – למקום בגוף · ' + keyName('F8') + ' – חזרה לכתיבה'),
      el('label', { class: 'desk-chk', title: 'הצגת גוף החיבור לצד הביאורים' }, el('input', { type: 'checkbox', checked: bodyOn || null, onchange: e => setBody(e.target.checked) }), 'הגוף לצד'),
      el('button', { class: 'btn', onclick: () => gotoBody(app.activeInner?.isDesk ? app.activeInner.id : null) }, 'חזרה לגוף'))
    head._count = count
  }
  function applyFilter() {
    const q = stripNikud(filt.q.trim())
    let n = 0, total = 0
    for (const c of cards.values()) {
      if (!c.dom.isConnected) continue
      total++
      const txt = stripNikud(c.node.textContent + ' ' + c.ctxEl.textContent)
      const ok = (!q || txt.includes(q)) && (!filt.empty || !c.node.textContent.trim())
      c.dom.classList.toggle('hidden', !ok)
      if (ok) n++
    }
    if (head._count) head._count.textContent = n === total ? total + ' ביאורים' : n + ' מתוך ' + total
  }

  // ---------- בנייה ועדכון ----------
  function render() {
    if (!active) return
    renderHead()
    const doc = app.view.state.doc
    const notes = bodyNotes(doc).filter(x => !filt.sys || x.node.attrs.sys === filt.sys)
    const keep = new Set(notes.map(x => x.node.attrs.id))
    for (const [id, c] of cards) if (!keep.has(id)) { c.destroy(); cards.delete(id) }
    list.innerHTML = ''
    if (!notes.length) list.append(el('div', { class: 'desk-empty' }, filt.sys ? 'אין ביאורים במערכת זו.' : 'אין עדיין ביאורים בחיבור. בגוף, Ctrl+1 פותח ביאור חדש.'))
    for (const { node, pos } of notes) {
      let c = cards.get(node.attrs.id)
      if (c) c.update(node, pos); else { c = new Card(node, pos); cards.set(c.id, c) }
      list.append(c.dom)
    }
    applyFilter()
    main.classList.toggle('with-body', bodyOn)
    if (bodyOn) { bodyDoc = null; showBody(app.activeInner?.isDesk ? app.activeInner.id : null) }
  }
  // שינוי בחיבור שלא בא מהשולחן (ביטול, עריכה בגוף, החלפת לשונית) – מעדכנים
  const refresh = debounce(() => {
    if (!active || selfChange) return
    const focused = app.activeInner?.isDesk ? app.activeInner : null
    const off = focused ? focused.innerView.state.selection.from : null
    render()
    if (focused && cards.get(focused.id) === focused && focused.dom.isConnected) {
      const iv = focused.innerView
      try { iv.dispatch(iv.state.tr.setSelection(TextSelection.near(iv.state.doc.resolve(Math.min(off, iv.state.doc.content.size))))) } catch (e) {}
      iv.focus()
    }
  }, 60)
  const bodyRefresh = debounce(() => { if (active && bodyOn) { bodyDoc = null; showBody(app.activeInner?.isDesk ? app.activeInner.id : null) } }, 400)
  app.on('doc', () => { if (!selfChange) refresh(); else bodyRefresh() })
  app.on('meta', () => { if (active) render() })
  app.on('tab', () => { for (const c of cards.values()) c.destroy(); cards.clear(); if (active) render() })

  return {
    show() {
      active = true
      render()
      // מתחילים בביאור שליד הסמן בגוף, או בראשון
      const sel = app.view.state.selection.from
      let target = null
      for (const c of visibleCards()) { const p = c.getPos(); if (p != null && p >= sel - 1) { target = c; break } }
      target = target || visibleCards().at(-1)
      if (target) setTimeout(() => focusCard(target, 'end'), 0)
    },
    hide() {
      active = false
      if (app.activeInner?.isDesk) app.activeInner = null
      for (const c of cards.values()) c.destroy()
      cards.clear()
      list.innerHTML = ''
    },
    get active() { return active },
  }
}
