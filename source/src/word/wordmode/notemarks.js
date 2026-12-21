// @ts-check
// מצב Word מלא (prefs.wordFull): הערות בקובץ של רושם עם כמה סדרות באותו מקום. הערה חדשה נכתבת כמו בייצוא
// (io/export/docxmarks.js) – עם הסימן של רושם וסגנון הסדרה שלה; בהערה שלא נערכה מתעדכן הסימן אם המספור זז.
// רק בקובץ שיש בו כבר הסגנונות של הסדרות (KtavyaRef_*), כלומר קובץ ששמר רושם.
import { computeNumbering } from '../../editor/plugins.js'
import { X } from '../../io/export/xmlesc.js'

const sysKey = sid => String(sid).replace(/[^A-Za-z0-9]/g, '') || 'x'

/**
 * @param {import('prosemirror-model').Node} doc @param {any} meta @param {string | null} stylesXml
 * @param {(sid: string) => string} sysKind 'footnote' | 'endnote'
 */
export function wordNoteMarks(doc, meta, stylesXml, sysKind) {
  if (!stylesXml || !stylesXml.includes('w:styleId="KtavyaRef_')) return null
  const has = id => stylesXml.includes(`w:styleId="${id}"`)
  const num = computeNumbering(doc, meta)
  // כמה סדרות עם הערות באותו מקום – רק אז סימן מותאם
  /** @type {Record<string, Set<string>>} */
  const used = { footnote: new Set(), endnote: new Set() }
  for (const l of num.labels.values()) used[sysKind(l.sys)]?.add(l.sys)
  const marked = sid => (used[sysKind(sid)]?.size || 0) > 1
  /** @type {[string, string, string][]} סוג, מזהה ההערה בקובץ, הסימן בתוך ההערה */
  const pending = []
  const remember = (refXml, m) => {
    const kind = /<w:endnoteReference/.test(refXml) ? 'endnote' : 'footnote',
      id = /w:id="(-?\d+)"/.exec(refXml)?.[1]
    if (id != null) pending.push([kind, id, m.note])
  }
  return {
    /** סגנונות הסדרה, אם הם בקובץ @param {string} sid */
    style(sid) {
      const ref = 'KtavyaRef_' + sysKey(sid),
        text = 'KtavyaNote_' + sysKey(sid)
      return has(ref) && has(text) ? { ref, text } : null
    },
    /** הסימן של ההערה – בטקסט ובתחילת ההערה – או null למספור של Word @param {any} n */
    mark(n) {
      const l = num.labels.get(n.attrs.id)
      return l && marked(n.attrs.sys) ? { ref: l.mark || '*', note: l.label || l.mark || '*' } : null
    },
    /** פסקה שלא נערכה: הסימנים המותאמים של ההערות שבה, לפי הסדר @param {string} xml @param {any} para */
    refreshPara(xml, para) {
      if (!xml.includes('w:customMarkFollows')) return xml
      const notes = []
      para.descendants(c => {
        if (c.type.name === 'note') notes.push(c)
        return c.type.name !== 'note'
      })
      let i = 0
      return xml.replace(REF, (all, a, b) => {
        const m = notes[i] && this.mark(notes[i])
        i++
        if (!m) return all
        remember(a, m)
        return a + X(m.ref) + b
      })
    },
    /** ציון שלא נערך: הסימן המותאם שלו לפי המספור הנוכחי @param {string} xml @param {any} n */
    refresh(xml, n) {
      const m = this.mark(n)
      if (!m || !xml.includes('w:customMarkFollows')) return xml
      return xml.replace(new RegExp(REF.source), (all, a, b) => {
        remember(a, m)
        return a + X(m.ref) + b
      })
    },
    /** הסימן בתחילת ההערה עצמה (בתחתית העמוד), בהערות שלא נערכו – לפני שמספרים מחדש את ההערות
     * @param {Record<string, { items: Map<string, string> }>} noteParts */
    patchNotes(noteParts) {
      for (const [kind, id, mark] of pending) {
        const items = noteParts[kind]?.items,
          x = items?.get(id)
        if (x)
          items.set(
            id,
            x.replace(NOTE_MARK, (all, a, b) => a + X(mark) + b)
          )
      }
    }
  }
}

// ציון עם סימן מותאם: הסימן הוא ה־w:t שאחרי הציון באותה ריצה
const REF = /(<w:(?:foot|end)noteReference\b[^>]*w:customMarkFollows[^>]*\/>\s*<w:t[^>]*>)[^<]*(<\/w:t>)/g
// הסימן בתחילת ההערה: הריצה הראשונה בסגנון הציון של סדרה, שיש בה טקסט
const NOTE_MARK =
  /(<w:r>(?:(?!<\/w:r>)[\s\S])*?<w:rStyle w:val="KtavyaRef_[^"]*"\/>(?:(?!<\/w:r>)[\s\S])*?<w:t[^>]*>)[^<]*(<\/w:t>)/
