// @ts-check
// כל סוגי העיצוב בחיפוש ובהחלפה: גופן, גודל, צבע, סימון, קווים, ומאפייני הפסקה. סגנון, מודגש ונטוי – ב־findformat.js.
// גופן, גודל וצבע נבדקים כמו שהם נראים: עיצוב ישיר, ואם אין – סגנון הטקסט, הפסקה והסגנון שלה.
import { schema } from '../../doc/schema.js'
import { UNDERLINES } from '../../doc/underline.js'
import { BORDERS, STYLE_LANGS } from '../../doc/paraframe.js'
import { ALIGN_OPTS } from '../styles/styleparts.js'
import { textStyleOf, lookOf } from '../../doc/textstyles.js'
import { inlineChange } from '../../editor/track/marks.js'
import { fmtActive, matchesFormat, formatRuns, applyFormat } from './findformat.js'

const YES_NO = [
  ['yes', 'כן'],
  ['no', 'לא']
]
const KINDS = UNDERLINES.map(([k, v]) => [k || 'single', v])

/** kind: list | font | number | color. side: 'find' – רק לחיפוש. any/none – גם "כלשהו" ו"בלי" */
export const TEXT_LOOKS = [
  { key: 'font', label: 'גופן', kind: 'font' },
  { key: 'size', label: 'גודל', kind: 'number' },
  { key: 'color', label: 'צבע', kind: 'color' },
  { key: 'highlight', label: 'סימון במרקר', kind: 'color' },
  { key: 'underline', label: 'קו תחתון', kind: 'list', any: true, none: true, opts: KINDS },
  {
    key: 'strike',
    label: 'קו חוצה',
    kind: 'list',
    any: true,
    none: true,
    opts: [
      ['single', 'יחיד'],
      ['double', 'כפול']
    ]
  },
  {
    key: 'script',
    label: 'כתב עילי / תחתי',
    kind: 'list',
    none: true,
    opts: [
      ['sup', 'עילי'],
      ['sub', 'תחתי']
    ]
  },
  { key: 'hidden', label: 'טקסט מוסתר', kind: 'list', opts: YES_NO },
  {
    key: 'caps',
    label: 'אותיות לועזיות',
    kind: 'list',
    none: true,
    opts: [
      ['small', 'גדולות מוקטנות'],
      ['all', 'הכול גדולות']
    ]
  },
  { key: 'letterspace', label: 'ריווח אותיות (נק׳)', kind: 'number', min: -10 },
  { key: 'raise', label: 'הגבהה (נק׳)', kind: 'number', min: -50 }
]
export const PARA_LOOKS = [
  { key: 'align', label: 'יישור', kind: 'list', opts: ALIGN_OPTS },
  {
    key: 'dir',
    label: 'כיוון',
    kind: 'list',
    opts: [
      ['rtl', 'מימין לשמאל'],
      ['ltr', 'משמאל לימין']
    ]
  },
  { key: 'indent', label: 'הזחה מההתחלה', kind: 'number', min: -20 },
  { key: 'indentEnd', label: 'הזחה מהסוף', kind: 'number', min: -20 },
  { key: 'firstIndent', label: 'הזחת שורה ראשונה', kind: 'number', min: -20 },
  { key: 'spaceBefore', label: 'רווח לפני (נק׳)', kind: 'number' },
  { key: 'spaceAfter', label: 'רווח אחרי (נק׳)', kind: 'number' },
  { key: 'lineHeight', label: 'ריווח שורות', kind: 'number' },
  { key: 'keepNext', label: 'שמירה עם הבאה', kind: 'list', opts: YES_NO },
  { key: 'keepTogether', label: 'בלי פיצול בין עמודים', kind: 'list', opts: YES_NO },
  { key: 'breakBefore', label: 'מתחילה בעמוד חדש', kind: 'list', opts: YES_NO },
  { key: 'border', label: 'מסגרת', kind: 'list', none: true, opts: BORDERS.filter(([k]) => k) },
  { key: 'shade', label: 'רקע הפסקה', kind: 'color' },
  { key: 'tabs', label: 'תחנות טאב', kind: 'list', side: 'find', opts: YES_NO },
  { key: 'lang', label: 'שפה (לפי הסגנון)', kind: 'list', side: 'find', opts: STYLE_LANGS.filter(([k]) => k) }
]
const PARA_KEYS = new Set(PARA_LOOKS.map(x => x.key))
const LOOKS = [...TEXT_LOOKS, ...PARA_LOOKS]

const BASIC = ['para', 'char', 'bold', 'italic']
const basicOf = f => Object.fromEntries(BASIC.map(k => [k, f[k] || '']))
const extra = f => LOOKS.filter(x => f[x.key] != null && f[x.key] !== '')

/** @returns {{ find: Record<string, string>, repl: Record<string, string> }} */
export const emptyLook = () => {
  const one = () => Object.fromEntries([...BASIC, ...LOOKS.map(x => x.key)].map(k => [k, '']))
  return { find: one(), repl: one() }
}

const styleFor = (node, meta) =>
  node.type.name === 'heading'
    ? meta?.styles.heading?.[node.attrs.level]
    : node.type.name === 'paragraph'
      ? meta?.styles.para?.[node.attrs.style || meta.settings?.defaultStyle || 'body'] || meta?.styles.para?.body
      : null
const mark = (node, name) => node.marks.find(m => m.type.name === name)
const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase()
const near = (a, b) => Math.abs((+a || 0) - +b) < 0.005

function textValue(node, block, key, meta) {
  const own = mark(node, key === 'script' ? 'sup' : key)
  const named = lookOf(meta?.styles?.wchars?.[textStyleOf(node.marks) || ''])
  const base = block && styleFor(block, meta)
  switch (key) {
    case 'font':
      return own?.attrs.family || named.font || block?.attrs.font || base?.font || ''
    case 'size':
      return own?.attrs.pt || named.size || block?.attrs.size || base?.size || ''
    case 'color':
      return own?.attrs.color || named.color || base?.color || ''
    case 'highlight':
      return own?.attrs.color || ''
    case 'underline':
      return own ? own.attrs.kind || 'single' : named.underline ? 'single' : ''
    case 'strike':
      return own ? (own.attrs.double ? 'double' : 'single') : ''
    case 'script':
      return own ? 'sup' : mark(node, 'sub') ? 'sub' : ''
    case 'hidden':
      return own ? 'yes' : 'no'
    case 'caps':
      return own?.attrs.kind || ''
    default:
      return own?.attrs.pt || 0
  }
}
const STYLE_KEY = { lineHeight: 'lh' }
function paraValue(block, key, meta) {
  const base = styleFor(block, meta) || {}
  if (key === 'lang') return base.lang || ''
  const v = block.attrs[key] ?? base[STYLE_KEY[key] || key]
  if (['keepNext', 'keepTogether', 'breakBefore', 'tabs'].includes(key)) return v ? 'yes' : 'no'
  if (key === 'dir') return v === 'ltr' ? 'ltr' : 'rtl'
  return v ?? ''
}
function fits(look, want, got) {
  if (want === '*') return !!got
  if (want === 'none') return !got
  return look.kind === 'number' ? near(got, want) : same(got, want)
}

// הפסקה של הטקסט, או null בתוך ביאור (לביאור אין מאפייני פסקה משלו)
const blockOf = parent => (parent.type.name === 'note' ? null : parent)

/** @param {any} f העיצוב לחיפוש */
function looksOk(node, parent, f, meta) {
  const block = blockOf(parent)
  return extra(f).every(look => {
    if (!PARA_KEYS.has(look.key)) return fits(look, f[look.key], textValue(node, block, look.key, meta))
    return !!block && fits(look, f[look.key], paraValue(block, look.key, meta))
  })
}

export function matchesLook(doc, h, f, meta) {
  let ok = true,
    any = false
  doc.nodesBetween(h.from, h.to, (node, pos, parent) => {
    if (!ok) return false
    // תוצאה בגוף: הביאורים שבתוכה לא נבדקים. תוצאה בביאור: רק הטקסט שלו
    if (node.type.name === 'note' && pos >= h.from) return false
    if (!node.isText) return true
    any = true
    ok = looksOk(node, parent, f, meta)
    return ok
  })
  if (!ok) return false
  const basic = basicOf(f)
  if (h.nid) {
    if (basic.para) return false
    return !fmtActive(basic) || matchesFormat(doc, h.from, h.to, basic, meta)
  }
  if (!any && extra(f).some(x => !PARA_KEYS.has(x.key))) return false
  return !fmtActive(basic) || matchesFormat(doc, h.from, h.to, basic, meta)
}

/** בלי טקסט לחיפוש: רצפים מרביים של טקסט בעיצוב, בכל פסקה ובכל ביאור */
export function lookRuns(doc, f, meta, withNotes) {
  if (!extra(f).length && !withNotes) return formatRuns(doc, basicOf(f), meta, false)
  const hits = []
  const walk = (block, pos, nid) => {
    let run = null
    const flush = () => {
      if (run) hits.push(run)
      run = null
    }
    block.forEach((c, off) => {
      const p = pos + 1 + off
      const h = { from: p, to: p + c.nodeSize, nid, pre: '', match: c.text || '', post: '' }
      if (c.isText && !inlineChange(c, 'del') && matchesLook(doc, h, f, meta)) {
        if (run) {
          run.to = h.to
          run.match += c.text
        } else run = h
        return
      }
      flush()
      if (withNotes && c.type.name === 'note') walk(c, p, c.attrs.id)
    })
    flush()
  }
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    walk(node, pos, null)
    return false
  })
  for (const h of hits) if (h.match.length > 60) h.match = h.match.slice(0, 57) + '…'
  return hits
}

function textMark(key, v) {
  const M = schema.marks
  switch (key) {
    case 'font':
      return M.font.create({ family: v })
    case 'size':
      return M.size.create({ pt: +v })
    case 'color':
      return M.color.create({ color: v })
    case 'highlight':
      return M.highlight.create({ color: v })
    case 'underline':
      return M.underline.create({ kind: v === 'single' ? null : v })
    case 'strike':
      return M.strike.create({ double: v === 'double' || null })
    case 'script':
      return M[v].create()
    case 'hidden':
      return M.hidden.create()
    case 'caps':
      return M.caps.create({ kind: v })
    default:
      return M[key].create({ pt: +v })
  }
}
function paraAttr(look, v) {
  if (v === 'none') return null
  if (look.key === 'breakBefore') return v === 'yes' ? 'page' : null
  if (look.kind === 'number') return +v
  if (look.opts === YES_NO) return v === 'yes'
  return v
}

/** העיצוב החדש על הטווח. בביאור – רק עיצוב הטקסט, כדי שהפסקה שסביבו לא תשתנה
 * @param {any} tr @param {number} from @param {number} to @param {any} f @param {string | null} nid */
export function applyLook(tr, from, to, f, nid) {
  const basic = basicOf(f)
  const heading = /^h[1-4]$/.test(basic.para) ? +basic.para[1] : 0
  if (nid || heading) basic.para = ''
  if (fmtActive(basic)) applyFormat(tr, from, to, basic)
  const M = schema.marks
  const looks = extra(f)
  for (const look of looks) {
    if (PARA_KEYS.has(look.key)) continue
    const v = f[look.key]
    if (look.key === 'script') {
      tr.removeMark(from, to, M.sup)
      tr.removeMark(from, to, M.sub)
    } else tr.removeMark(from, to, M[look.key])
    const off = v === 'none' || v === 'no' || (['letterspace', 'raise'].includes(look.key) && !+v)
    if (!off) tr.addMark(from, to, textMark(look.key, v))
  }
  const paras = looks.filter(x => PARA_KEYS.has(x.key) && x.side !== 'find')
  const toPara = !!basic.para
  if (nid || (!paras.length && !heading && !toPara)) return tr
  const own = Object.fromEntries(paras.map(x => [x.key, paraAttr(x, f[x.key])]))
  tr.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isTextblock) return node.type.name !== 'note'
    const attrs = { ...node.attrs, ...own }
    if (toPara && node.type === schema.nodes.heading)
      tr.setNodeMarkup(pos, schema.nodes.paragraph, { ...attrs, style: basic.para, numbered: null })
    else if (!heading) tr.setNodeMarkup(pos, null, attrs)
    else if (tr.doc.resolve(pos).parent.type.name === 'doc')
      tr.setNodeMarkup(pos, schema.nodes.heading, {
        ...attrs,
        level: heading,
        style: null,
        deco: null,
        numbered: attrs.numbered ?? true
      })
    return false
  })
  return tr
}

/** הצבעים שיש בחיבור, כדי שאפשר יהיה לבחור לחיפוש מה שקיים @returns {Record<string, string[]>} */
export function usedColors(doc) {
  const sets = { color: new Set(), highlight: new Set(), shade: new Set() }
  doc.descendants(node => {
    if (node.isText)
      for (const m of node.marks) if (m.attrs.color && sets[m.type.name]) sets[m.type.name].add(m.attrs.color)
    if (node.attrs.shade) sets.shade.add(node.attrs.shade)
    return true
  })
  return Object.fromEntries(Object.entries(sets).map(([k, s]) => [k, [...s]]))
}

export function describeLook(f) {
  const n = extra(f).length
  return n ? ` (${n})` : ''
}
