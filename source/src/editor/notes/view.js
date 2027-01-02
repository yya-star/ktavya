// ביאורים: העורך הפנימי (NoteView – חלונית, בשורה, בלוח), סגירה, צורת העריכה של מערכת, מקשים
import { flatBackspace, noteBreak, noteEnter, noteLinePlugin } from '../flatedit.js'
import { fixedFormatPlugin } from '../fixedformat.js'
import { placeFloating } from '../../ui/float.js'
import { markGroup, groupBadge, noteGroup } from './groups.js'
import { noteFolded, unfold } from './fold.js'
import { makeSysNameEditable } from './rename.js'
import { noteOpenPref } from '../../ui/shell/docview-state.js'
import { EditorState, TextSelection, NodeSelection, Plugin } from 'prosemirror-state'
import { EditorView } from 'prosemirror-view'
import { StepMap } from 'prosemirror-transform'
import { undo, redo } from 'prosemirror-history'
import { keydownHandler } from 'prosemirror-keymap'
import { baseKeymap } from 'prosemirror-commands'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { editorHooks } from '../../ctx/editor.js'
import { events } from '../../ctx/events.js'
import { refreshNoteLabels } from '../plugins.js'
import { wordUnderlinePlugin } from '../wordunderline.js'
import { sentencePlugin } from '../sentenceselect.js'
import { bracketLivePlugin } from '../bracketlive.js'
import { startMarkerDrag } from '../markermove.js'
import { clipboardProps } from '../clipattrs.js'
import { isReadOnly, refusesEdit } from '../finaldoc.js'
import { writingLast } from '../../doc/lastlines.js'
import { trackComposePlugin } from '../track/compose.js'
import { noteEdit, tracked } from '../track/dispatch.js'

export function closeNote(nv, opts = {}) {
  if (!nv) return
  if (nv.isDesk) {
    nv.desk.gotoBody(nv.id)
    return
  }
  if (nv.isPage && nv.parent) return services.pageWrite.closeNested(nv)
  const outer = nv.outerView
  let pos
  try {
    pos = nv.getPos()
  } catch (e) {
    pos = null
  }
  if (pos == null) {
    nv.close()
    return
  }
  let ret = pos + nv.node.nodeSize
  // חוזרים תמיד לאחרי הציון (אחרי המילה), גם כשהסמן היה באמצע המילה (בקשת המשתמש).
  // רק כשהסמן היה אחרי הציון (למשל אחרי רווח) – חוזרים לאותו מקום אחריו.
  if (nv.returnGap != null) ret = pos + nv.node.nodeSize + nv.returnGap
  else if (nv.returnDelta != null && nv.returnDelta !== 0 && nv.returnAfter)
    ret = pos - nv.returnDelta + nv.node.nodeSize
  let tr = outer.state.tr
  // ביאור חדש שנסגר בלי שנכתב בו דבר – לא משאירים ציון ריק בגוף
  const cur = outer.state.doc.nodeAt(pos)
  if (
    nv.isNew &&
    cur &&
    cur.type.name === 'note' &&
    cur.content.size === 0 &&
    docState.meta?.settings?.keepEmptyNotes !== true
  ) {
    tr.delete(pos, pos + cur.nodeSize)
    if (ret > pos) ret -= Math.min(cur.nodeSize, ret - pos)
  }
  ret = Math.max(0, Math.min(ret, tr.doc.content.size))
  tr = tr.setSelection(TextSelection.near(tr.doc.resolve(ret)))
  outer.dispatch(tr.scrollIntoView())
  if (nv.innerView) nv.close()
  outer.focus()
  if (outer !== docState.view) {
    // חזרה להערה ההורה
    const parent = findNoteViewByInner(outer)
    if (parent) docState.activeInner = parent
  } else docState.activeInner = null
}

/** בחיבור גדול גם כתיבה של אותו טקסט מאטה כל אות, כי הדפדפן מחשב מחדש את העיצוב @param {HTMLElement} e @param {string} text */
const write = (e, text) => {
  if (e.textContent !== text) e.textContent = text
}

export const openViews = new Set()
export function findNoteViewByInner(inner) {
  for (const nv of openViews) if (nv.innerView === inner) return nv
  if (services.pageWrite?.live?.innerView === inner) return services.pageWrite.live
  for (const card of services.desk?.cards?.values() || []) if (card.innerView === inner) return card
  return null
}
// צורת העריכה של מערכת. 'default' (או ריק) = הצורה האחידה שנבחרה בהגדרות לכל הביאורים
export const NOTE_EDIT_MODES = [
  ['line', 'שורה מתחת לשורה (כמו Ctrl+1)'],
  ['paragraph', 'מתחת לפסקה'],
  ['inline', 'מסגרת בתוך הטקסט'],
  ['popup', 'חלון צף'],
  ['panel', 'חלונית תחתונה']
]
export function editMode(s) {
  // בכתיבה על הדף העורך מוסתר – ביאור שלא נכתב על הדף עצמו (ui/pages/onpage.js, takes) נפתח בחלונית צפה
  if (userPrefs.prefs.view === 'pages' && userPrefs.prefs.onPage && !docState.meta?.word && !docState.meta?.leaflet)
    return 'panel'
  // גם ב"עמודי Word" (ui/wordpages) הציון שבעורך מחוץ למסך, וחלון שנפתח לידו לא נראה
  if (services.wordPages?.tab) return 'panel'
  const m = s && s.edit
  if (m && m !== 'default') return m
  // הסטנדרט = איפה הביאורים נפתחים בחיבור (נשמר מקומית, ui/shell/docview-state.js); meta.settings.noteEdit כבר לא משפיע
  return noteOpenPref()
}
export function openNoteViews() {
  return [...openViews]
}

// מקשים בתוך עורך ההערה
function innerKeys(nv) {
  const bindings = {
    Escape: () => {
      closeNote(nv)
      return true
    },
    'Mod-z': () => undo(nv.outerRoot().state, nv.outerRoot().dispatch),
    'Mod-y': () => redo(nv.outerRoot().state, nv.outerRoot().dispatch),
    'Shift-Mod-z': () => redo(nv.outerRoot().state, nv.outerRoot().dispatch),
    Enter: noteEnter,
    Backspace: flatBackspace,
    'Shift-Enter': noteBreak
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
      e.preventDefault()
      e.stopPropagation()
      const act = () => {
        const pageNote = services.pageWrite?.live
        if (pageNote && pageNote.node.attrs.id === this.node.attrs.id) {
          closeNote(pageNote)
          return
        }
        if (this.innerView) {
          closeNote(this)
          return
        }
        let pos
        try {
          pos = this.getPos()
        } catch (err) {
          return
        }
        if (pos == null) return
        const ov = this.outerView
        docState.pendingReturn = null
        ov.dispatch(ov.state.tr.setSelection(NodeSelection.create(ov.state.doc, pos)))
      }
      // לחיצה פותחת (בשחרור העכבר); אם העכבר זז בלחיצה – גוררים את הציון למקום אחר
      if (e.isTrusted) startMarkerDrag(this, e, act)
      else act()
    })
    this.dom.addEventListener('click', e => {
      if (this.innerView && !this.innerView.dom.contains(e.target)) {
        e.stopPropagation()
        setTimeout(() => this.innerView && this.innerView.focus(), 0)
      }
    })
    this.render()
  }
  outerRoot() {
    return docState.view
  }
  sysCfg() {
    return docState.sys(this.node.attrs.sys)
  }
  render() {
    // בתצוגת דפים ביאור שבגוף נערך בתחתית העמוד, ולכן הציון מוצג בלי תוכן
    const inPage = !!services.pageWrite?.handles(this)
    const sig =
      this.node.attrs.sys +
      '|' +
      (docState.labels.get(this.node.attrs.id) || {}).mark +
      '|' +
      this.node.textContent +
      '|' +
      !!this.innerView +
      '|' +
      JSON.stringify(docState.sys(this.node.attrs.sys)) +
      '|' +
      editMode(this.sysCfg()) +
      '|' +
      inPage
    const folded = editMode(this.sysCfg()) === 'inline' && noteFolded(this.node.attrs.id) // סגור בתצוגה בזרימה
    if (sig + folded === this._sig) return
    this._sig = sig + folded
    const s = this.sysCfg()
    this.dom.dataset.sys = this.node.attrs.sys
    this.dom.dataset.nid = this.node.attrs.id
    this.dom.style.setProperty('--nc', s.color || '#777')
    this.dom.classList.toggle('raise', !!s.raise)
    markGroup(this.dom, s) // הערת Office / כותרת צד / ביאור
    this.dom.classList.toggle('inlinemode', editMode(s) === 'inline' && !inPage)
    this.dom.classList.toggle('nclosed', folded && !inPage && !this.innerView)
    const l = docState.labels.get(this.node.attrs.id)
    const txt = l ? l.mark : ''
    write(this.labelEl, txt || '◦')
    this.labelEl.classList.toggle('nomark', !txt)
    const text = this.node.textContent
    this.dom.title = s.name + (text ? ': ' + text.slice(0, 300) : ' (ריקה)')
    if (
      (editMode(s) === 'inline' || (this.outerView !== docState.view && services.pageWrite?.active)) &&
      !this.innerView &&
      !inPage &&
      !folded
    ) {
      this.previewEl.classList.toggle('nested-preview', this.outerView !== docState.view)
      // כותרת צד – תווית בלי סוגריים
      const own = noteGroup(s) === 'side' && this.outerView === docState.view
      write(this.previewEl, !text ? '' : own ? text : ' (' + text + ')')
      this.previewEl.style.display = text ? '' : 'none'
    } else {
      write(this.previewEl, '')
      this.previewEl.style.display = 'none'
    }
    this.dom.classList.toggle('empty', !text)
  }
  // "ביאור נשאר פתוח": עורך שמתחת לשורה לא נסגר כשחוזרים לכתוב בגוף, רק ב־Esc, באותו קיצור או ב־✕
  get keptOpen() {
    return (
      docState.meta?.settings?.keepNotesOpen !== false &&
      ['line', 'paragraph'].includes(editMode(this.sysCfg())) &&
      this.outerView === docState.view
    )
  }
  selectNode() {
    this.dom.classList.add('ProseMirror-selectednode')
    // בתצוגת דפים – עוברים לביאור בתחתית העמוד (בחיצים רק בוחרים את הציון)
    const pw = services.pageWrite
    if (pw?.handles(this) && !this.innerView) {
      if (!pw.fromArrow()) {
        const id = this.node.attrs.id
        setTimeout(() => pw.focusNote(id), 0)
      }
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
    // בכתיבה על הדף הטקסט נכתב בעמוד עצמו, והעורך מוסתר
    this.onPage = !!services.pv?.onPage?.takes(this)
    const mode = this.onPage ? 'page' : editMode(s)
    // רק עורך אחד מתחת לשורה בכל פעם: סוגרים ביאור שנשאר פתוח
    for (const other of [...openViews])
      if (other !== this && other.outerView === this.outerView && other.keptOpen) other.close()
    if (docState.pendingReturn && docState.pendingReturn.id === this.node.attrs.id) {
      this.returnDelta = docState.pendingReturn.delta ?? null
      this.returnAfter = !!docState.pendingReturn.before
      this.returnGap = docState.pendingReturn.gap ?? null
      this.isNew = !!docState.pendingReturn.isNew
      docState.pendingReturn = null
    } else {
      this.returnDelta = null
      this.returnGap = null
      this.isNew = false
    }
    let mount
    if (mode === 'inline') unfold(this.node.attrs.id) // ביאור שנפתח לעריכה נשאר פתוח אחרי Esc
    if (mode === 'inline') {
      this.box = document.createElement('span')
      this.box.className = 'note-inline'
      markGroup(this.box, s)
      this.dom.append(this.box)
      mount = this.box
    } else if (this.onPage) {
      this.box = document.createElement('div')
      this.box.className = 'note-onpage'
      docState.notePanel.el.before(this.box)
      mount = this.box
    } else if (mode === 'panel' && docState.notePanel) {
      this.box = docState.notePanel.open(this, s)
      markGroup(docState.notePanel.el, s)
      mount = this.box
    } else {
      this.box = document.createElement('div')
      this.box.className = 'note-pop'
      markGroup(this.box, s)
      this.box.dir = 'rtl'
      const head = document.createElement('div')
      head.className = 'note-pop-head'
      head.style.setProperty('--nc', s.color)
      const l = docState.labels.get(this.node.attrs.id)
      head.innerHTML = `<span class="np-sys"></span><span class="np-lab"></span><span class="np-hint">${leaveKeys(s)} לחזרה</span>`
      const path = [s.name]
      let owner = this.outerView
      while (owner && owner !== docState.view) {
        const parent = openNoteViews().find(n => n.innerView === owner)
        if (!parent) break
        path.unshift(docState.sys(parent.node.attrs.sys).name)
        owner = parent.outerView
      }
      // בלי "גוף החיבור" – רק שם ההערות (ובביאור בתוך ביאור – ההורה › הפנימי)
      const sysEl = head.querySelector('.np-sys'),
        own = document.createElement('span')
      own.textContent = path.pop()
      if (path.length) sysEl.append(path.join(' › ') + ' › ')
      sysEl.append(own)
      makeSysNameEditable(own, this.node.attrs.sys, () => this.innerView?.focus())
      head.querySelector('.np-lab').textContent = l ? l.label : ''
      const closeBtn = document.createElement('button')
      closeBtn.className = 'np-close'
      closeBtn.textContent = '✕'
      closeBtn.title = 'סגירה וחזרה לטקסט'
      closeBtn.addEventListener('mousedown', e => {
        e.preventDefault()
        closeNote(this)
      })
      const label = head.querySelector('.np-lab')
      label.title = 'חזרה למקום הכתיבה'
      label.addEventListener('mousedown', e => {
        e.preventDefault()
        closeNote(this)
      })
      head.querySelector('.np-sys').before(groupBadge(s)) // סמל + שם הקבוצה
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
      state: EditorState.create({
        doc: this.node,
        plugins: [
          new Plugin({ props: { handleKeyDown: (v, e) => services.handleKey(v, e) || keys(v, e) || base(v, e) } }),
          noteLinePlugin,
          fixedFormatPlugin,
          wordUnderlinePlugin,
          bracketLivePlugin,
          sentencePlugin,
          trackComposePlugin
        ]
      }),
      dispatchTransaction: this.dispatchInner.bind(this),
      nodeViews: { note: (n, v, g) => new NoteView(n, v, g) },
      editable: () => !isReadOnly(),
      attributes: {
        class: 'note-editor ky-doc' + (s.smartIndent ? ' smart-indent' : ''),
        style: 'text-align-last:' + (s.lastCenter || writingLast(docState.meta) ? 'center' : 'auto'),
        dir: 'rtl',
        spellcheck: userPrefs.prefs?.spellcheck ? 'true' : 'false',
        'data-sys': this.node.attrs.sys,
        'data-note-id': this.node.attrs.id
      },
      handleTextInput(view, from, to, text) {
        const cfg = nv.sysCfg()
        if (docState.tab.meta.settings.triggers && cfg.close && text === cfg.close) {
          closeNote(nv)
          return true
        }
        return editorHooks.triggerInput(view, text)
      },
      handleDOMEvents: {
        focus: () => {
          docState.activeInner = nv
          events.emit('selection', 'focus')
          return false
        },
        mousedown: () => {
          if (nv.outerView.hasFocus()) setTimeout(() => nv.innerView && nv.innerView.focus(), 0)
          return false
        }
      },
      ...clipboardProps,
      handlePaste: editorHooks.handlePaste,
      transformPasted: editorHooks.transformPasted,
      transformPastedHTML: (html, view) => editorHooks.transformPastedHTML(html, view)
    })
    openViews.add(this)
    docState.activeInner = this
    this.dom.classList.add('open')
    this.previewEl.style.display = 'none'
    const iv = this.innerView
    iv.dispatch(iv.state.tr.setSelection(TextSelection.atEnd(iv.state.doc)))
    setTimeout(() => {
      if (this.innerView) {
        this.innerView.focus()
        refreshNoteLabels(mount)
      }
    }, 0)
    // אחרי לחיצת עכבר הדפדפן עלול להחזיר את המיקוד לגוף – מחזירים להערה
    setTimeout(() => {
      if (this.innerView && !this.innerView.hasFocus() && this.outerView.hasFocus()) this.innerView.focus()
    }, 90)
    events.emit('noteOpen', this)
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
    this.cleanupGap?.()
    this.cleanupGap = null
    const iv = this.innerView
    this.innerView = null
    iv.destroy()
    openViews.delete(this)
    if (this._onScroll) {
      window.removeEventListener('scroll', this._onScroll, true)
      window.removeEventListener('resize', this._onScroll)
    }
    if (this.box) {
      if (this.box.classList.contains('note-panel-body') && docState.notePanel) docState.notePanel.close(this)
      else this.box.remove()
    }
    this.box = null
    this.onPage = false
    this.dom.classList.remove('open')
    if (docState.activeInner === this) docState.activeInner = null
    this.render()
    events.emit('noteClose', this)
  }
  dispatchInner(tr) {
    if (refusesEdit(tr)) return
    if (!tr.getMeta('fromOutside')) tr = tracked(this.innerView.state, tr)
    const { state, transactions } = this.innerView.state.applyTransaction(tr)
    this.innerView.updateState(state)
    if (!tr.getMeta('fromOutside')) {
      const outerTr = noteEdit(this.outerView, tr)
      const offsetMap = StepMap.offset(this.getPos() + 1)
      for (const t of transactions) for (const step of t.steps) outerTr.step(step.map(offsetMap))
      if (outerTr.docChanged) this.outerView.dispatch(outerTr)
    }
    events.emit('selection')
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
        if (overlap > 0) {
          endA += overlap
          endB += overlap
        }
        this.innerView.dispatch(state.tr.replace(start, endB, node.slice(start, endA)).setMeta('fromOutside', true))
      }
    }
    this.render()
    return true
  }
  destroy() {
    if (this.innerView) this.close()
  }
  stopEvent(event) {
    return !!(this.innerView && this.innerView.dom.contains(event.target))
  }
  ignoreMutation() {
    return true
  }
}

const ARROWS = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' }
/** המקשים שסוגרים את חלון ההערה; לסוג הערה ממסמך Word אין מקש משלו @param {{ key?: string }} sys */
export const leaveKeys = sys => 'Esc' + (sys.key ? ' או ' + keyName(sys.key) : '')
export function keyName(k) {
  if (!k) return ''
  return k
    .replace('Mod-', 'Ctrl+')
    .replace('Shift-', 'Shift+')
    .replace('Alt-', 'Alt+')
    .replace(/Arrow\w+$/, a => ARROWS[a] || a)
}
