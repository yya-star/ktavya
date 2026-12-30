// @ts-check
// אפקטים של גופן כמו ב־Word – סוג וצבע קו תחתון, קו חוצה כפול, טקסט מוסתר, הגבהה/הנמכה בנקודות,
// ריווח אותיות לקטע טקסט, אותיות קטנות/גדולות (לטקסט לועזי). כאן: הגדרות הסימנים בסכמה, וההמרה ל־Word ובחזרה
// (משותף ל־io/export/docx.js, word/wordmode/write.js ו־io/docx/read.js).
// טקסט מוסתר לא נכנס לעימוד ולהדפסה בכלל (display:none) – בעורך הוא נראה רק כשמוצגים סימני העיצוב (¶).
// מסגרת, הצללה, מתאר וצל – doc/textfx.js.
import { textFxFrom, textFxProps } from './textfx.js'
import { langFrom, langProps } from './textlang.js'

export const UNDERLINES = [
  ['', 'יחיד'],
  ['double', 'כפול'],
  ['thick', 'עבה'],
  ['dotted', 'מנוקד'],
  ['dashed', 'מקווקו'],
  ['wavy', 'גלי']
]
const U_CSS = { double: 'double', dotted: 'dotted', dashed: 'dashed', wavy: 'wavy' }
const okColor = c => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : null)
const num = (v, lo, hi) => {
  const n = +v
  return Number.isFinite(n) && n !== 0 ? Math.max(lo, Math.min(hi, Math.round(n * 10) / 10)) : null
}

function decoStyle(kind, color) {
  const s = []
  if (U_CSS[kind]) s.push('text-decoration-style:' + U_CSS[kind])
  if (kind === 'thick') s.push('text-decoration-thickness:.12em')
  if (color) s.push('text-decoration-color:' + color)
  return s.join(';')
}

export const FX_MARKS = {
  underline: {
    attrs: { kind: { default: null }, color: { default: null } },
    parseDOM: [
      {
        tag: 'u',
        getAttrs: d => ({ kind: d.getAttribute('data-u') || null, color: okColor(d.getAttribute('data-uc')) })
      },
      { style: 'text-decoration=underline' }
    ],
    toDOM(m) {
      const { kind, color } = m.attrs
      return kind || color
        ? ['u', { 'data-u': kind || null, 'data-uc': color || null, style: decoStyle(kind, color) }, 0]
        : ['u', 0]
    }
  },
  strike: {
    attrs: { double: { default: null } },
    parseDOM: [{ tag: 's', getAttrs: d => ({ double: d.hasAttribute('data-dbl') || null }) }, { tag: 'del' }],
    toDOM(m) {
      return m.attrs.double ? ['s', { 'data-dbl': '1', style: 'text-decoration-style:double' }, 0] : ['s', 0]
    }
  },
  // טקסט מוסתר (Word: vanish)
  hidden: {
    parseDOM: [{ tag: 'span.ky-hidden' }],
    toDOM() {
      return ['span', { class: 'ky-hidden' }, 0]
    }
  },
  // הגבהה (חיובי) או הנמכה (שלילי) בנקודות (Word: position, בחצאי נקודות)
  raise: {
    attrs: { pt: { default: 3 } },
    parseDOM: [{ tag: 'span[data-raise]', getAttrs: d => ({ pt: num(d.getAttribute('data-raise'), -50, 50) || 3 }) }],
    toDOM(m) {
      return ['span', { 'data-raise': m.attrs.pt, style: 'vertical-align:' + m.attrs.pt + 'pt' }, 0]
    }
  },
  // ריווח אותיות לקטע טקסט בנקודות (Word: spacing, בעשריות נקודה = twips)
  letterspace: {
    attrs: { pt: { default: 1 } },
    parseDOM: [{ tag: 'span[data-ls]', getAttrs: d => ({ pt: num(d.getAttribute('data-ls'), -10, 30) || 1 }) }],
    toDOM(m) {
      return ['span', { 'data-ls': m.attrs.pt, style: 'letter-spacing:' + m.attrs.pt + 'pt' }, 0]
    }
  },
  // אותיות קטנות (small) / גדולות (all) – לטקסט לועזי
  caps: {
    attrs: { kind: { default: 'small' } },
    parseDOM: [
      { tag: 'span[data-caps]', getAttrs: d => ({ kind: d.getAttribute('data-caps') === 'all' ? 'all' : 'small' }) }
    ],
    toDOM(m) {
      return [
        'span',
        {
          'data-caps': m.attrs.kind,
          style: m.attrs.kind === 'all' ? 'text-transform:uppercase' : 'font-variant:small-caps'
        },
        0
      ]
    }
  }
}

// ---- Word: כתיבה ----
const U_W = { double: 'double', thick: 'thick', dotted: 'dotted', dashed: 'dash', wavy: 'wave' }
// ממלא את המפתחות של ‎w:rPr לפי הסימנים (u, strike/dstrike, vanish, position, spacing, caps/smallCaps)
export function fxRunProps(marks, r) {
  for (const m of marks) {
    const t = m.type.name,
      a = m.attrs
    if (t === 'underline')
      r.u = `<w:u w:val="${U_W[a.kind] || 'single'}"${okColor(a.color) ? ` w:color="${a.color.slice(1).toUpperCase()}"` : ''}/>`
    else if (t === 'strike') {
      if (a.double) {
        r.dstrike = '<w:dstrike/>'
        r.strike = ''
      } else r.strike = '<w:strike/>'
    } else if (t === 'lang') langProps(a.code, r)
    else if (t === 'hidden') r.vanish = '<w:vanish/>'
    else if (t === 'raise') r.position = `<w:position w:val="${Math.round(a.pt * 2)}"/>`
    else if (t === 'letterspace') r.spacing = `<w:spacing w:val="${Math.round(a.pt * 20)}"/>`
    else if (t === 'caps') {
      if (a.kind === 'all') r.caps = '<w:caps/>'
      else r.smallCaps = '<w:smallCaps/>'
    }
  }
  return textFxProps(marks, r)
}
// סדר ‎CT_RPr של Word (ECMA-376) – כל מפתח פעם אחת
export const RPR_KEYS = [
  'rStyle',
  'rFonts',
  'b',
  'i',
  'caps',
  'smallCaps',
  'strike',
  'dstrike',
  'outline',
  'shadow',
  'noProof',
  'vanish',
  'color',
  'spacing',
  'position',
  'sz',
  'highlight',
  'u',
  'bdr',
  'shd',
  'vertAlign',
  'rtl',
  'lang'
]

// ---- Word: קריאה ----
const W_U = {
  double: 'double',
  thick: 'thick',
  dotted: 'dotted',
  dottedHeavy: 'dotted',
  dash: 'dashed',
  dashedHeavy: 'dashed',
  dashLong: 'dashed',
  dashLongHeavy: 'dashed',
  dotDash: 'dashed',
  dotDotDash: 'dashed',
  wave: 'wavy',
  wavyHeavy: 'wavy',
  wavyDouble: 'wavy'
}
// props = ‎w:rPr; child/attr – הפונקציות של הקורא. מחזיר סימנים לפי המאפיינים (במקום underline/strike הפשוטים)
// langs – גם שפת ההגהה (במצב Word היא נשארת בקובץ כמו שהיא, ואינה מוצגת)
export function fxFromRPr(props, child, attr, schema, langs = false) {
  const out = []
  if (!props) return out
  const on = name => {
    const v = child(props, name)
    return v && !['0', 'false', 'off'].includes(attr(v, 'val'))
  }
  const u = child(props, 'u'),
    uv = u && attr(u, 'val')
  if (u && uv !== 'none' && uv !== '0') {
    const c = attr(u, 'color'),
      color = c && /^[0-9a-f]{6}$/i.test(c) && !/^0{6}$/.test(c) ? '#' + c.toLowerCase() : null
    out.push(schema.marks.underline.create({ kind: W_U[uv] || null, color }))
  }
  if (on('dstrike')) out.push(schema.marks.strike.create({ double: true }))
  else if (on('strike')) out.push(schema.marks.strike.create())
  if (on('vanish')) out.push(schema.marks.hidden.create())
  const pos = num(+attr(child(props, 'position'), 'val') / 2, -50, 50)
  if (pos && !child(props, 'vertAlign')) out.push(schema.marks.raise.create({ pt: pos }))
  const sp = num(+attr(child(props, 'spacing'), 'val') / 20, -10, 30)
  if (sp) out.push(schema.marks.letterspace.create({ pt: sp }))
  if (on('caps')) out.push(schema.marks.caps.create({ kind: 'all' }))
  else if (on('smallCaps')) out.push(schema.marks.caps.create({ kind: 'small' }))
  out.push(...textFxFrom(props, child, attr, schema, on))
  const lang = langs && langFrom(name => child(props, name), attr, on)
  if (lang) out.push(schema.marks.lang.create({ code: lang }))
  return out
}
