// העורך הראשי: מצב ProseMirror, תוספים, טיפול בעסקאות ועדכון כל הרכיבים אחרי שינוי
import { EditorState, Plugin } from 'prosemirror-state'
import { EditorView } from 'prosemirror-view'
import { history } from 'prosemirror-history'
import { keymap } from 'prosemirror-keymap'
import { baseKeymap } from 'prosemirror-commands'
import { dropCursor } from 'prosemirror-dropcursor'
import { gapCursor } from 'prosemirror-gapcursor'
import { tableEditing } from 'prosemirror-tables'
import { docState } from '../ctx/doc.js'
import { userPrefs } from '../ctx/prefs.js'
import { services } from '../ctx/services.js'
import { editorHooks } from '../ctx/editor.js'
import { events } from '../ctx/events.js'
import { el } from '../util.js'
import { schema } from '../doc/schema.js'
import { gapPlugin } from './linebox.js'
import { schedulePlace } from './place.js'
import { MetadataStep, adoptMeta } from './metastep.js'
import { isReadOnly, refusesEdit } from './finaldoc.js'
import { exactMarkUndo } from './markundo.js'
import { undoNames } from './undolist.js'
import { sameFlow } from '../doc/pagedecor.js'
import { idPlugin, numberingPlugin, orphanPlugin, orphanKey, refreshNoteLabels } from './plugins.js'
import { NoteView } from './notes.js'
import { ImageView } from './imageview.js'
import { TitleView } from './titleview.js'
import { InlineImageView } from './inlineimageview.js'
import { findPlugin } from '../ui/shell/find.js'
import { bidiPlugin } from './bidi.js'
import { pageWritePlugin } from '../ui/pages/pagewrite.js'
import { plColsPlugin } from '../ui/pages/pagewrite/cols.js'
import { pageSizesPlugin } from '../ui/pages/pagewrite/pagesizes.js'
import { colsTagPlugin } from './colstag.js'
import { refViews } from '../ui/pages/pagewrite/refs.js'
import { wordNumPlugin } from '../word/wordmode.js'
import { leafletPlugin } from '../leaflet/plugin.js'
import { autoListPlugin } from './autolist.js'
import { flatListPlugin } from './flatedit.js'
import { bracketLivePlugin } from './bracketlive.js'
import { fixedFormatPlugin } from './fixedformat.js'
import { styleSelectPlugin } from './styleselect.js'
import { navHistoryPlugin } from './navhistory.js'
import { openField, refsPlugin } from './xref.js'
import { installMarginSelect } from './marginselect.js'
import { sentencePlugin } from './sentenceselect.js'
import { tabStopsPlugin } from './tabstops.js'
import { borderJoinPlugin } from './joinview.js'
import { tableKeysPlugin } from './tablekeys.js'
import { tableWidthPlugin } from './tablewidth.js'
import { TableView } from './tableview.js'
import { tableRowsPlugin } from './tablerows.js'
import { borderPainterPlugin } from './borderpainter.js'
import { rowHeightPlugin } from './rowheight.js'
import { commentsPlugin } from './comments.js'
import { typingAlignPlugin } from './paracarry.js'
import { pluginEventsPlugin } from '../plugins/host.js'
import { pluginMarksPlugin } from '../plugins/marks.js'
import { handleKey, editingKeys, invalidateKeys } from '../commands.js'
import { docCSS } from '../doc/docstyles.js'
import { doneCommentsCSS } from '../doc/comments.js'
import * as F from '../io/fileops.js'
import { clipboardProps } from './clipattrs.js'
import { trackComposePlugin } from './track/compose.js'
import { tracked } from './track/dispatch.js'
import { paintDisplay, trackDisplayPlugin } from './track/display.js'
import { wordSectionsPlugin } from './wordsections.js'
import { wordUnderlinePlugin } from './wordunderline.js'

exactMarkUndo()

export class DocumentEditor {
  // רשימת התוספים של כל מצב עורך (חדשה בכל פעם, כי keymap תלוי בהגדרות המקשים)
  static plugins() {
    return [
      tableKeysPlugin, // לפני המקשים הכלליים: Tab בטבלה עובר בין תאים
      borderPainterPlugin, // לפני כל גרירה אחרת בטבלה
      tableWidthPlugin, // לפני tableEditing: גרירת קו עמודה אינה בחירת תאים
      rowHeightPlugin,
      new Plugin({ props: { handleKeyDown: (v, e) => handleKey(v, e) } }),
      keymap(editingKeys()),
      keymap(baseKeymap),
      history({ depth: 500, newGroupDelay: 600 }),
      undoNames, // אחרי history: קורא ממנה כמה צעדים יש
      dropCursor({ color: '#b8862f' }),
      gapCursor(),
      tableEditing(),
      idPlugin,
      numberingPlugin,
      orphanPlugin,
      findPlugin,
      gapPlugin,
      bidiPlugin,
      pageWritePlugin,
      plColsPlugin,
      pageSizesPlugin,
      colsTagPlugin,
      wordNumPlugin(),
      wordSectionsPlugin, // אחרי idPlugin: מזהה כל פסקה לפי המזהה שלה
      tableRowsPlugin,
      flatListPlugin, // רשימות בתאים ובביאורים
      leafletPlugin,
      new Plugin({ props: ImageView.props() }),
      autoListPlugin,
      bracketLivePlugin,
      fixedFormatPlugin,
      wordUnderlinePlugin,
      navHistoryPlugin,
      refsPlugin,
      tabStopsPlugin,
      borderJoinPlugin,
      commentsPlugin,
      sentencePlugin, // אחרי הקישורים וההערות: Ctrl+לחיצה עליהם פותחת אותם
      trackComposePlugin,
      trackDisplayPlugin, // מה שמוסתר בתצוגות "ללא סימונים" ו"מקור"
      styleSelectPlugin, // בחירה לפי סגנון
      typingAlignPlugin, // שורה אחרונה במרכז – לא בזמן ההקלדה (editor/paracarry.js)
      pluginMarksPlugin, // סימונים של תוספים – קישוטים בלבד
      pluginEventsPlugin // אירועי בחירה ושינוי לתוספים (plugins/host.js)
    ]
  }

  static makeState(doc, orphans) {
    return EditorState.create({ doc, plugins: DocumentEditor.plugins(), orphans })
  }

  constructor(paper) {
    this.paper = paper
    this.styleEl = el('style', { id: 'doc-css' })
    document.head.append(this.styleEl)
    // במסמך Word גובה השורה נמדד מהגופן (doc/fontline.js), ולכן נקבע שוב כשהוא נטען
    document.fonts?.addEventListener?.('loadingdone', () => docState.tab && docState.meta?.word && this.applyDocCSS())
    this.view = new EditorView(paper, {
      state: EditorState.create({ schema, plugins: DocumentEditor.plugins() }),
      dispatchTransaction: tr => this.dispatch(tr),
      nodeViews: DocumentEditor.nodeViews(),
      editable: () => !isReadOnly(),
      attributes: () => ({ class: 'ky-doc', dir: 'rtl', spellcheck: userPrefs.prefs?.spellcheck ? 'true' : 'false' }),
      handleTextInput: (view, from, to, text) => editorHooks.triggerInput(view, text),
      transformPasted: editorHooks.transformPasted,
      transformPastedHTML: (html, view) => editorHooks.transformPastedHTML(html, view),
      transformCopied: slice => editorHooks.transformCopied(slice),
      ...clipboardProps,
      handlePaste: editorHooks.handlePaste,
      // לחיצה כפולה על מפריד – עריכת הכיתוב והמראה
      handleDoubleClickOn: (view, pos, node, nodePos, e, direct) => {
        if (!direct) return false
        if (node.type.name === 'divider') {
          import('../ui/dividerdlg.js').then(m => m.dividerDialog(nodePos))
          return true
        }
        if (node.type.name === 'index_block') {
          import('../ui/dialogs/refs.js').then(m => m.indexDialog(nodePos))
          return true
        }
        if (node.type.name === 'toc') {
          import('../ui/dialogs/refs.js').then(m => m.tocDialog(nodePos))
          return true
        }
        if (openField(view, node, nodePos)) return true
        if (node.type.name === 'section_break') {
          import('../ui/dialogs/section.js').then(m => m.sectionDialog(nodePos))
          return true
        }
        return false
      },
      handleDOMEvents: {
        mouseover: (view, e) => {
          this.highlightAnchor(e)
          return false
        },
        focus() {
          // הסמן חזר לגוף: עורכי הביאורים קובעים את activeInner כשהם מקבלים מיקוד, וכאן הוא מתאפס
          if (docState.activeInner) docState.activeInner = null
          events.emit('selection', 'focus')
          return false
        }
      }
    })
  }

  static nodeViews() {
    return {
      note: (n, v, g) => new NoteView(n, v, g),
      image: (n, v, g) => new ImageView(n, v, g),
      table: n => new TableView(n),
      title_page: (n, v, g) => new TitleView(n, v, g),
      inline_image: (n, v, g) => new InlineImageView(n, v, g),
      ...refViews
    }
  } // refViews – מספרי עמודים בפריסת הדפסה

  // מחבר את העורך ל־app (הממשק הישן נשמר כמו שהוא)
  install() {
    docState.view = this.view
    installMarginSelect(this.paper)
    paintDisplay()
    editorHooks.makeState = DocumentEditor.makeState
    editorHooks.refreshNodeViews = state => this.refreshNodeViews(state)
    editorHooks.applyDocCSS = () => this.applyDocCSS()
    editorHooks.metaChanged = options => this.metaChanged(options)
    return this
  }

  dispatch(tr) {
    if (refusesEdit(tr)) return
    const view = this.view
    const before = view.state
    tr = tracked(before, tr)
    const settings = tr.steps.filter(s => s instanceof MetadataStep),
      metadata = settings.at(-1),
      // רק הרקע של העמודים השתנה: מציירים אותו שוב, בלי עימוד
      backdrop = !!metadata && sameFlow(settings[0].before, metadata.after)
    if (metadata && docState.tab) {
      const meta = docState.tab.meta
      if (JSON.stringify(meta) !== metadata.after) adoptMeta(meta, metadata.after)
      docState.tab.metaSnapshot = metadata.after
      if (!backdrop) tr.setMeta('metaChanged', true)
    }
    const ns = before.apply(tr)
    if (tr.selectionSet || ns.doc !== before.doc) schedulePlace()
    services.pageWrite?.near.expect(tr)
    view.updateState(ns)
    if (docState.tab) docState.tab.state = ns
    // מה שקורה אחרי העדכון (טיוטה, עימוד, תצוגות) לא יכול לעצור את העריכה עצמה
    try {
      if (ns.doc !== before.doc || tr.getMeta(orphanKey)) {
        if (!tr.getMeta('xrefRefresh')) F.markChanged() // רענון טקסט ההפניות אינו שינוי של המשתמש
        events.emit('doc', tr)
        services.pv.schedule('doc')
      }
      if (backdrop) {
        F.markChanged()
        events.emit('decor')
      } else if (metadata) {
        this.applyDocCSS()
        invalidateKeys()
        if (!tr.getMeta('keepEditors')) this.refreshNodeViews()
        refreshNoteLabels()
        F.markChanged()
        events.emit('meta')
        services.pv.schedule()
      }
    } catch (e) {
      services.logError?.(e, 'dispatch')
    }
    events.emit('selection')
  }

  // מעבר עכבר על מספר ביאור מדגיש את העוגן שלו
  highlightAnchor(e) {
    const r = e.target.closest && e.target.closest('.nref')
    this.paper.querySelectorAll('.ky-anchor.hl').forEach(x => x.classList.remove('hl'))
    if (r) this.paper.querySelectorAll(`.ky-anchor[data-anchor="${r.dataset.nid}"]`).forEach(x => x.classList.add('hl'))
  }

  /** @param {any} [state] מצב חדש לעורך, שמצויר באותה פעם */
  refreshNodeViews(state = this.view.state) {
    this.view.setProps({ state, nodeViews: DocumentEditor.nodeViews() })
  }
  applyDocCSS() {
    this.styleEl.textContent = docCSS(docState.meta, '.ky-doc') + doneCommentsCSS(docState.meta)
  }

  // שינוי בהגדרות החיבור נרשם כצעד עריכה (כדי שביטול יחזיר גם אותו). tr – שינוי בטקסט שהוא חלק מאותה פעולה
  metaChanged({ keepEditors = false, tr = null } = {}) {
    const next = JSON.stringify(docState.meta)
    const old = docState.tab.metaSnapshot || next
    if (old !== next)
      this.view.dispatch(
        (tr || this.view.state.tr).step(new MetadataStep(old, next)).setMeta('keepEditors', keepEditors)
      )
    else if (tr?.docChanged) this.view.dispatch(tr)
    else {
      this.applyDocCSS()
      events.emit('meta')
      services.pv.schedule()
    }
  }
}
