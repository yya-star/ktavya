// @ts-check
// יעדים בתוך החיבור – למה אפשר לקשר ולהפנות: כותרת, סעיף ממוספר, ביאור, סימנייה.
// כל יעד מזוהה במזהה היציב של הבלוק/הביאור (attrs.id), כך שהזזה ועריכה לא שוברות קישור או הפניה.
// משמש את חלונות ההפניות (ui/dialogs/refs.js), עדכון ההפניות (editor/xref.js) והייצוא ל־Word (io/export/docx.js).
import { computeNumbering } from '../editor/plugins.js'

const short = (t, n = 60) => {
  t = (t || '').replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n - 1) + '…' : t
}

// [{ id, kind: 'heading'|'seif'|'note'|'bookmark', num, text, label, level? }]
export function listTargets(doc, meta) {
  const N = computeNumbering(doc, meta),
    out = [],
    seen = new Set()
  doc.descendants(n => {
    const id = n.attrs?.id
    if (n.type.name === 'heading' && id) {
      const num = (N.heads.get(id) || '').trim()
      out.push({
        id,
        kind: 'heading',
        level: n.attrs.level,
        num,
        text: short(n.textContent),
        label: (num ? num + ' ' : '') + short(n.textContent)
      })
      seen.add(id)
      return false
    }
    if (n.type.name === 'paragraph' && id && N.paras.has(id)) {
      const num = N.paras.get(id).trim()
      out.push({ id, kind: 'seif', num, text: short(n.textContent), label: num + ' ' + short(n.textContent, 40) })
      seen.add(id)
    }
    if (n.type.name === 'note' && id) {
      const l = N.labels.get(id),
        sys = meta.systems.find(s => s.id === n.attrs.sys)
      out.push({
        id,
        kind: 'note',
        num: l?.label || '',
        text: short(n.textContent, 40),
        label: (sys?.name || 'ביאור') + ' ' + (l?.label || '') + ' – ' + short(n.textContent, 40)
      })
      seen.add(id)
      return false
    }
    return true
  })
  for (const b of Array.isArray(meta.settings?.bookmarks) ? meta.settings.bookmarks : []) {
    const t = out.find(x => x.id === b.target)
    out.push({
      id: b.target,
      kind: 'bookmark',
      bm: b.id,
      name: b.name,
      num: t?.num || '',
      text: t?.text || '',
      label: '🔖 ' + b.name
    })
  }
  return out
}

// הטקסט שהפניה מציגה: show = text | num | page (עמוד – מתמלא בעימוד; בעורך מוצג המספר האחרון שחושב)
export function targetText(t, show) {
  if (!t) return '⚠ יעד חסר'
  if (show === 'num') return t.num || t.text
  return t.kind === 'bookmark' ? t.text || t.name : t.text
}

// שם סימנייה ב־Word: ליעד פנימי – נסתרת (_Ref…); לסימנייה של המשתמש – השם שלו (אותיות, ספרות, קו תחתון)
export const refBookmark = id =>
  '_Ref' +
  String(id)
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(0, 30)
export const userBookmark = name => {
  let s = String(name || '')
    .trim()
    .replace(/[^\p{L}\p{N}_]+/gu, '_')
    .slice(0, 38)
  if (!/^\p{L}/u.test(s)) s = 'ס' + s
  return s
}
