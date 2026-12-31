// @ts-check
// יעדים בתוך החיבור – למה אפשר לקשר ולהפנות: כותרת, סעיף ממוספר, איור, טבלה, פריט ברשימה, ביאור, סימנייה.
// כל יעד מזוהה במזהה היציב של הבלוק/הביאור (attrs.id), כך שהזזה ועריכה לא שוברות קישור או הפניה.
// משמש את חלונות ההפניות (ui/dialogs/refs.js), עדכון ההפניות (editor/xref.js) והייצוא ל־Word (io/export/docx.js).
import { computeNumbering } from '../editor/plugins.js'
import { listCaptions } from './captions.js'
import { tocLevel } from './outlinelevel.js'
import { resolveLists } from './listlabels.js'
import { plainText } from './plaintext.js'
import { docFieldText } from './docfields.js'
import { isDocField } from './fieldids.js'

const short = (t, n = 60) => {
  t = (t || '').replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n - 1) + '…' : t
}

/** @typedef {{ id: string, kind: string, num: string, text: string, label: string, pos: number, level?: number, body?: string, bm?: string, name?: string }} Target
 * kind: heading | seif | caption | list | note | bookmark; body – הכיתוב בלי התווית והמספר */
/** @param {import('prosemirror-model').Node} doc @param {any} meta @returns {Target[]} */
export function listTargets(doc, meta) {
  const N = computeNumbering(doc, meta),
    /** @type {Target[]} */
    out = []
  doc.descendants((n, pos) => {
    const id = n.attrs?.id
    if (id && tocLevel(n)) {
      const num = (N.heads.get(id) || N.paras.get(id) || '').trim()
      out.push({
        id,
        pos,
        kind: 'heading',
        level: tocLevel(n),
        num,
        text: short(plainText(n)),
        label: (num ? num + ' ' : '') + short(plainText(n))
      })
    } else if (n.type.name === 'paragraph' && id && N.paras.has(id)) {
      const num = N.paras.get(id).trim()
      out.push({ id, pos, kind: 'seif', num, text: short(plainText(n)), label: num + ' ' + short(plainText(n), 40) })
    }
    if (n.type.name === 'note' && id) {
      const l = N.labels.get(id),
        sys = meta.systems.find(s => s.id === n.attrs.sys)
      out.push({
        id,
        pos,
        kind: 'note',
        num: l?.label || '',
        text: short(plainText(n), 40),
        label: (sys?.name || 'ביאור') + ' ' + (l?.label || '') + ' – ' + short(plainText(n), 40)
      })
    }
    return true
  })
  for (const c of listCaptions(doc, meta))
    if (c.id) out.push({ ...c, kind: 'caption', text: short(c.text, 120), label: short(c.text) })
  for (const { pos, label, list } of resolveLists(doc).items) {
    const p = doc.nodeAt(pos)?.firstChild
    if (!p?.attrs.id || list.spec.fmt === 'bullet') continue
    // כמו ב־Word: המספר בלי הנקודה או הסוגר שאחריו
    const num = label.replace(/^[([]|[.)\]\s]+$/g, '')
    out.push({
      id: p.attrs.id,
      pos: pos + 1,
      kind: 'list',
      num,
      text: short(plainText(p)),
      label: label + ' ' + short(plainText(p), 40)
    })
  }
  for (const b of Array.isArray(meta.settings?.bookmarks) ? meta.settings.bookmarks : []) {
    const t = out.find(x => x.id === b.target)
    out.push({
      id: b.target,
      pos: t?.pos ?? posOf(doc, b.target),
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

function posOf(doc, id) {
  let at = -1
  doc.descendants((n, pos) => {
    if (at < 0 && n.attrs.id === id) at = pos
    return at < 0
  })
  return at
}

/** הטקסט שהפניה מציגה: show = text | num | body (הכיתוב בלי המספר) | page (המספר מתמלא בעימוד) | dir (לעיל או להלן)
 * @param {Target | undefined} t @param {string} show */
export function targetText(t, show) {
  if (!t) return '⚠ יעד חסר'
  if (show === 'num') return t.num || t.text
  if (show === 'body') return t.body || t.text
  return t.kind === 'bookmark' ? t.text || t.name || '' : t.text
}
/** מה שנשמר ב־cache של ההפניה; rel – תוספת "לעיל" או "להלן" לפי המקום. בהפניה לעמוד – רק התוספת
 * @param {any} attrs @param {Target | undefined} t @param {number} pos המקום של ההפניה */
function xrefText({ show, rel }, t, pos) {
  if (!t) return show === 'page' ? '' : targetText(t, show)
  const where = t.pos < pos ? 'לעיל' : 'להלן'
  if (show === 'dir') return where
  return [show === 'page' ? '' : targetText(t, show), rel ? where : ''].filter(Boolean).join(' ')
}

/** ההפניות שהטקסט שלהן השתנה @param {import('prosemirror-model').Node} doc @param {any} meta
 * @returns {{ pos: number, attrs: Record<string, any> }[]} */
export function xrefUpdates(doc, meta) {
  /** @type {{ n: any, pos: number }[]} */
  const refs = []
  doc.descendants((n, pos) => {
    if (n.type.name === 'xref') refs.push({ n, pos })
    return true
  })
  if (!refs.length) return []
  /** @type {Map<string, Target>} */
  const byId = new Map()
  if (refs.some(({ n }) => !isDocField(n.attrs.to)))
    for (const t of listTargets(doc, meta)) if (!byId.has(t.id) || t.kind !== 'bookmark') byId.set(t.id, t)
  return refs
    .filter(({ n }) => n.attrs.show !== 'page' || n.attrs.rel || n.attrs.cache)
    .map(({ n: { attrs }, pos }) => ({
      pos,
      old: attrs.cache,
      attrs: {
        cache: isDocField(attrs.to) ? docFieldText(attrs.to, meta) : xrefText(attrs, byId.get(attrs.to), pos)
      }
    }))
    .filter(u => u.old !== u.attrs.cache)
    .map(({ pos, attrs }) => ({ pos, attrs }))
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
