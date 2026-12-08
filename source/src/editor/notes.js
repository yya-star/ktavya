// ביאורים והערות: תצוגת ציון, עורך פנימי, פתיחה וסגירה
import { placeFloating } from '../ui/float.js'
import { EditorState, TextSelection, NodeSelection, Plugin } from 'prosemirror-state'
import { EditorView } from 'prosemirror-view'
import { StepMap } from 'prosemirror-transform'
import { undo, redo } from 'prosemirror-history'
import { keydownHandler } from 'prosemirror-keymap'
import { baseKeymap, toggleMark, chainCommands } from 'prosemirror-commands'
import { schema } from '../doc/schema.js'
import { app } from '../ctx.js'
import { newId, isWordChar } from '../util.js'
import { refreshNoteLabels } from './plugins.js'

// ---------- מיקום ציון: לעולם לא באמצע מילה ----------
// מחזיר את המיקום שבו ייכנס הציון, בהינתן מיקום הסמן
export function markerPos(state, pos, before=false) {
  const $p = state.doc.resolve(pos)
  if (!$p.parent.inlineContent) return pos
  let cur = pos
  if(before){
    while(cur>$p.start()){
      const prev=state.doc.resolve(cur).nodeBefore
      if(!prev?.isText||!isWordChar(prev.text.slice(-1)))break
      cur--
    }
    return cur
  }
  // אם הסמן בתוך מילה או בתחילתה – מתקדמים לסוף המילה (כולל ניקוד, גרש, גרשיים ומקף עברי)
  while (true) {
    const after = state.doc.resolve(cur).nodeAfter
    if (!after || !after.isText) break
    const t = after.text
    let i = 0
    while (i < t.length && isWordChar(t[i])) i++
    cur += i
    if (i < t.length || i === 0) break
  }
  // כמה ציונים באותה נקודה – הציון החדש אחרי הקיימים
  while (true) {
    const after = state.doc.resolve(cur).nodeAfter
    if (after && after.type.name === 'note') cur += after.nodeSize
    else break
  }
  return cur
}

// ---------- יצירת הערה ----------
export function createNote(view, sysId, opts = {}) {
  if (view.state.doc.type.name === 'note' && !opts.nested) return false
  if (view.state.doc.type.name !== 'note' && app.sys(sysId).nestedOnly) {
    app.toast('ביאור פנימי מוסיפים מתוך ביאור פתוח')
    return true
  }
  const state = view.state
  const sel = state.selection
  if (sel instanceof NodeSelection && sel.node.type.name === 'note') {
    // לחיצה חוזרת בתוך אותה הערה
    return false
  }
  const before=app.sys(sysId).markSide==="before"
  const caret = sel.head
  const id = newId('n')
  let tr = state.tr
  let insertAt
  if (!sel.empty) {
    // עוגן טווח: מסמנים את הטווח, הציון בסוף המילה האחרונה
    insertAt = markerPos(state,before?sel.from:sel.to,before)
    tr = tr.addMark(sel.from, sel.to, schema.marks.anchor.create({ nid: id }))
  } else {
    insertAt = markerPos(state,caret,before)
  }
  if (sel.empty && app.meta.settings.reopenMarker && !opts.noOpen){
    let at=insertAt
    while(state.doc.resolve(at).nodeBefore?.type.name==='note')at-=state.doc.resolve(at).nodeBefore.nodeSize
    let next
    while((next=state.doc.resolve(at).nodeAfter)?.type.name==='note'){
      if(next.attrs.sys===sysId){
        // הסמן אחרי הציון: חוזרים לאותו מרחק אחרי סוף ההערה (גם אם ההערה גדלה). לפני הציון: לאותו מרחק לפניו.
        app.pendingReturn=caret>=at+next.nodeSize?{id:next.attrs.id,gap:caret-(at+next.nodeSize)}:{id:next.attrs.id,delta:at-caret}
        view.dispatch(state.tr.setSelection(NodeSelection.create(state.doc,at)))
        return true
      }
      at+=next.nodeSize
    }
  }
  const content = opts.text ? [schema.text(opts.text)] : null
  const node = schema.nodes.note.create({ id, sys: sysId }, content)
  tr = tr.insert(insertAt, node)
  const returnPos = sel.empty ? caret : sel.to
  app.pendingReturn = { id, delta: insertAt-returnPos, before:insertAt<returnPos, isNew: true }
  if (opts.noOpen) {
    view.dispatch(tr.scrollIntoView())
    return true
  }
  tr = tr.setSelection(NodeSelection.create(tr.doc, insertAt))
  view.dispatch(tr.scrollIntoView())
  return true
}

// מפתח מערכת לפי קיצור / מזהה
export function toggleNote(sysId) {
  return () => {
    const nv = app.activeInner
    const v = app.activeView()
    if (nv && nv.innerView && v === nv.innerView) {
      if (nv.node.attrs.sys !== sysId && app.meta.settings.returnOnOtherSeries === false) {
        app.toast('אתם בתוך ' + app.sys(nv.node.attrs.sys).name + '. לחזרה לחצו על הציון או על Esc.')
        return true
      }
      if (nv.isDesk) nv.desk.gotoBody(nv.id)
      else closeNote(nv)
      return true
    }
    // בגוף: אם הסמן ממש אחרי ציון מאותה מערכת – פתח אותו
    return createNote(app.view, sysId)
  }
}

export function addNestedNote() {
  const view = app.activeView()
  if (app.meta.word || view?.state.doc.type.name !== 'note') {
    app.toast('ביאור פנימי זמין מתוך ביאור פתוח בחיבור כתביא')
    return true
  }
  let system = app.meta.systems.find(s => s.nestedOnly)
  if (!system) {
    system = { id: newId('nested'), nestedOnly: true, role: 'other', name: 'ביאור פנימי',
      key: '', open: '', close: '', markFmt: 'num', labelFmt: 'num', prefix: '‹', suffix: '›',
      raise: true, color: '#70418a', edit: 'popup', reset: 'none', markSize: 0.72 }
    app.meta.systems.push(system)
    app.metaChanged({ keepEditors: true })
  }
  return createNote(view, system.id, { nested: true })
}

export function closeNote(nv, opts = {}) {
  if (!nv) return
  if (nv.isDesk) { nv.desk.gotoBody(nv.id); return }
  const outer = nv.outerView
  let pos
  try { pos = nv.getPos() } catch (e) { pos = null }
  if (pos == null) { nv.close(); return }
  let ret = pos + nv.node.nodeSize
  // הסמן היה בדיוק בנקודת הציון (סוף מילה) – ממשיכים לכתוב אחרי הציון ולא לפניו.
  // רק כשהסמן היה באמצע מילה חוזרים לנקודה המדויקת שבתוכה.
  if (nv.returnGap != null) ret = pos + nv.node.nodeSize + nv.returnGap
  else if (nv.returnDelta != null && nv.returnDelta !== 0) ret = pos - nv.returnDelta + (nv.returnAfter?nv.node.nodeSize:0)
  let tr = outer.state.tr
  // ביאור חדש שנסגר בלי שנכתב בו דבר – לא משאירים ציון ריק בגוף
  const cur = outer.state.doc.nodeAt(pos)
  if (nv.isNew && cur && cur.type.name === 'note' && cur.content.size === 0 && app.meta?.settings?.keepEmptyNotes !== true) {
    tr.delete(pos, pos + cur.nodeSize)
    if (ret > pos) ret -= Math.min(cur.nodeSize, ret - pos)
  }
  ret = Math.max(0, Math.min(ret, tr.doc.content.size))
  tr = tr.setSelection(TextSelection.near(tr.doc.resolve(ret)))
  outer.dispatch(tr.scrollIntoView())
  if (nv.innerView) nv.close()
  outer.focus()
  if (outer !== app.view) {
    // חזרה להערה ההורה
    const parent = findNoteViewByInner(outer)
    if (parent) app.activeInner = parent
  } else app.activeInner = null
}

const openViews = new Set()
function findNoteViewByInner(inner) {
  for (const nv of openViews) if (nv.innerView === inner) return nv
  if (app.pageWrite?.live?.innerView === inner) return app.pageWrite.live
  for (const card of app.desk?.cards?.values() || []) if (card.innerView === inner) return card
  return null
}
// מ־2.3: צורת העריכה של מערכת. 'default' (או ריק) = הצורה האחידה שנבחרה בהגדרות לכל הביאורים
export const NOTE_EDIT_MODES = [['line', 'שורה מתחת לשורה (כמו Ctrl+1)'], ['paragraph', 'מתחת לפסקה'], ['inline', 'מסגרת בתוך הטקסט'], ['popup', 'חלון צף'], ['panel', 'חלונית תחתונה']]
export function editMode(s) {
  const m = s && s.edit
  if (m && m !== 'default') return m
  const d = app.meta?.settings?.noteEdit
  return NOTE_EDIT_MODES.some(x => x[0] === d) ? d : 'line'
}
export function openNoteViews() { return [...openViews] }

// מקשים בתוך עורך ההערה
function innerKeys(nv) {
  const bindings = {
    'Escape': () => { closeNote(nv); return true },
    'Mod-z': () => undo(nv.outerRoot().state, nv.outerRoot().dispatch),
    'Mod-y': () => redo(nv.outerRoot().state, nv.outerRoot().dispatch),
    'Shift-Mod-z': () => redo(nv.outerRoot().state, nv.outerRoot().dispatch),
    'Enter': (state, dispatch) => { dispatch(state.tr.replaceSelectionWith(schema.nodes.hard_break.create()).scrollIntoView()); return true },
    'Shift-Enter': (state, dispatch) => { dispatch(state.tr.replaceSelectionWith(schema.nodes.hard_break.create()).scrollIntoView()); return true },
  }
  return bindings
}

// מצב עריכה: popup | inline | panel
export class NoteView {
  constructor(node, view, getPos) {
    this.node = node
    this.outerView = view
    this.getPos = getPos
    this.innerView = null
    this.dom = document.createElement('span')
    this.dom.className = 'nref'
    this.dom.dataset.nid = node.attrs.id
    this.dom.dataset.sys = node.attrs.sys
    this.labelEl = document.createElement('span')
    this.labelEl.className = 'nl'
    this.previewEl = document.createElement('span')
    this.previewEl.className = 'np'
    this.dom.append(this.labelEl, this.previewEl)
    // לחיצה על הציון: פותחת, ולחיצה נוספת סוגרת – באופן עקבי
    this.dom.addEventListener('mousedown', e => {
      if (e.button !== 0) return
      if (this.innerView && this.innerView.dom.contains(e.target)) return
      if (this.box && this.box.contains(e.target)) return
      e.preventDefault(); e.stopPropagation()
      const pageNote = app.pageWrite?.live
      if (pageNote && pageNote.node.attrs.id === this.node.attrs.id) { closeNote(pageNote); return }
      if (this.innerView) { closeNote(this); return }
      let pos; try { pos = this.getPos() } catch (err) { return }
      if (pos == null) return
      const ov = this.outerView
      app.pendingReturn = null
      ov.dispatch(ov.state.tr.setSelection(NodeSelection.create(ov.state.doc, pos)))
    })
    this.dom.addEventListener('click', e => { if (this.innerView && !this.innerView.dom.contains(e.target)) { e.stopPropagation(); setTimeout(() => this.innerView && this.innerView.focus(), 0) } })
    this.render()
  }
  outerRoot() { return app.view }
  sysCfg() { return app.sys(this.node.attrs.sys) }
  render() {
    // 2.8: בתצוגת דפים ביאור שבגוף נערך בתחתית העמוד, ולכן הציון מוצג בלי תוכן
    const inPage = !!app.pageWrite?.handles(this)
    const sig = this.node.attrs.sys + '|' + (app.labels.get(this.node.attrs.id) || {}).mark + '|' + this.node.textContent + '|' + !!this.innerView + '|' + JSON.stringify(app.sys(this.node.attrs.sys)) + '|' + editMode(this.sysCfg()) + '|' + inPage
    if (sig === this._sig) return
    this._sig = sig
    const s = this.sysCfg()
    this.dom.dataset.sys = this.node.attrs.sys
    this.dom.dataset.nid = this.node.attrs.id
    this.dom.style.setProperty('--nc', s.color || '#777')
    this.dom.classList.toggle('raise', !!s.raise)
    this.dom.classList.toggle('inlinemode', editMode(s) === 'inline' && !inPage)
    const l = app.labels.get(this.node.attrs.id)
    const txt = l ? l.mark : ''
    this.labelEl.textContent = txt || '◦'
    this.labelEl.classList.toggle('nomark', !txt)
    const text = this.node.textContent
    this.dom.title = s.name + (text ? ': ' + text.slice(0, 300) : ' (ריקה)')
    if ((editMode(s) === 'inline' || this.outerView !== app.view && app.pageWrite?.active) && !this.innerView && !inPage) {
      this.previewEl.classList.toggle('nested-preview', this.outerView !== app.view)
      this.previewEl.textContent = text ? ' (' + text + ')' : ''
      this.previewEl.style.display = text ? '' : 'none'
    } else {
      this.previewEl.textContent = ''
      this.previewEl.style.display = 'none'
    }
    this.dom.classList.toggle('empty', !text)
  }
  // "ביאור נשאר פתוח": עורך שמתחת לשורה לא נסגר כשחוזרים לכתוב בגוף, רק ב־Esc, באותו קיצור או ב־✕
  get keptOpen() {
    return app.meta?.settings?.keepNotesOpen !== false && ['line', 'paragraph'].includes(editMode(this.sysCfg())) && this.outerView === app.view
  }
  selectNode() {
    this.dom.classList.add('ProseMirror-selectednode')
    // 2.8: בתצוגת דפים – עוברים לביאור בתחתית העמוד (בחיצים רק בוחרים את הציון)
    const pw = app.pageWrite
    if (pw?.handles(this) && !this.innerView) {
      if (!pw.fromArrow()) { const id = this.node.attrs.id; setTimeout(() => pw.focusNote(id), 0) }
      return
    }
    if (!this.innerView) this.open()
    else setTimeout(() => this.innerView && this.innerView.focus(), 0)
  }
  deselectNode() {
    this.dom.classList.remove('ProseMirror-selectednode')
    if (this.innerView && !this.keptOpen) this.close()
  }
  open() {
    const s = this.sysCfg()
    const mode = editMode(s)
    // רק עורך אחד מתחת לשורה בכל פעם: סוגרים ביאור שנשאר פתוח
    for (const other of [...openViews]) if (other !== this && other.outerView === this.outerView && other.keptOpen) other.close()
    if (app.pendingReturn && app.pendingReturn.id === this.node.attrs.id) {
      this.returnDelta = app.pendingReturn.delta ?? null;this.returnAfter=!!app.pendingReturn.before;this.returnGap=app.pendingReturn.gap ?? null;this.isNew=!!app.pendingReturn.isNew
      app.pendingReturn = null
    } else { this.returnDelta = null; this.returnGap = null; this.isNew = false }
    let mount
    if (mode === 'inline') {
      this.box = document.createElement('span')
      this.box.className = 'note-inline'
      this.dom.append(this.box)
      mount = this.box
    } else if (mode === 'panel' && app.notePanel) {
      this.box = app.notePanel.open(this, s)
      mount = this.box
    } else {
      this.box = document.createElement('div')
      this.box.className = 'note-pop'
      this.box.dir = 'rtl'
      const head = document.createElement('div')
      head.className = 'note-pop-head'
      head.style.setProperty('--nc', s.color)
      const l = app.labels.get(this.node.attrs.id)
      head.innerHTML = `<span class="np-sys"></span><span class="np-lab"></span><span class="np-hint">Esc או ${keyName(s.key)} לחזרה</span>`
      const path = [s.name]
      let owner = this.outerView
      while (owner && owner !== app.view) {
        const parent = openNoteViews().find(n => n.innerView === owner)
        if (!parent) break
        path.unshift(app.sys(parent.node.attrs.sys).name)
        owner = parent.outerView
      }
      head.querySelector('.np-sys').textContent = ['גוף החיבור', ...path].join(' › ')
      head.querySelector('.np-lab').textContent = l ? l.label : ''
      const closeBtn = document.createElement('button')
      closeBtn.className = 'np-close'; closeBtn.textContent = '✕'; closeBtn.title = 'סגירה וחזרה לטקסט'
      closeBtn.addEventListener('mousedown', e => { e.preventDefault(); closeNote(this) })
      const label = head.querySelector('.np-lab')
      label.title = 'חזרה למקום הכתיבה'
      label.addEventListener('mousedown', e => { e.preventDefault(); closeNote(this) })
      head.append(closeBtn)
      const body = document.createElement('div')
      body.className = 'note-pop-body'
      this.box.append(head, body)
      document.body.append(this.box)
      mount = body
      this.position()
      this._onScroll = () => this.position()
      window.addEventListener('scroll', this._onScroll, true)
      window.addEventListener('resize', this._onScroll)
    }
    const nv = this
    const keys = keydownHandler(innerKeys(this))
    const base = keydownHandler(baseKeymap)
    this.innerView = new EditorView(mount, {
      state: EditorState.create({ doc: this.node, plugins: [new Plugin({ props: { handleKeyDown: (v, e) => app.handleKey(v, e) || keys(v, e) || base(v, e) } })] }),
      dispatchTransaction: this.dispatchInner.bind(this),
      nodeViews: { note: (n, v, g) => new NoteView(n, v, g) },
      attributes: { class: 'note-editor ky-doc'+(s.smartIndent?' smart-indent':''),style:'text-align-last:'+(s.lastCenter?'center':'auto'), dir: 'rtl', spellcheck: app.prefs?.spellcheck ? 'true' : 'false', 'data-sys': this.node.attrs.sys, 'data-note-id':this.node.attrs.id },
      handleTextInput(view, from, to, text) {
        const cfg = nv.sysCfg()
        if (app.tab.meta.settings.triggers && cfg.close && text === cfg.close) { closeNote(nv); return true }
        return app.triggerInput(view, text)
      },
      handleDOMEvents: {
        focus: () => { app.activeInner = nv; app.emit('selection'); return false },
        mousedown: () => { if (nv.outerView.hasFocus()) setTimeout(() => nv.innerView && nv.innerView.focus(), 0); return false },
      },
      handlePaste: app.handlePaste,
      transformPasted: app.transformPasted,
    })
    openViews.add(this)
    app.activeInner = this
    this.dom.classList.add('open')
    this.previewEl.style.display = 'none'
    const iv = this.innerView
    iv.dispatch(iv.state.tr.setSelection(TextSelection.atEnd(iv.state.doc)))
    setTimeout(() => { if (this.innerView) { this.innerView.focus(); refreshNoteLabels(mount) } }, 0)
    // אחרי לחיצת עכבר הדפדפן עלול להחזיר את המיקוד לגוף – מחזירים להערה
    setTimeout(() => { if (this.innerView && !this.innerView.hasFocus() && this.outerView.hasFocus()) this.innerView.focus() }, 90)
    app.emit('noteOpen', this)
  }
  position() {
    if (!this.box || !this.box.classList.contains('note-pop')) return
    const r = this.dom.getBoundingClientRect()
    const w = Math.min(520, window.innerWidth - 20)
    this.box.style.width = w + 'px'
    let right = window.innerWidth - r.right - 30
    right = Math.max(10, Math.min(right, window.innerWidth - w - 10))
    this.box.style.right = right + 'px'
    const below = r.bottom + 6
    const h = this.box.offsetHeight || 120
    this.box.style.top = (below + h > window.innerHeight - 10 ? Math.max(10, r.top - h - 6) : below) + 'px'
    placeFloating(this.dom, this.box, { placement: 'bottom', gap: 6, maxH: false })
  }
  close() {
    if (!this.innerView) return
    this.cleanupGap?.();this.cleanupGap=null
    const iv = this.innerView
    this.innerView = null
    iv.destroy()
    openViews.delete(this)
    if (this._onScroll) { window.removeEventListener('scroll', this._onScroll, true); window.removeEventListener('resize', this._onScroll) }
    if (this.box) {
      if (this.box.classList.contains('note-panel-body') && app.notePanel) app.notePanel.close(this)
      else this.box.remove()
    }
    this.box = null
    this.dom.classList.remove('open')
    if (app.activeInner === this) app.activeInner = null
    this.render()
    app.emit('noteClose', this)
  }
  dispatchInner(tr) {
    const { state, transactions } = this.innerView.state.applyTransaction(tr)
    this.innerView.updateState(state)
    if (!tr.getMeta('fromOutside')) {
      const outerTr = this.outerView.state.tr
      const offsetMap = StepMap.offset(this.getPos() + 1)
      for (const t of transactions) for (const step of t.steps) outerTr.step(step.map(offsetMap))
      if (outerTr.docChanged) this.outerView.dispatch(outerTr)
    }
    app.emit('selection')
  }
  update(node) {
    if (!node.sameMarkup(this.node)) return false
    this.node = node
    if (this.innerView) {
      const state = this.innerView.state
      const start = node.content.findDiffStart(state.doc.content)
      if (start != null) {
        let { a: endA, b: endB } = node.content.findDiffEnd(state.doc.content)
        const overlap = start - Math.min(endA, endB)
        if (overlap > 0) { endA += overlap; endB += overlap }
        this.innerView.dispatch(state.tr.replace(start, endB, node.slice(start, endA)).setMeta('fromOutside', true))
      }
    }
    this.render()
    return true
  }
  destroy() { if (this.innerView) this.close() }
  stopEvent(event) { return !!(this.innerView && this.innerView.dom.contains(event.target)) }
  ignoreMutation() { return true }
}

export function keyName(k) {
  if (!k) return ''
  return k.replace('Mod-', 'Ctrl+').replace('Shift-', 'Shift+').replace('Alt-', 'Alt+')
}

// ---------- איתור הערות ----------
export function findNote(doc, nid) {
  let found = null
  doc.descendants((node, pos) => {
    if (found) return false
    if (node.type.name === 'note' && node.attrs.id === nid) { found = { node, pos }; return false }
    return true
  })
  return found
}

export function allNotes(doc) {
  const out = []
  doc.descendants((node, pos) => {
    if (node.type.name === 'note') out.push({ node, pos, id: node.attrs.id, sys: node.attrs.sys })
    return true
  })
  return out
}

// פתיחת הערה לפי מזהה (גם מקוננת)
export function openNoteById(nid) {
  const view = app.view
  const f = findNote(view.state.doc, nid)
  if (!f) return false
  // הערה מקוננת: פותחים את ההורה קודם
  const $p = view.state.doc.resolve(f.pos)
  const chain = []
  for (let d = $p.depth; d > 0; d--) {
    const n = $p.node(d)
    if (n.type.name === 'note') chain.unshift({ id: n.attrs.id })
  }
  let cur = view
  for (const c of chain) {
    const ff = findNote(cur.state.doc, c.id)
    if (!ff) return false
    cur.dispatch(cur.state.tr.setSelection(NodeSelection.create(cur.state.doc, ff.pos)).scrollIntoView())
    const nv = [...openViews].find(v => v.node.attrs.id === c.id)
    if (!nv || !nv.innerView) return false
    cur = nv.innerView
  }
  const ff = findNote(cur.state.doc, nid)
  if (!ff) return false
  cur.dispatch(cur.state.tr.setSelection(NodeSelection.create(cur.state.doc, ff.pos)).scrollIntoView())
  return true
}

// מעבר להערה הבאה / הקודמת (אופציונלית מאותה מערכת)
export function gotoNote(dir, sysId) {
  const view = app.view
  const nv = app.activeInner
  let from = view.state.selection.from
  if (nv) { try { from = rootPos(nv) } catch (e) { } }
  const notes = allNotes(view.state.doc).filter(n => !sysId || n.sys === sysId)
  if (!notes.length) { app.toast('אין הערות' + (sysId ? ' במערכת זו' : '')); return true }
  let target
  if (dir > 0) target = notes.find(n => n.pos > from) || notes[0]
  else target = [...notes].reverse().find(n => n.pos < from) || notes[notes.length - 1]
  if (nv) closeNote(nv)
  openNoteById(target.id)
  return true
}

function rootPos(nv) {
  let pos = nv.getPos()
  let v = nv.outerView
  while (v !== app.view) {
    const parent = findNoteViewByInner(v)
    if (!parent) break
    pos = parent.getPos() + 1 + pos
    v = parent.outerView
  }
  return pos
}

// מעבר מהערה לעוגן שלה
export function gotoAnchor() {
  const nv = app.activeInner
  if (!nv) return false
  closeNote(nv)
  return true
}

// מחיקה מפורשת של הערה (ניתנת לביטול)
export function deleteNote(view, nid) {
  const f = findNote(view.state.doc, nid)
  if (!f) return false
  let tr = view.state.tr.delete(f.pos, f.pos + f.node.nodeSize)
  // הסרת סימון עוגן הטווח
  tr = tr.removeMark(0, tr.doc.content.size, schema.marks.anchor.create({ nid }))
  tr.doc.descendants((n, pos) => {
    if (n.isText) {
      const m = n.marks.find(m => m.type.name === 'anchor' && m.attrs.nid === nid)
      if (m) tr.removeMark(pos, pos + n.nodeSize, m)
    }
    return true
  })
  tr.setMeta('explicitDelete', true)
  view.dispatch(tr)
  return true
}

// ---------- Backspace ליד ציון ----------
export function noteBackspace(state, dispatch, view) {
  const sel = state.selection
  if (!sel.empty) return false
  const $p = sel.$from
  const before = $p.nodeBefore
  const mode = app.meta.settings.backspaceMarker
  if (before && before.type.name === 'note') {
    if (mode === 'note') {
      if (dispatch) {
        const tr = state.tr.delete(sel.from - before.nodeSize, sel.from)
        dispatch(tr)
      }
      return true
    }
    // ברירת מחדל: מחיקת התו שלפני הציון(ים)
    let p = sel.from
    let $q = state.doc.resolve(p)
    while ($q.nodeBefore && $q.nodeBefore.type.name === 'note') { p -= $q.nodeBefore.nodeSize; $q = state.doc.resolve(p) }
    const b = $q.nodeBefore
    if (!b || !b.isText) return true
    const len = graphemeLenBefore(b.text, app.meta.settings.graphemeDelete)
    if (dispatch) dispatch(state.tr.delete(p - len, p))
    return true
  }
  if (app.meta.settings.graphemeDelete && before && before.isText) {
    const len = graphemeLenBefore(before.text, true)
    if (len > 1) {
      if (dispatch) dispatch(state.tr.delete(sel.from - len, sel.from).scrollIntoView())
      return true
    }
  }
  return false
}

// Delete קדימה – תמיד אות עם ניקודה
export function graphemeDelete(state, dispatch) {
  const sel = state.selection
  if (!sel.empty) return false
  const after = sel.$from.nodeAfter
  if (after && after.isText) {
    const seg = segmenter()
    let len = 1
    if (seg) { const it = seg.segment(after.text)[Symbol.iterator]().next(); if (!it.done) len = it.value.segment.length }
    if (len > 1) { if (dispatch) dispatch(state.tr.delete(sel.from, sel.from + len)); return true }
  }
  return false
}

let _seg = null
function segmenter() {
  if (_seg === null) { try { _seg = new Intl.Segmenter('he', { granularity: 'grapheme' }) } catch (e) { _seg = false } }
  return _seg
}
function graphemeLenBefore(text, whole) {
  if (!whole) return 1
  const seg = segmenter()
  if (!seg) return 1
  let last = 1
  for (const s of seg.segment(text)) last = s.segment.length
  return last
}
