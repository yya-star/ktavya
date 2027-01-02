// שיטות של PageWrite (דפי הכתיבה), לפי נושא. המחלקה עצמה ב־pagewrite.js מצרפת את כל החלקים (composeParts).
// עריכה חיה: גלילה יציבה, פתיחת ביאור לעריכה, חצים בין גוף לביאור.
import { flatBackspace, noteBreak, noteEnter, noteLinePlugin } from '../../../editor/flatedit.js'
import { fixedFormatPlugin } from '../../../editor/fixedformat.js'
import { Plugin, EditorState, TextSelection } from 'prosemirror-state'
import { EditorView } from 'prosemirror-view'
import { StepMap } from 'prosemirror-transform'
import { undo, redo } from 'prosemirror-history'
import { keydownHandler } from 'prosemirror-keymap'
import { baseKeymap } from 'prosemirror-commands'
import { docState } from '../../../ctx/doc.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { services } from '../../../ctx/services.js'
import { editorHooks } from '../../../ctx/editor.js'
import { events } from '../../../ctx/events.js'
import { NoteView, closeNote } from '../../../editor/notes.js'
import { refreshNoteLabels } from '../../../editor/plugins.js'
import { bracketLivePlugin } from '../../../editor/bracketlive.js'
import { topNotes } from './shared.js'
import { clipboardProps } from '../../../editor/clipattrs.js'
import { isReadOnly, refusesEdit } from '../../../editor/finaldoc.js'
import { trackComposePlugin } from '../../../editor/track/compose.js'
import { noteEdit, tracked } from '../../../editor/track/dispatch.js'

/** הסמן בשורה הראשונה (dir<0) או האחרונה של הביאור: אין מעבר שורה בינו לבין הקצה, והוא באותו גובה. הגובה לבדו לא מספיק,
 * כי ביאור נמשך גם בטור הסמוך; ו־endOfTextblock מתאים רק לבלוק, וביאור הוא רכיב בשורה @param {EditorView} view @param {number} dir */
function atEdgeLine(view, dir) {
  const { doc, selection } = view.state,
    [from, to] = dir < 0 ? [0, selection.head] : [selection.head, doc.content.size]
  if (doc.content.cut(from, to).content.some(node => node.type.name === 'hard_break')) return false
  const first = view.coordsAtPos(from),
    last = view.coordsAtPos(to)
  return last.top < first.bottom - 2 && first.top < last.bottom - 2
}

export class PWLive {
  // ---------- גלילה יציבה ----------
  scrollAnchor() {
    const view = docState.view,
      pane = this.ws.editorPane
    const pr = pane.getBoundingClientRect()
    try {
      const target = this.live?.innerView?.hasFocus() ? this.live.row.el : null
      if (target) return { el: target, y: target.getBoundingClientRect().top }
      const head = view.state.selection.head
      const c = view.coordsAtPos(head)
      if (c.top >= pr.top && c.top <= pr.bottom) return { pos: head, y: c.top }
      const hit = view.posAtCoords({ left: pr.left + pr.width / 2, top: pr.top + 40 })
      if (hit) return { pos: hit.pos, y: view.coordsAtPos(hit.pos).top }
    } catch (e) {}
    return null
  }
  restoreAnchor(a) {
    if (!a) return
    try {
      const y = a.el
        ? a.el.getBoundingClientRect().top
        : docState.view.coordsAtPos(Math.min(a.pos, docState.view.state.doc.content.size)).top
      const d = y - a.y
      if (Math.abs(d) > 0.5) this.ws.editorPane.scrollTop += d
    } catch (e) {}
  }

  // ---------- מעבר בין הגוף לביאורים ----------
  posOf(id) {
    const doc = docState.view.state.doc
    let p = this.npos.get(id)
    if (p != null && p < doc.content.size) {
      const n = doc.nodeAt(p)
      if (n && n.type.name === 'note' && n.attrs.id === id) return p
    }
    this.npos = new Map(topNotes(doc).map(n => [n.id, n.at]))
    return this.npos.get(id) ?? null
  }

  // נקרא מ־NoteView (לחיצה על ציון, קיצור מערכת, ביאור חדש)
  focusNote(id, where = 'end') {
    if (!this.active) return false
    let row = this.rows.get(id)
    const pos = this.posOf(id)
    if (pos == null) return false
    this.near.reveal(pos)
    if (!row || !row.el.isConnected || row.node !== docState.view.state.doc.nodeAt(pos)) {
      this.paginate()
      row = this.rows.get(id)
      if (!row) {
        this.paginate(true)
        row = this.rows.get(id)
      }
    }
    if (!row) return false
    this.mount(row, where)
    return true
  }

  /** @param {any} row @param {string | {x: number, y: number}} [where] 'start' / 'end' / נקודה במסך */
  mount(row, where = 'end') {
    if (this.live && this.live.row === row) {
      this.live.innerView.focus()
      if (where && typeof where === 'object' && where.x != null) this.placeAt(this.live.innerView, where)
      return
    }
    this.unmount()
    const id = row.id
    const pos = this.posOf(id)
    if (pos == null) return
    const node = docState.view.state.doc.nodeAt(pos)
    const self = this
    const $at = docState.view.state.doc.resolve(pos)
    const noteView = {
      isPage: true,
      row,
      node,
      outerView: docState.view,
      parent: $at.parent.type.name === 'note' ? $at.parent.attrs.id : null,
      innerView: null,
      keptOpen: false,
      getPos: () => self.posOf(id),
      sysCfg: () => docState.sys(noteView.node.attrs.sys),
      close: () => self.unmount(),
      render() {}
    }
    if (docState.pendingReturn && docState.pendingReturn.id === id) {
      noteView.returnDelta = docState.pendingReturn.delta ?? null
      noteView.returnAfter = !!docState.pendingReturn.before
      noteView.returnGap = docState.pendingReturn.gap ?? null
      noteView.isNew = !!docState.pendingReturn.isNew
      docState.pendingReturn = null
    } else {
      noteView.returnDelta = null
      noteView.returnGap = 0
      noteView.isNew = false
    }
    const outer = () => docState.view
    const keys = keydownHandler({
      Escape: () => {
        closeNote(noteView)
        return true
      },
      'Mod-z': () => undo(outer().state, outer().dispatch),
      'Mod-y': () => redo(outer().state, outer().dispatch),
      'Shift-Mod-z': () => redo(outer().state, outer().dispatch),
      Enter: noteEnter,
      Backspace: flatBackspace,
      'Shift-Enter': noteBreak,
      ArrowUp: (state, dispatch, v) => this.arrow(noteView, v, -1),
      ArrowDown: (state, dispatch, v) => this.arrow(noteView, v, 1)
    })
    const base = keydownHandler(baseKeymap)
    row.txt.replaceChildren()
    const s = docState.sys(node.attrs.sys)
    noteView.innerView = new EditorView(row.txt, {
      state: EditorState.create({
        doc: node,
        plugins: [
          new Plugin({ props: { handleKeyDown: (v, e) => services.handleKey(v, e) || keys(v, e) || base(v, e) } }),
          noteLinePlugin,
          fixedFormatPlugin,
          bracketLivePlugin,
          trackComposePlugin
        ]
      }),
      dispatchTransaction: tr => this.dispatchInner(noteView, tr),
      nodeViews: { note: (n, v, gp) => new NoteView(n, v, gp) },
      editable: () => !isReadOnly(),
      attributes: {
        class: 'pw-ed' + (s.smartIndent ? ' smart-indent' : ''),
        dir: 'rtl',
        spellcheck: userPrefs.prefs?.spellcheck ? 'true' : 'false',
        'data-sys': node.attrs.sys,
        'data-note-id': id
      },
      handleTextInput(view, from, to, text) {
        const cfg = noteView.sysCfg()
        if (docState.tab.meta.settings.triggers && cfg.close && text === cfg.close) {
          closeNote(noteView)
          return true
        }
        return editorHooks.triggerInput(view, text)
      },
      handleDOMEvents: {
        focus: () => {
          docState.activeInner = noteView
          events.emit('selection', 'focus')
          return false
        }
      },
      ...clipboardProps,
      handlePaste: editorHooks.handlePaste,
      transformPasted: editorHooks.transformPasted,
      transformPastedHTML: (html, view) => editorHooks.transformPastedHTML(html, view)
    })
    row.live = noteView
    row.el.classList.add('live')
    this.live = noteView
    docState.activeInner = noteView
    const innerView = noteView.innerView
    if (where === 'start')
      innerView.dispatch(innerView.state.tr.setSelection(TextSelection.atStart(innerView.state.doc)))
    else if (where && typeof where === 'object' && where.x != null) this.placeAt(innerView, where)
    else innerView.dispatch(innerView.state.tr.setSelection(TextSelection.atEnd(innerView.state.doc)))
    innerView.focus()
    refreshNoteLabels(row.txt)
    row.el.scrollIntoView({ block: 'nearest' })
    events.emit('noteOpen', noteView)
  }
  // סגירת שורה של ביאור שבתוך ביאור: הסמן חוזר לשורה של הביאור החיצון, אחרי הציון
  closeNested(nv) {
    const doc = docState.view.state.doc,
      pos = this.posOf(nv.row.id)
    this.unmount()
    if (pos == null) return
    const $at = doc.resolve(pos),
      off = pos - $at.start() + doc.nodeAt(pos).nodeSize
    if (!this.focusNote(nv.parent)) return docState.view.focus()
    const iv = this.live?.innerView
    if (iv) iv.dispatch(iv.state.tr.setSelection(TextSelection.near(iv.state.doc.resolve(off))))
  }
  /** @param {any} iv @param {{x: number, y: number}} p */
  placeAt(iv, { x, y }) {
    const hit = iv.posAtCoords({ left: x, top: y })
    if (hit) iv.dispatch(iv.state.tr.setSelection(TextSelection.near(iv.state.doc.resolve(hit.pos))))
  }
  unmount() {
    const nv = this.live
    if (!nv) return
    this.live = null
    const row = nv.row
    const innerView = nv.innerView
    nv.innerView = null
    innerView?.destroy()
    row.live = null
    row.el.classList.remove('live')
    const pos = this.posOf(row.id)
    const node = pos != null ? docState.view.state.doc.nodeAt(pos) : null
    if (node) {
      row.node = node
      row.txt.replaceChildren(this.staticContent(node))
    }
    if (docState.activeInner === nv) docState.activeInner = null
    events.emit('noteClose', nv)
  }
  dispatchInner(nv, tr) {
    if (refusesEdit(tr)) return
    if (!tr.getMeta('fromOutside')) tr = tracked(nv.innerView.state, tr)
    const { state, transactions } = nv.innerView.state.applyTransaction(tr)
    nv.innerView.updateState(state)
    if (!tr.getMeta('fromOutside')) {
      const pos = nv.getPos()
      if (pos == null) return
      const outerTr = noteEdit(docState.view, tr)
      const map = StepMap.offset(pos + 1)
      for (const t of transactions) for (const step of t.steps) outerTr.step(step.map(map))
      if (outerTr.docChanged) docState.view.dispatch(outerTr)
    }
    this.relocateLive()
    events.emit('selection')
  }
  // שינוי בגוף מבחוץ (ביטול, החלפה) מתעדכן בביאור הפתוח
  syncLive() {
    const nv = this.live
    if (!nv || !nv.innerView) return
    const pos = this.posOf(nv.row.id)
    if (pos == null) {
      this.unmount()
      return
    }
    const node = docState.view.state.doc.nodeAt(pos)
    nv.node = node
    const state = nv.innerView.state
    const start = node.content.findDiffStart(state.doc.content)
    if (start != null) {
      let { a: endA, b: endB } = node.content.findDiffEnd(state.doc.content)
      const overlap = start - Math.min(endA, endB)
      if (overlap > 0) {
        endA += overlap
        endB += overlap
      }
      nv.innerView.dispatch(state.tr.replace(start, endB, node.slice(start, endA)).setMeta('fromOutside', true))
    }
  }
  // חץ למעלה/למטה בקצה הביאור: לביאור הסמוך בעמוד, ומהקצה – לגוף
  arrow(nv, v, dir) {
    if (!atEdgeLine(v, dir)) return false
    const k = this.pages.findIndex(p => p.order?.some(n => n.id === nv.row.id))
    if (k < 0) return false
    const list = this.pages[k].order,
      i = list.findIndex(n => n.id === nv.row.id)
    const next = list[i + dir]
    if (next && this.rows.get(next.id)) {
      this.mount(this.rows.get(next.id), dir < 0 ? 'end' : 'start')
      return true
    }
    this.toBody(this.pages[k], dir)
    return true
  }
  // dir<0: סוף הגוף בעמוד; dir>0: תחילת העמוד הבא
  toBody(pg, dir) {
    if (!pg) return
    const view = docState.view,
      doc = view.state.doc
    this.unmount()
    let pos
    if (!pg.brk) pos = dir < 0 ? doc.content.size : doc.content.size
    else pos = pg.brk.kind === 'inline' && dir < 0 ? pg.brk.pos - 1 : pg.brk.pos
    pos = Math.max(0, Math.min(pos, doc.content.size))
    const sel = TextSelection.near(doc.resolve(pos), dir < 0 ? -1 : 1)
    view.dispatch(view.state.tr.setSelection(sel).scrollIntoView())
    view.focus()
  }
}
