// הדבקה, העתקה וקיצורי פתיחת ביאור בהקלדה.
// משותף לעורך הראשי, לעורכי הביאורים ולשולחן הביאורים (דרך app.transformPasted / app.handlePaste / app.triggerInput).
import { Fragment, Slice } from 'prosemirror-model'
import { schema } from '../doc/schema.js'
import { newId } from '../util.js'
import { createNote } from './notes.js'
import { TextTools } from '../ui/styles/texttools.js'

// סימונים שנשמרים בהדבקה "התאמה לסגנון": רק סימוני תוכן, לא עיצוב חיצוני
const KEEP_MARKS = new Set(['bold', 'italic', 'underline', 'sup', 'sub', 'anchor', 'dibur', 'source', 'quote', 'spaced', 'rashi', 'inline_note'])
const STYLE_ATTRS_RESET = { style: null, align: null, font: null, size: null, lineHeight: null, lineExact: null, spaceBefore: null, spaceAfter: null, indent: null, firstIndent: null }

export class PasteFilters {
  // בונה מחדש את תוכן החתיכה; mapNode מחזיר צומת חדש, או null כדי להשמיט אותו
  static rebuild(slice, mapNode) {
    const walk = frag => {
      const out = []
      frag.forEach(n => { const r = mapNode(n, walk); if (r) out.push(r) })
      return Fragment.from(out)
    }
    return new Slice(walk(slice.content), slice.openStart, slice.openEnd)
  }

  // מזהים חדשים לכל ביאור ובלוק מודבק, כולל עדכון העוגנים שמצביעים אליהם
  static regenIds(slice) {
    const map = {}
    slice.content.descendants(n => { if (n.type.name === 'note' && n.attrs.id) map[n.attrs.id] = newId('n'); return true })
    return PasteFilters.rebuild(slice, (n, walk) => {
      const marks = n.marks.map(m => m.type.name === 'anchor' && map[m.attrs.nid] ? schema.marks.anchor.create({ nid: map[m.attrs.nid] }) : m)
      if (n.isText) return n.mark(marks)
      let attrs = n.attrs
      if ('id' in attrs) attrs = { ...attrs, id: n.type.name === 'note' ? (map[attrs.id] || newId('n')) : (attrs.id ? newId('b') : null) }
      return n.type.create(attrs, walk(n.content), marks)
    })
  }

  // העתקה בלי ביאורים ובלי עוגנים
  static stripNotes(slice) {
    return PasteFilters.rebuild(slice, (n, walk) => {
      if (n.type.name === 'note') return null
      const marks = n.marks.filter(m => m.type.name !== 'anchor')
      return n.isText ? n.mark(marks) : n.type.create(n.attrs, walk(n.content), marks)
    })
  }

  // הדבקה מבחוץ שמקבלת את סגנון החיבור
  static matchStyle(slice) {
    return PasteFilters.rebuild(slice, (n, walk) => {
      const marks = n.marks.filter(m => KEEP_MARKS.has(m.type.name))
      if (n.isText) return n.mark(marks)
      const attrs = n.isTextblock ? { ...n.attrs, ...STYLE_ATTRS_RESET } : n.attrs
      return n.type.create(attrs, walk(n.content), marks)
    })
  }

  // רושם את המטפלים על app כדי שכל העורכים ישתמשו בהם
  static install(app) {
    app.transformPasted = slice => PasteFilters.regenIds(slice)
    app.transformCopied = slice => app.meta.settings.copyNotes ? slice : PasteFilters.stripNotes(slice)
    app.handlePaste = (view, event, slice) => {
      const html = event.clipboardData && event.clipboardData.getData('text/html')
      const internal = html && html.includes('data-pm-slice')
      if (!internal && html && app.meta.settings.pasteMode === 'match') {
        view.dispatch(view.state.tr.replaceSelection(PasteFilters.matchStyle(slice)).scrollIntoView())
        return true
      }
      return false
    }
    app.triggerInput = (view, text) => {
      if (TextTools.smartInput(view, text)) return true
      if (!app.meta.settings.triggers) return false
      const s = app.meta.systems.find(x => x.open && x.open === text)
      if (!s || view.state.doc.type.name === 'note') return false
      app.lastSys = s.id
      return createNote(view, s.id)
    }
  }
}
