// העורך הראשי: מצב ProseMirror, תוספים, טיפול בעסקאות ועדכון כל הרכיבים אחרי שינוי
import { EditorState, Plugin } from 'prosemirror-state'
import { EditorView } from 'prosemirror-view'
import { history } from 'prosemirror-history'
import { keymap } from 'prosemirror-keymap'
import { baseKeymap } from 'prosemirror-commands'
import { dropCursor } from 'prosemirror-dropcursor'
import { gapCursor } from 'prosemirror-gapcursor'
import { tableEditing } from 'prosemirror-tables'
import { app } from '../ctx.js'
import { el } from '../util.js'
import { schema } from '../schema.js'
import { gapPlugin } from './linebox.js'
import { schedulePlace } from './place.js'
import { MetadataStep } from './metastep.js'
import { idPlugin, numberingPlugin, orphanPlugin, orphanKey, refreshNoteLabels } from './plugins.js'
import { NoteView } from './notes.js'
import { ImageView } from './imageview.js'
import { findPlugin } from '../ui/find.js'
import { bidiPlugin } from './bidi.js'
import { handleKey, editingKeys, invalidateKeys } from '../commands.js'
import { docCSS } from '../docstyles.js'
import * as F from '../fileops.js'

export class DocumentEditor {
  // רשימת התוספים של כל מצב עורך (חדשה בכל פעם, כי keymap תלוי בהגדרות המקשים)
  static plugins() {
    return [
      new Plugin({ props: { handleKeyDown: (v, e) => handleKey(v, e) } }),
      keymap(editingKeys()),
      keymap(baseKeymap),
      history({ depth: 500, newGroupDelay: 600 }),
      dropCursor({ color: '#b8862f' }),
      gapCursor(),
      tableEditing(),
      idPlugin,
      numberingPlugin,
      orphanPlugin,
      findPlugin, gapPlugin, bidiPlugin,
      new Plugin({ props: ImageView.props() }),
    ]
  }

  static makeState(doc, orphans) { return EditorState.create({ doc, plugins: DocumentEditor.plugins(), orphans }) }

  constructor(paper) {
    this.paper = paper
    this.styleEl = el('style', { id: 'doc-css' })
    document.head.append(this.styleEl)
    this.view = new EditorView(paper, {
      state: EditorState.create({ schema, plugins: DocumentEditor.plugins() }),
      dispatchTransaction: tr => this.dispatch(tr),
      nodeViews: DocumentEditor.nodeViews(),
      attributes: () => ({ class: 'ky-doc', dir: 'rtl', spellcheck: app.prefs?.spellcheck ? 'true' : 'false' }),
      handleTextInput: (view, from, to, text) => app.triggerInput(view, text),
      transformPasted: app.transformPasted,
      transformCopied: slice => app.transformCopied(slice),
      handlePaste: app.handlePaste,
      handleDOMEvents: {
        mouseover: (view, e) => { this.highlightAnchor(e); return false },
        focus() { app.emit('selection'); return false },
      },
    })
  }

  static nodeViews() { return { note: (n, v, g) => new NoteView(n, v, g), image: (n, v, g) => new ImageView(n, v, g) } }

  // מחבר את העורך ל־app (הממשק הישן נשמר כמו שהוא)
  install() {
    app.view = this.view
    app.makeState = DocumentEditor.makeState
    app.refreshNodeViews = () => this.refreshNodeViews()
    app.applyDocCSS = () => this.applyDocCSS()
    app.metaChanged = () => this.metaChanged()
    return this
  }

  dispatch(tr) {
    const view = this.view
    const before = view.state
    const metadata = tr.steps.filter(s => s instanceof MetadataStep).at(-1)
    if (metadata && app.tab) {
      if (JSON.stringify(app.tab.meta) !== metadata.after) Object.assign(app.tab.meta, JSON.parse(metadata.after))
      app.tab.metaSnapshot = metadata.after
      tr.setMeta('metaChanged', true)
    }
    const ns = before.apply(tr)
    if (tr.selectionSet || ns.doc !== before.doc) schedulePlace()
    view.updateState(ns)
    if (app.tab) app.tab.state = ns
    if (ns.doc !== before.doc || tr.getMeta(orphanKey)) {
      F.markChanged()
      app.emit('doc')
      app.pv.schedule()
    }
    if (metadata) { this.applyDocCSS(); invalidateKeys(); this.refreshNodeViews(); refreshNoteLabels(); F.markChanged(); app.emit('meta'); app.pv.schedule() }
    app.emit('selection')
  }

  // מעבר עכבר על מספר ביאור מדגיש את העוגן שלו
  highlightAnchor(e) {
    const r = e.target.closest && e.target.closest('.nref')
    this.paper.querySelectorAll('.ky-anchor.hl').forEach(x => x.classList.remove('hl'))
    if (r) this.paper.querySelectorAll(`.ky-anchor[data-anchor="${r.dataset.nid}"]`).forEach(x => x.classList.add('hl'))
  }

  refreshNodeViews() { this.view.setProps({ nodeViews: DocumentEditor.nodeViews() }) }
  applyDocCSS() { this.styleEl.textContent = docCSS(app.meta, '.ky-doc') }

  // שינוי בהגדרות החיבור נרשם כצעד עריכה (כדי שביטול יחזיר גם אותו)
  metaChanged() {
    const next = JSON.stringify(app.meta)
    const old = app.tab.metaSnapshot || next
    if (old !== next) this.view.dispatch(this.view.state.tr.step(new MetadataStep(old, next)))
    else { this.applyDocCSS(); app.emit('meta'); app.pv.schedule() }
  }
}
