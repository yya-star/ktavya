// הדבקה, העתקה וקיצורי פתיחת ביאור בהקלדה.
// משותף לעורך הראשי, לעורכי הביאורים ולשולחן הביאורים (דרך app.transformPasted / app.handlePaste / app.triggerInput).
import { Fragment, Slice } from 'prosemirror-model'
import { isPicture } from '../doc/inlinepicture.js'
import { BLOCK_ATTR_KEYS, schema } from '../doc/schema.js'
import { newId } from '../util.js'
import { createNote } from './notes.js'
import { TextTools } from '../ui/styles/texttools.js'
import { showPasteOptions } from '../ui/pastemenu.js'
import { cleanXmlText } from '../io/export/xmlesc.js'
import { externalPasteHTML } from './pastehtml.js'
import { adoptTextStyles, textStyleOf, textStyles } from '../doc/textstyles.js'
import { commentsOf } from '../doc/comments.js'
import { editorHooks } from '../ctx/editor.js'
import { carried, carryOver, carryStyles } from './pastecarry.js'
import { fitted, forNote, insertSlice, pasteCells } from './pastecells.js'
import { installClipHistory, lastClip } from './cliphistory.js'
import { dispatchPaste } from './clipread.js'
import { dropStyleSelection } from './styleselect.js'
import { typedInput } from './typing/input.js'
import { finalSlice } from './track/resolve.js'
import { overtypeInput, overtypeNext } from './typing/overtype.js'
import { packObjects, pasteObjects } from '../word/objectpaste.js'

// החיבור שממנו הועתק לאחרונה: סוגי ההערות (להתאמת ביאורים שמודבקים בחיבור אחר)
// סגנונות הטקסט (כדי שהמראה יעבור עם הטקסט לחיבור אחר), והמקורות והערות המגיה שהוא מצביע עליהם
// objects – המקור של אובייקטים שהועתקו ממסמך Word
let copied = { systems: null, textStyles: null, refs: null, objects: null }
// הדבקה מפקודה (ולא מהמקלדת): הצורה שנבחרה בתפריט, והקטע שנבחר בהיסטוריית ההעתקות
/** @type {{ mode?: string | null, clip?: import('./cliphistory.js').Clip | null }} */
let request = {}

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
// מיזוג עיצוב: הפסקה מקבלת את מראה היעד. נשארים הזהות, הכיוון והמספור
const KEEP_ATTRS = new Set(['id', 'dir', 'numbered', 'wnum', 'wl'])
const STYLE_ATTRS_RESET = Object.fromEntries(BLOCK_ATTR_KEYS.filter(k => !KEEP_ATTRS.has(k)).map(k => [k, null]))

/** צורות ההדבקה, באותם שמות בסרגל, בתפריט הלחיצה הימנית, בהגדרות ובכפתור שאחרי ההדבקה */
export const PASTE_MODES = [
  ['keep', 'שמירת עיצוב המקור'],
  ['match', 'מיזוג עיצוב'],
  ['text', 'טקסט בלבד']
]
const [KEEP, MATCH, TEXT] = PASTE_MODES.map(([id, label]) => ({ id, label }))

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

  // מזהים חדשים לכל ביאור ובלוק מודבק, כולל עדכון העוגנים, ההפניות והקישורים שהודבקו איתו ומצביעים אליו
  // מה שנגזר ומודבק (המזהה שלו כבר לא במסמך) שומר על המזהה – כך נשמרים סימוני "טעון בירור", סימניות, הפניות וקישורים אליו
  // ביאור שהודבק מחיבור אחר: אם אין ביעד סוג הערה עם אותו מזהה – לפי השם, ואחר כך לפי התפקיד (הערות שוליים, כותרות צד וכו').
  // בלי זה הביאור נשאר עם סוג לא מוכר ולא מוצג באף מדור
  static targetSys(sys, systems, from = copied.systems) {
    if (!systems || systems.some(s => s.id === sys)) return sys
    const src = from?.find(s => s.id === sys)
    const hit =
      (src && systems.find(s => s.name === src.name)) ||
      (src?.role && systems.find(s => s.role === src.role)) ||
      systems.find(s => s.role !== 'side' && s.role !== 'review') ||
      systems[0]
    return hit ? hit.id : sys
  }

  // סגנונות הטקסט שבקטע המודבק: מיפוי למזהים שבחיבור היעד. סגנון שאין לו הגדרה כאן – הסימון יורד
  static textStyleMap(slice, meta, from = copied.textStyles) {
    const ids = new Set()
    slice.content.descendants(n => {
      const id = n.isText && textStyleOf(n.marks)
      if (id) ids.add(id)
    })
    if (!ids.size) return null
    const have = meta.styles.wchars || {}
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

  static regenIds(
    slice,
    doc = null,
    systems = null,
    styleIds = null,
    from = copied.systems,
    comments = null,
    paras = null
  ) {
    const map = {},
      present = new Set(),
      cmts = new Set()
    if (doc)
      doc.descendants(n => {
        if (n.attrs.id) present.add(n.attrs.id)
        if (n.isText) for (const m of n.marks) if (m.type.name === 'comment') cmts.add(m.attrs.id)
        return true
      })
    slice.content.descendants(n => {
      const { id } = n.attrs
      if (id) map[id] = doc && !present.has(id) ? id : newId(n.type.name === 'note' ? 'n' : 'b')
      return true
    })
    const marked = m => {
      const { nid, to } = m.attrs
      if (m.type.name === 'anchor' && map[nid]) return m.type.create({ nid: map[nid] })
      return m.type.name === 'link' && map[to] ? m.type.create({ ...m.attrs, to: map[to] }) : m
    }
    return PasteFilters.rebuild(slice, (n, walk) => {
      // הערת מגיה שעדיין במסמך (העתקה) לא מוכפלת לטקסט המודבק; בגזירה והדבקה (ההערה כבר לא במסמך) – עוברת עם הטקסט
      const marks = n.marks
        .filter(
          m =>
            m.type.name !== 'comment' ||
            (doc && !cmts.has(m.attrs.id) && (!comments || comments.some(c => c.id === m.attrs.id)))
        )
        .map(marked)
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
      if ('id' in attrs) attrs = { ...attrs, id: map[attrs.id] || (n.type.name === 'note' ? newId('n') : null) }
      if (n.type.name === 'xref' && map[attrs.to]) attrs = { ...attrs, to: map[attrs.to] }
      if (paras?.has(attrs.style)) attrs = { ...attrs, style: paras.get(attrs.style) }
      if (n.type.name === 'note') attrs = { ...attrs, sys: PasteFilters.targetSys(attrs.sys, systems, from) }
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

  // טקסט בלבד – כל שורה פסקה, בעיצוב של מקום ההדבקה (בעורך ביאור, שבו אין פסקאות, השורות מחוברות ברווח)
  static textSlice(text, state) {
    const lines = String(text || '')
      .replace(/\r/g, '')
      .split('\n')
      .map(cleanXmlText)
    const marks = state.storedMarks || state.selection.$from.marks()
    if (state.doc.type.name === 'note' || lines.length < 2) {
      const t = lines.join(' ')
      return new Slice(t ? Fragment.from(schema.text(t, marks)) : Fragment.empty, 0, 0)
    }
    const paras = lines.map(l => schema.nodes.paragraph.create({ id: newId('b') }, l ? schema.text(l, marks) : null))
    return new Slice(Fragment.from(paras), 1, 1)
  }

  // הדבקה בפסקה ריקה: גם הפסקה הראשונה שומרת על העיצוב שלה, ולא מקבלת את של הפסקה הריקה. בהעתקה של חלק מפסקה – לא
  static fitEmpty(slice, { selection }, whole) {
    const { $from, empty } = selection
    const { content, openStart } = slice
    if (!empty || $from.parent.content.size || !$from.depth || !openStart || !content.firstChild?.isTextblock)
      return slice
    if (content.childCount < 2 && !whole) return slice
    const at = $from.index(-1)
    return $from.node(-1).canReplace(at, at + 1, content) ? new Slice(content, 0, 0) : slice
  }

  // הגרסאות שאפשר לבחור ביניהן אחרי הדבקה (ui/pastemenu.js)
  static variants(slice, text, internal, state) {
    const v = [
      { ...KEEP, slice: PasteFilters.fitEmpty(slice, state, internal && (request.clip || lastClip(text))?.whole) },
      { ...MATCH, slice: PasteFilters.matchStyle(slice) }
    ]
    if (internal) v.push({ id: 'nonotes', label: 'בלי הביאורים', slice: PasteFilters.stripNotes(slice) })
    if (text) v.push({ ...TEXT, slice: PasteFilters.textSlice(text, state) })
    return v
  }

  /** מריץ הדבקה בצורה שנבחרה, ולא לפי ברירת המחדל @param {typeof request} wanted @param {() => any} paste */
  static withRequest(wanted, paste) {
    request = wanted
    try {
      return paste()
    } finally {
      request = {}
    }
  }

  /** קטע מהיסטוריית ההעתקות נכנס במקום הסמן, עם העיצוב שלו
   * @param {any} view @param {import('./cliphistory.js').Clip} clip */
  static insertClip(view, clip) {
    const last = copied
    const { dom, text } = view.serializeForClipboard(clip.slice)
    copied = clip.source
    PasteFilters.withRequest({ mode: 'keep', clip }, () => dispatchPaste(view, { html: dom.innerHTML, text }))
    copied = last
  }

  // בביאור אין תמונות: ב־Word קובצי ההערות נפרדים מהקבצים של הגוף
  static withoutPictures(slice) {
    return PasteFilters.rebuild(slice, (n, walk) => (isPicture(n) ? null : n.isLeaf ? n : n.copy(walk(n.content))))
  }

  // רושם את המטפלים על app כדי שכל העורכים ישתמשו בהם
  static install(app) {
    installClipHistory(() => copied)
    app.transformPastedHTML = (html, view) => pasteObjects(externalPasteHTML(html), view, copied.objects)
    app.transformPasted = (slice, view) => {
      const { meta } = app
      let styles = null
      if (meta?.settings) {
        styles = !request.mode || request.mode === 'keep' ? carryStyles(slice.content, meta, copied.refs?.book) : null
        if (carryOver(slice.content, meta, copied.refs) || styles?.size)
          queueMicrotask(() => editorHooks.metaChanged?.())
      }
      return PasteFilters.regenIds(
        forNote(finalSlice(slice), view),
        app.view?.state.doc,
        meta?.systems,
        meta?.styles && PasteFilters.textStyleMap(slice, meta),
        copied.systems,
        commentsOf(meta),
        styles
      )
    }
    app.transformCopied = slice => {
      copied = {
        systems: app.meta.systems.map(({ id, name, role }) => ({ id, name, role })),
        textStyles: app.meta.styles.wchars || null,
        refs: carried(app.meta),
        objects: null
      }
      slice = finalSlice(slice) // בלי מה שנמחק במעקב ובלי סימוני השינוי
      copied.objects = packObjects(slice, app.tab?.wordPkg)
      return app.meta.settings.copyNotes ? slice : PasteFilters.stripNotes(slice)
    }
    app.handlePaste = (view, event, slice) => {
      const html = event.clipboardData && event.clipboardData.getData('text/html')
      const internal = html && html.includes('data-pm-slice')
      if (!html) return false // טקסט פשוט – אין בין מה לבחור
      const text = event.clipboardData.getData('text/plain')
      dropStyleSelection(view)
      const variants = PasteFilters.variants(slice, text, internal, view.state)
      const wanted = request.mode || (internal ? 'keep' : app.meta.settings.pasteMode)
      const chosen = variants.find(v => v.id === wanted) || variants[0]
      const current = chosen.id
      if (pasteCells(view, event, chosen.slice)) return true
      const from = view.state.selection.from
      const tr = insertSlice(view.state.tr, chosen.slice).setMeta('paste', true).setMeta('uiEvent', 'paste')
      for (const v of variants) v.slice = fitted(view.state, v.slice)
      const start = tr.mapping.map(from, -1)
      view.dispatch(tr.scrollIntoView())
      showPasteOptions({ view, from: start, to: view.state.selection.to, variants, current })
      return true
    }
    app.triggerInput = (view, text) => {
      if (typedInput(view, text)) return true // תיקון ועיצוב אוטומטי (editor/typing)
      if (TextTools.smartInput(view, text)) {
        overtypeNext(view)
        return true
      }
      const s = app.meta.settings.triggers && app.meta.systems.find(x => x.open && x.open === text)
      if (!s || view.state.doc.type.name === 'note') return overtypeInput(view, text)
      app.lastSys = s.id
      return createNote(view, s.id)
    }
  }
}
