// @ts-check
// בחירת כל הטקסט בסגנון מסוים (כמו "בחר את כל המופעים" ב־Word), כדי להחיל עליו עיצוב בבת אחת.
// StyleSelection היא בחירה של ProseMirror עם טווח לכל פסקה בסגנון. פקודות העיצוב עוברות על כל הטווחים (selection.ranges).
// כדי שלא יימחק טקסט בטעות: הקלדה, מחיקה, Enter או הדבקה מבטלים קודם את הבחירה (הסמן עובר לסוף הפסקה הראשונה).
import { TextSelection, Plugin } from 'prosemirror-state'
// החבילה המצורפת (vendor/runtime.js) לא מייצאת את Selection ו־SelectionRange – לוקחים אותם מ־TextSelection
const Selection = Object.getPrototypeOf(TextSelection)
const rangeOf = (doc, a, b) => {
  const R = /** @type {any} */ (TextSelection.create(doc, a).ranges[0]).constructor
  return new R(doc.resolve(a), doc.resolve(b))
}
import { Decoration, DecorationSet } from 'prosemirror-view'
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'

export class StyleSelection extends Selection {
  constructor(doc, spans, key) {
    const ranges = spans.map(([a, b]) => rangeOf(doc, a, b))
    super(ranges[0].$from, ranges[ranges.length - 1].$to, ranges)
    this.key = key
    this.spans = spans
  }
  get visible() {
    return false
  } // את הבחירה מציירים בקישוטים, לא בבחירה של הדפדפן
  map(doc, mapping) {
    const spans = this.spans.map(([a, b]) => [mapping.map(a, 1), mapping.map(b, -1)]).filter(([a, b]) => b > a)
    return spans.length
      ? new StyleSelection(doc, spans, this.key)
      : TextSelection.near(doc.resolve(mapping.map(this.spans[0][0])))
  }
  eq(other) {
    return (
      other instanceof StyleSelection &&
      other.key === this.key &&
      other.spans.length === this.spans.length &&
      other.spans.every(([a, b], i) => a === this.spans[i][0] && b === this.spans[i][1])
    )
  }
  toJSON() {
    return { type: 'kystyle', key: this.key, spans: this.spans }
  }
  static fromJSON(doc, json) {
    return new StyleSelection(doc, json.spans, json.key)
  }
  getBookmark() {
    return TextSelection.create(this.$from.doc, this.from, this.from).getBookmark()
  }
}
Selection.jsonID('kystyle', StyleSelection)

// מפתח הסגנון של פסקה/כותרת, כמו בחלונית הסגנונות: 'body' וכו', ובכותרות 'h1'...
export function styleKeyOf(node, meta = docState.meta) {
  // כותרת במסמך Word: הסגנון של הקובץ עצמו
  if (meta?.word && Object.hasOwn(meta.styles.para, node.attrs.style)) return node.attrs.style
  if (node.type.name === 'heading') return 'h' + node.attrs.level
  if (node.type.name === 'paragraph') return node.attrs.style || meta?.settings?.defaultStyle || 'body'
  return null
}

/** בוחר את כל הפסקאות בסגנון key בגוף החיבור (לא בתוך ביאורים). מחזיר את מספר הפסקאות */
export function selectStyle(key, view = docState.view) {
  if (!view || !key) return 0
  const spans = []
  view.state.doc.descendants((node, pos) => {
    if (node.type.name === 'note') return false
    if (!node.isTextblock) return true
    if (styleKeyOf(node) === key && node.content.size) spans.push([pos + 1, pos + node.nodeSize - 1])
    return false
  })
  if (!spans.length) {
    services.toast?.('אין בחיבור טקסט בסגנון הזה')
    return 0
  }
  selectSpans(view, spans, key)
  services.toast?.(`נבחרו ${spans.length} פסקאות בסגנון. עיצוב שתבחרו יחול על כולן. הקלדה או לחיצה מבטלות את הבחירה.`)
  return spans.length
}

/** בחירה של כמה קטעי טקסט יחד. key מבדיל בין סוגי בחירה @param {any} view @param {number[][]} spans @param {string} key */
export function selectSpans(view, spans, key) {
  view.dispatch(view.state.tr.setSelection(new StyleSelection(view.state.doc, spans, key)).scrollIntoView())
  view.focus()
}

const collapse = view => {
  const s = view.state.selection
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, s.spans[0][1])))
}
/** לפני הדבקה: בחירה לפי סגנון מתבטלת, כדי שההדבקה לא תחליף את כל הפסקאות */
export const dropStyleSelection = view => {
  if (view.state.selection instanceof StyleSelection) collapse(view)
}
const SAFE_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'])
export const styleSelectPlugin = new Plugin({
  props: {
    decorations(state) {
      const s = state.selection
      if (!(s instanceof StyleSelection)) return null
      return DecorationSet.create(
        state.doc,
        s.spans.map(([a, b]) => Decoration.inline(a, b, { class: 'style-sel' }))
      )
    },
    handleTextInput(view, from, to, text) {
      if (!(view.state.selection instanceof StyleSelection)) return false
      collapse(view)
      view.dispatch(view.state.tr.insertText(text))
      return true
    },
    handleKeyDown(view, e) {
      if (!(view.state.selection instanceof StyleSelection) || SAFE_KEYS.has(e.key)) return false
      if (e.ctrlKey || e.metaKey) return /^(z|y|x)$/i.test(e.key) ? (collapse(view), false) : false // קיצורי עיצוב חלים על הכול; ביטול – אחרי ביטול הבחירה
      if (e.key === 'Escape') {
        collapse(view)
        return true
      }
      collapse(view)
      return ['Backspace', 'Delete', 'Enter'].includes(e.key)
    },
    handlePaste(view) {
      dropStyleSelection(view)
      return false
    },
    handleClick(view) {
      return false
    }
  }
})
