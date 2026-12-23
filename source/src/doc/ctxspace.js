// @ts-check
// "אל תוסיף רווח בין פסקאות באותו סגנון" (Word: contextualSpacing) – לפסקה (ctxSpace) או לסגנון (styles.para[x].ctxSpace).
// פסקה עם הסימון מוותרת על הרווח שלפניה כשהקודמת באותו סגנון, ועל הרווח שאחריה כשהבאה באותו סגנון.
// בעורך: כללי CSS (ctxSpaceCSS, דרך docCSS); בעימוד (layout/flow/records.js) כל פסקה מצוירת לבד, ולכן מפה לפי מזהה.

const SID = (n, def) => (n.type.name === 'paragraph' ? n.attrs.style || def : null)
const styleOn = st => !!(st?.ctxSpace || st?.ctx) // ctx – סגנון שיובא במצב Word
const isOn = (n, P, def) => (n.attrs.ctxSpace != null ? !!n.attrs.ctxSpace : styleOn(P[SID(n, def)]))

// מזהה פסקה → { top, bottom } – אילו רווחים מתבטלים (רק ברמה העליונה של החיבור, כמו בעימוד)
export function ctxSpaceMap(doc, meta) {
  const P = meta.styles?.para || {},
    def = meta.settings?.defaultStyle || 'body',
    out = new Map()
  if (!Object.values(P).some(styleOn) && !hasAttr(doc)) return out
  const put = (n, k) => {
    const id = n.attrs.id
    if (!id) return
    const v = out.get(id) || {}
    v[k] = true
    out.set(id, v)
  }
  let prev = null
  doc.forEach(n => {
    const s = SID(n, def)
    if (prev && s && SID(prev, def) === s) {
      if (isOn(prev, P, def)) put(prev, 'bottom')
      if (isOn(n, P, def)) put(n, 'top')
    }
    prev = n
  })
  return out
}
function hasAttr(doc) {
  let f = false
  doc.forEach(n => {
    if (n.attrs.ctxSpace) f = true
  })
  return f
}

// כללי CSS לעורך: לכל סגנון פסקה – הבוררים שלו (גם פסקה בלי סגנון, לפי סגנון ברירת המחדל)
export function ctxSpaceCSS(meta, scope) {
  const P = meta.styles?.para || {},
    def = meta.settings?.defaultStyle || 'body',
    out = []
  for (const [id, st] of Object.entries(P)) {
    if (id === 'note') continue
    const sels = [`p.st-${CSS.escape(id)}`, ...(id === def ? ['p:not([class*=" st-"])'] : [])]
    const on = styleOn(st) ? ':not([data-ctx="0"])' : '[data-ctx="1"]'
    const bottom = [],
      top = []
    for (const a of sels)
      for (const b of sels) {
        bottom.push(`${scope} ${a}${on}:has(+ ${b})`)
        top.push(`${scope} ${a} + ${b}${on}`)
      }
    out.push(bottom.join(',') + '{margin-bottom:0 !important}', top.join(',') + '{margin-top:0 !important}')
  }
  return out.join('\n')
}
