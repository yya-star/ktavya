// @ts-check
import { hashString } from '../util.js'
import { OPEN_GAPS } from '../doc/spacing.js'
import { byRef, slimAttrs, slimJSON } from '../doc/lateattrs.js'
import { bulletChar } from './bulletchars.js'
export { bulletChar }
// מצב תאימות Word – פענוח הסגנונות, גופני ערכת הנושא והמספור של מסמך Word, כדי שהמסמך ייפתח במראה שלו.
// כל הערכים מחושבים לכתב "מורכב" (עברית): w:cs, w:szCs, w:bCs, w:iCs – כמו ש־Word מציג טקסט עברי.
const W_NS = [
  'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  'http://purl.oclc.org/ooxml/wordprocessingml/main'
]
const isW = (n, name) => n?.localName === name && W_NS.includes(n.namespaceURI)
/** @param {any} n @param {string} name */
function kid(n, name) {
  for (let c = n?.firstElementChild; c; c = c.nextElementSibling) if (isW(c, name)) return c
  return undefined
}
const at = (n, name) => n?.getAttributeNS(n.namespaceURI, name) ?? null
const on = n => !!n && !['0', 'false', 'off', 'none'].includes(at(n, 'val'))

// מפתח סגנון ברושם (ואותיות בטוחות ל־CSS)
export const styleKey = id => 'w' + String(id).replace(/[^A-Za-z0-9_-]/g, c => '_' + c.charCodeAt(0).toString(16))

/** היישור על המסך של w:jc @param {string | null | undefined} jc @param {boolean} bidi */
export function alignOf(jc, bidi) {
  if (!jc) return 'justify'
  if (jc === 'both' || jc === 'distribute' || /^(low|medium|high)Kashida$/.test(jc) || jc === 'thaiDistribute')
    return 'justify'
  if (jc === 'center') return 'center'
  if (jc === 'start') return bidi ? 'right' : 'left'
  if (jc === 'end') return bidi ? 'left' : 'right'
  // בפסקה מימין לשמאל Word מחליף ימין ושמאל
  if (jc === 'left') return bidi ? 'right' : 'left'
  if (jc === 'right') return bidi ? 'left' : 'right'
  return 'justify'
}

export async function wordContext(read, styles, numbering) {
  // גופני ערכת הנושא
  const theme = { major: {}, minor: {} }
  try {
    const t = await read('word/theme/theme1.xml')
    for (const kind of ['major', 'minor']) {
      const f = t?.getElementsByTagNameNS('*', kind + 'Font')[0]
      if (!f) continue
      const pick = name =>
        Array.from(f.children)
          .find(c => c.localName === name)
          ?.getAttribute('typeface') || ''
      const hebr = Array.from(f.children)
        .find(c => c.localName === 'font' && c.getAttribute('script') === 'Hebr')
        ?.getAttribute('typeface')
      theme[kind] = { latin: pick('latin'), cs: pick('cs') || hebr || '', hebr: hebr || '' }
    }
  } catch {}
  const themeFont = v => {
    if (!v) return ''
    const kind = /^major/.test(v) ? 'major' : 'minor'
    return /Bidi$/.test(v) ? theme[kind].cs || theme[kind].hebr : theme[kind].latin
  }
  const styleMap = new Map(
    Array.from(styles?.children || [])
      .filter(n => isW(n, 'style'))
      .map(n => [at(n, 'styleId'), n])
  )
  const defaults = kid(styles, 'docDefaults')
  const chain = id => {
    const out = [],
      seen = new Set()
    let s = styleMap.get(id)
    while (s && !seen.has(s)) {
      seen.add(s)
      out.unshift(s)
      s = styleMap.get(at(kid(s, 'basedOn'), 'val'))
    }
    return out
  }
  // תכונות תו: ערכים שהוגדרו באלמנט rPr (רק מה שקיים)
  function rProps(rPr, into = {}) {
    if (!rPr) return into
    const f = kid(rPr, 'rFonts')
    if (f) {
      // גופן של הערכה גובר על גופן שרשום לידו. הפניה נשמרת (fontRef), כדי שהחלפת הערכה תחליף גם אותו
      for (const [key, ref, own] of [
        ['font', at(f, 'cstheme'), at(f, 'cs')],
        ['fontA', at(f, 'asciiTheme'), at(f, 'ascii')]
      ]) {
        const themed = themeFont(ref)
        if (themed || own) Object.assign(into, { [key]: themed || own, [key + 'Ref']: themed ? ref : null })
      }
    }
    const szCs = at(kid(rPr, 'szCs'), 'val'),
      sz = at(kid(rPr, 'sz'), 'val')
    if (szCs) into.size = +szCs / 2
    if (sz) into.sizeA = +sz / 2
    for (const [tag, key] of [
      ['bCs', 'bold'],
      ['iCs', 'italic'],
      ['b', 'boldA'],
      ['i', 'italicA'],
      ['strike', 'strike'],
      ['caps', 'caps']
    ]) {
      const n = kid(rPr, tag)
      if (n) into[key] = on(n)
    }
    const u = kid(rPr, 'u')
    if (u) into.underline = on(u)
    const col = at(kid(rPr, 'color'), 'val')
    if (col) into.color = /^[0-9a-f]{6}$/i.test(col) && col !== '000000' ? '#' + col.toLowerCase() : null
    const va = at(kid(rPr, 'vertAlign'), 'val')
    if (va) into.va = va === 'baseline' ? null : va
    const shd = at(kid(rPr, 'shd'), 'fill')
    if (shd) into.bg = /^[0-9a-f]{6}$/i.test(shd) ? '#' + shd.toLowerCase() : null
    const bdr = kid(rPr, 'bdr')
    if (bdr) into.box = at(bdr, 'val') && at(bdr, 'val') !== 'none' && at(bdr, 'val') !== 'nil'
    const sp = at(kid(rPr, 'spacing'), 'val')
    if (sp) into.track = +sp / 20
    return into
  }
  // תכונות פסקה
  function pProps(pPr, into = {}) {
    if (!pPr) return into
    const jc = at(kid(pPr, 'jc'), 'val')
    if (jc) into.jc = jc
    const b = kid(pPr, 'bidi')
    if (b) into.bidi = on(b)
    const sp = kid(pPr, 'spacing')
    if (sp) {
      if (at(sp, 'before') != null) into.before = +at(sp, 'before') / 20
      if (at(sp, 'after') != null) into.after = +at(sp, 'after') / 20
      if (at(sp, 'line') != null) {
        into.line = +at(sp, 'line')
        into.lineRule = at(sp, 'lineRule') || 'auto'
      }
    }
    const ind = kid(pPr, 'ind')
    if (ind) {
      // ב־Word (גם בפסקה מימין לשמאל) left הוא תחילת השורה ו־right סופה – כמו ב־jc
      for (const [k, names] of [
        ['start', ['start', 'left']],
        ['end', ['end', 'right']]
      ]) {
        for (const nm of names)
          if (at(ind, nm) != null) {
            into['ind_' + k] = +at(ind, nm)
            break
          }
      }
      if (at(ind, 'firstLine') != null) {
        into.first = +at(ind, 'firstLine')
        delete into.hang
      }
      if (at(ind, 'hanging') != null) {
        into.hang = +at(ind, 'hanging')
        delete into.first
      }
    }
    const cs = kid(pPr, 'contextualSpacing')
    if (cs) into.ctx = on(cs)
    const wc = kid(pPr, 'widowControl')
    if (wc) into.widow = on(wc)
    const mi = kid(pPr, 'mirrorIndents')
    if (mi) into.mirror = on(mi)
    const sl = kid(pPr, 'suppressLineNumbers')
    if (sl) into.noLineNum = on(sl)
    for (const [tag, key] of [
      ['keepNext', 'keepNext'],
      ['keepLines', 'keepLines'],
      ['pageBreakBefore', 'pageBefore']
    ]) {
      const n = kid(pPr, tag)
      if (n) into[key] = on(n)
    }
    const np = kid(pPr, 'numPr')
    if (np) {
      const id = at(kid(np, 'numId'), 'val'),
        lv = at(kid(np, 'ilvl'), 'val')
      into.num = { numId: id ?? into.num?.numId ?? null, ilvl: lv != null ? +lv : (into.num?.ilvl ?? 0) }
    }
    const ol = at(kid(pPr, 'outlineLvl'), 'val')
    if (ol != null) into.outline = +ol
    const bdr = kid(pPr, 'pBdr')
    if (bdr) {
      into.border = {}
      for (const side of ['top', 'bottom', 'left', 'right', 'start', 'end']) {
        const e = kid(bdr, side)
        if (!e) continue
        const v = at(e, 'val')
        if (!v || v === 'nil' || v === 'none') continue
        const w = Math.max(0.5, (+at(e, 'sz') || 4) / 8),
          color = at(e, 'color'),
          sp = +at(e, 'space') || 0
        into.border[{ start: 'right', end: 'left' }[side] || side] = {
          style: /double|thinThick|thickThin|triple/i.test(v)
            ? 'double'
            : /dash/i.test(v)
              ? 'dashed'
              : /dot/i.test(v)
                ? 'dotted'
                : 'solid',
          w: /double|thinThick|thickThin/.test(v) ? Math.max(w, 2.25) : w,
          color: color && color !== 'auto' ? '#' + color : 'currentColor',
          space: sp
        }
      }
    }
    const shd = at(kid(pPr, 'shd'), 'fill')
    if (shd) into.bg = /^[0-9a-f]{6}$/i.test(shd) && shd.toUpperCase() !== 'FFFFFF' ? '#' + shd.toLowerCase() : null
    return into
  }
  const dP = pProps(kid(kid(defaults, 'pPrDefault'), 'pPr'), {})
  const dR = rProps(kid(kid(defaults, 'rPrDefault'), 'rPr'), {})
  const resolved = new Map()
  function resolve(id) {
    if (resolved.has(id)) return resolved.get(id)
    const c = chain(id)
    const p = /** @type {any} */ ({ ...dP }),
      r = { ...dR },
      set = {}
    for (const s of c) {
      pProps(kid(s, 'pPr'), p)
      pProps(kid(s, 'pPr'), set)
      rProps(kid(s, 'rPr'), r)
    }
    // ריווח שהסגנון לא קובע בעצמו: בתוך טבלה הוא לפי סגנון הטבלה
    p.open = ['before', 'after', 'line'].filter(key => set[key] == null)
    const out = { p, r, style: styleMap.get(id) }
    resolved.set(id, out)
    return out
  }
  const nameOf = id => at(kid(styleMap.get(id), 'name'), 'val') || id
  const defaultPara = Array.from(styleMap.values()).find(
    s => at(s, 'type') === 'paragraph' && ['1', 'true', 'on'].includes(at(s, 'default'))
  )
  const defaultParaId = defaultPara ? at(defaultPara, 'styleId') : null
  const byName = (type, re) => {
    const s = Array.from(styleMap.values()).find(x => at(x, 'type') === type && re.test(nameOf(at(x, 'styleId'))))
    return s ? at(s, 'styleId') : null
  }

  // תכונות Word → סגנון פסקה של רושם (גופן ויחידות רושם: pt, מכפיל שורה, em)
  function toKtavya(id, p, r, extra = {}) {
    const size = r.size || r.sizeA || 11
    const st = {
      name: nameOf(id),
      font: r.font || r.fontA || 'David',
      size,
      lh: 1.2,
      align: alignOf(p.jc, p.bidi !== false),
      lastCenter: false,
      indent2: false,
      lead: 0,
      spaceBefore: p.before || 0,
      spaceAfter: p.after || 0,
      next: styleKey(at(kid(styleMap.get(id), 'next'), 'val') || id),
      word: id
    }
    if (p.line) {
      if (p.lineRule === 'auto') st.lh = Math.round(((1.2 * p.line) / 240) * 1000) / 1000
      else if (p.lineRule === 'exact') st.lineExact = p.line / 20
      else st.lineExact = Math.max(p.line / 20, size * 1.2)
    }
    const em = tw => Math.round((tw / 20 / size) * 100) / 100
    if (p.ind_start) st.indent = em(p.ind_start)
    if (p.ind_end) st.indentEnd = em(p.ind_end)
    if (p.first) st.firstIndent = em(p.first)
    if (p.hang) st.firstIndent = -em(p.hang)
    if (r.bold) st.bold = true
    if (r.italic) st.italic = true
    if (r.underline) st.underline = true
    if (r.color) st.color = r.color
    if (r.caps) st.caps = true
    if (p.border && Object.keys(p.border).length) st.border = p.border
    if (p.bg) st.bg = p.bg
    if (r.box || r.bg) st.runBox = { box: !!r.box, bg: r.bg || null }
    if (p.open?.length)
      st.open = Object.fromEntries(p.open.map(name => [name, st[OPEN_GAPS[name]]]).filter(([, value]) => value != null))
    if (p.ctx) st.ctx = true
    if (p.outline != null && p.outline < 9) st.outline = p.outline
    return Object.assign(st, extra)
  }
  function charStyle(id) {
    const c = chain(id)
    const r = {}
    for (const s of c) rProps(kid(s, 'rPr'), r)
    return {
      name: nameOf(id),
      word: id,
      font: r.font || '',
      size: r.size || null,
      bold: r.bold ?? null,
      italic: r.italic ?? null,
      underline: r.underline ?? null,
      color: r.color ?? null,
      va: r.va ?? null,
      bg: r.bg || null,
      box: !!r.box
    }
  }

  // מספור
  const abs = {},
    nums = {}
  const levelsOf = n => {
    const lv = {}
    for (const l of n.children) {
      if (!isW(l, 'lvl')) continue
      const ilvl = +at(l, 'ilvl')
      const rp = rProps(kid(l, 'rPr'), {}),
        pp = pProps(kid(l, 'pPr'), {})
      const fmt = at(kid(l, 'numFmt'), 'val') || 'decimal'
      let text = at(kid(l, 'lvlText'), 'val') ?? ''
      const font = at(kid(kid(l, 'rPr'), 'rFonts'), 'ascii') || at(kid(kid(l, 'rPr'), 'rFonts'), 'cs') || ''
      if (fmt === 'bullet') text = bulletChar(text, font)
      lv[ilvl] = {
        fmt,
        text,
        start: +(at(kid(l, 'start'), 'val') ?? 1),
        suff: at(kid(l, 'suff'), 'val') || 'tab',
        restart: at(kid(l, 'lvlRestart'), 'val'),
        ind: { start: pp.ind_start || 0, first: pp.first || 0, hang: pp.hang || 0 },
        bold: rp.bold ?? null,
        font: fmt === 'bullet' ? '' : rp.font || '',
        size: rp.size || null,
        legal: !!kid(l, 'isLgl')
      }
      const jc = at(kid(l, 'lvlJc'), 'val')
      if (jc === 'center') lv[ilvl].jc = 'center'
      if (jc === 'right' || jc === 'end') lv[ilvl].jc = 'end'
      if (/^#[0-9a-f]{6}$/i.test(rp.color || '')) lv[ilvl].color = rp.color
    }
    return lv
  }
  for (const n of numbering?.children || []) {
    if (!isW(n, 'abstractNum')) continue
    abs[at(n, 'abstractNumId')] = levelsOf(n)
  }
  for (const n of numbering?.children || []) {
    if (!isW(n, 'num')) continue
    const starts = {},
      own = {} // רמות שהמופע מגדיר בעצמו
    for (const o of n.children)
      if (isW(o, 'lvlOverride')) {
        const so = kid(o, 'startOverride')
        if (so) starts[at(o, 'ilvl')] = +at(so, 'val')
        Object.assign(own, levelsOf(o))
      }
    nums[at(n, 'numId')] = {
      abs: at(kid(n, 'abstractNumId'), 'val'),
      starts,
      ...(Object.keys(own).length ? { own } : {})
    }
  }
  return {
    styleMap,
    resolve,
    toKtavya,
    charStyle,
    rProps,
    pProps,
    nameOf,
    defaultParaId,
    byName,
    chain,
    numbering: { abs, nums },
    themeFont,
    dR,
    dP
  }
}

// חתימות לזיהוי פסקאות שלא נערכו (כדי לשמור אותן ב־Word בדיוק כמו במקור)
const h = s => hashString(s) + ':' + s.length
// grid ריק לא נכנס לחתימה, כדי שטיוטות שנשמרו לפני שהיה קיים יישארו זהות למקור
const signature = n =>
  h(
    JSON.stringify(byRef(slimJSON(n.toJSON())), (k, v) =>
      k === 'wl' || k === 'tc' || k === 'sect' || (k === 'grid' && v === null) ? undefined : v
    )
  )
/** צומת אינו משתנה, ולכן החתימה שלו מחושבת פעם אחת @type {WeakMap<any, string>} */
const signatures = new WeakMap()
export const nodeSig = n => {
  let sig = signatures.get(n)
  if (!sig) signatures.set(n, (sig = signature(n)))
  return sig
}
export const attrSig = n =>
  h(JSON.stringify({ t: n.type.name, ...slimAttrs(n.type.name, { ...n.attrs, tc: null, sect: null }), id: 0, wl: 0 }))
/** שינוי במעקב על סוף הפסקה או על הבלוק כולו. הוא אינו חלק מ־nodeSig */
export const changeSig = n => (n.attrs.tc ? JSON.stringify(n.attrs.tc) : '')
/** ציון הערה: שינוי במעקב על הציון עצמו אינו שינוי בהערה */
export const noteSig = n => nodeSig(n.mark(n.marks.filter(m => m.type.name !== 'ins' && m.type.name !== 'del')))
