// הדבקה, העתקה וקיצורי פתיחת ביאור בהקלדה.
// משותף לעורך הראשי, לעורכי הביאורים ולשולחן הביאורים (דרך app.transformPasted / app.handlePaste / app.triggerInput).
import { Fragment, Slice } from 'prosemirror-model'
import { schema } from '../doc/schema.js'
import { newId } from '../util.js'
import { createNote } from './notes.js'
import { TextTools } from '../ui/styles/texttools.js'
import { showPasteOptions } from '../ui/pastemenu.js'
import { cleanXmlText } from '../io/export/xmlesc.js'
import { externalPasteHTML } from './pastehtml.js'
import { adoptTextStyles, textStyleOf, textStyles } from '../doc/textstyles.js'
import { editorHooks } from '../ctx/editor.js'

// סוגי ההערות של החיבור שממנו הועתק לאחרונה – להתאמת ביאורים שמודבקים בחיבור אחר
let copiedSystems = null
// סגנונות הטקסט של החיבור שממנו הועתק, כדי שהמראה יעבור עם הטקסט לחיבור אחר
let copiedTextStyles = null

// סימונים שנשמרים בהדבקה "התאמה לסגנון": רק סימוני תוכן, לא עיצוב חיצוני
const KEEP_MARKS = new Set([
  'bold',
  'italic',
  'underline',
  'sup',
  'sub',
  'anchor',
  'dibur',
  'source',
  'quote',
  'spaced',
  'rashi',
  'inline_note',
  'link'
]) // + קישור (תוכן, לא עיצוב)
const STYLE_ATTRS_RESET = {
  style: null,
  align: null,
  font: null,
  size: null,
  lineHeight: null,
  lineExact: null,
  spaceBefore: null,
  spaceAfter: null,
  indent: null,
  firstIndent: null,
  indentEnd: null,
  border: null,
  borderColor: null,
  shade: null,
  tabs: null
} // + מסגרת הפסקה

export class PasteFilters {
  // בונה מחדש את תוכן החתיכה; mapNode מחזיר צומת חדש, או null כדי להשמיט אותו
  static rebuild(slice, mapNode) {
    const walk = frag => {
      const out = []
      frag.forEach(n => {
        const r = mapNode(n, walk)
        if (r) out.push(r)
      })
      return Fragment.from(out)
    }
    return new Slice(walk(slice.content), slice.openStart, slice.openEnd)
  }

  // מזהים חדשים לכל ביאור ובלוק מודבק, כולל עדכון העוגנים שמצביעים אליהם
  // ביאור שנגזר ומודבק (המזהה שלו כבר לא במסמך) שומר על המזהה – כך נשמרים סימוני "טעון בירור" וקישורים אליו
  // ביאור שהודבק מחיבור אחר: אם אין ביעד סוג הערה עם אותו מזהה – לפי השם, ואחר כך לפי התפקיד (הערות שוליים, כותרות צד וכו').
  // בלי זה הביאור נשאר עם סוג לא מוכר ולא מוצג באף מדור
  static targetSys(sys, systems) {
    if (!systems || systems.some(s => s.id === sys)) return sys
    const src = copiedSystems?.find(s => s.id === sys)
    const hit =
      (src && systems.find(s => s.name === src.name)) ||
      (src?.role && systems.find(s => s.role === src.role)) ||
      systems.find(s => s.role !== 'side' && s.role !== 'review') ||
      systems[0]
    return hit ? hit.id : sys
  }

  // סגנונות הטקסט שבקטע המודבק: מיפוי למזהים שבחיבור היעד. סגנון שאין לו הגדרה כאן – הסימון יורד
  static textStyleMap(slice, meta) {
    const ids = new Set()
    slice.content.descendants(n => {
      const id = n.isText && textStyleOf(n.marks)
      if (id) ids.add(id)
    })
    if (!ids.size) return null
    const have = meta.styles.wchars || {},
      from = copiedTextStyles
    if (!from || from === have) return new Map([...ids].filter(id => have[id]).map(id => [id, id]))
    // במסמך Word אין הוספת סגנונות: הסימון נשאר רק אם יש שם סגנון באותו שם
    if (meta.word) {
      const byName = new Map(textStyles(meta).map(t => [t.name, t.id]))
      return new Map([...ids].filter(id => byName.has(from[id]?.name)).map(id => [id, byName.get(from[id].name)]))
    }
    const before = Object.keys(have).length,
      map = adoptTextStyles(meta, from, ids)
    if (textStyles(meta).length > before) queueMicrotask(() => editorHooks.metaChanged?.())
    return map
  }

  static regenIds(slice, doc = null, systems = null, styleIds = null) {
    const map = {},
      present = new Set(),
      cmts = new Set()
    if (doc)
      doc.descendants(n => {
        if (n.type.name === 'note' && n.attrs.id) present.add(n.attrs.id)
        if (n.isText) for (const m of n.marks) if (m.type.name === 'comment') cmts.add(m.attrs.id)
        return true
      })
    slice.content.descendants(n => {
      if (n.type.name === 'note' && n.attrs.id)
        map[n.attrs.id] = doc && !present.has(n.attrs.id) ? n.attrs.id : newId('n')
      return true
    })
    return PasteFilters.rebuild(slice, (n, walk) => {
      // הערת מגיה שעדיין במסמך (העתקה) לא מוכפלת לטקסט המודבק; בגזירה והדבקה (ההערה כבר לא במסמך) – עוברת עם הטקסט
      const marks = n.marks
        .filter(m => m.type.name !== 'comment' || (doc && !cmts.has(m.attrs.id)))
        .map(m =>
          m.type.name === 'anchor' && map[m.attrs.nid] ? schema.marks.anchor.create({ nid: map[m.attrs.nid] }) : m
        )
        .filter(m => !styleIds || m.type.name !== 'wchar' || styleIds.has(m.attrs.id))
        .map(m =>
          styleIds && m.type.name === 'wchar' ? schema.marks.wchar.create({ id: styleIds.get(m.attrs.id) }) : m
        )
      // תווי בקרה ( מ־PDF וכו') לא נכנסים למסמך – הם שוברים את קובץ ה־Word
      if (n.isText) {
        const t = cleanXmlText(n.text)
        return t ? (t === n.text ? n : schema.text(t)).mark(marks) : null
      }
      let attrs = n.attrs
      if ('id' in attrs)
        attrs = { ...attrs, id: n.type.name === 'note' ? map[attrs.id] || newId('n') : attrs.id ? newId('b') : null }
      if (n.type.name === 'note') attrs = { ...attrs, sys: PasteFilters.targetSys(attrs.sys, systems) }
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

  // טקסט בלבד – כל שורה פסקה (בעורך ביאור, שבו אין פסקאות, השורות מחוברות ברווח)
  static textSlice(text, doc) {
    const lines = String(text || '')
      .replace(/\r/g, '')
      .split('\n')
      .map(cleanXmlText)
    if (doc.type.name === 'note' || lines.length < 2) {
      const t = lines.join(' ')
      return new Slice(t ? Fragment.from(schema.text(t)) : Fragment.empty, 0, 0)
    }
    const paras = lines.map(l => schema.nodes.paragraph.create({ id: newId('b') }, l ? schema.text(l) : null))
    return new Slice(Fragment.from(paras), 1, 1)
  }

  // הגרסאות שאפשר לבחור ביניהן אחרי הדבקה (ui/pastemenu.js)
  static variants(slice, text, internal, doc) {
    const v = []
    if (internal) {
      v.push({ id: 'keep', label: 'כמו שהועתק', slice })
      v.push({ id: 'nonotes', label: 'בלי הביאורים', slice: PasteFilters.stripNotes(slice) })
    } else {
      v.push({ id: 'keep', label: 'שמירת העיצוב המקורי', slice })
      v.push({ id: 'match', label: 'התאמה לעיצוב היעד', slice: PasteFilters.matchStyle(slice) })
    }
    if (text) v.push({ id: 'text', label: 'טקסט בלבד', slice: PasteFilters.textSlice(text, doc) })
    return v
  }

  // רושם את המטפלים על app כדי שכל העורכים ישתמשו בהם
  static install(app) {
    app.transformPastedHTML = externalPasteHTML
    app.transformPasted = slice =>
      PasteFilters.regenIds(
        slice,
        app.view?.state.doc,
        app.meta?.systems,
        app.meta?.styles && PasteFilters.textStyleMap(slice, app.meta)
      )
    app.transformCopied = slice => {
      copiedSystems = app.meta.systems.map(({ id, name, role }) => ({ id, name, role }))
      copiedTextStyles = app.meta.styles.wchars || null
      return app.meta.settings.copyNotes ? slice : PasteFilters.stripNotes(slice)
    }
    app.handlePaste = (view, event, slice) => {
      const html = event.clipboardData && event.clipboardData.getData('text/html')
      const internal = html && html.includes('data-pm-slice')
      if (!html) return false // טקסט פשוט – אין בין מה לבחור
      const text = event.clipboardData.getData('text/plain')
      const variants = PasteFilters.variants(slice, text, internal, view.state.doc)
      const current = internal ? 'keep' : app.meta.settings.pasteMode === 'match' ? 'match' : 'keep'
      const chosen = variants.find(v => v.id === current)
      const from = view.state.selection.from
      const tr = view.state.tr.replaceSelection(chosen.slice).setMeta('paste', true).setMeta('uiEvent', 'paste')
      const start = tr.mapping.map(from, -1)
      view.dispatch(tr.scrollIntoView())
      showPasteOptions({ view, from: start, to: view.state.selection.to, variants, current })
      return true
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
