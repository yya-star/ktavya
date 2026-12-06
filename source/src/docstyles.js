// יצירת CSS של החיבור מתוך הגדרות הסגנונות – משותף לעורך ולעימוד
import { cssFont } from './schema.js'

export function docCSS(meta, scope = '.ky-doc') {
  const P = meta.styles.para
  const def = P[meta.settings.defaultStyle] || P.body
  const out = []
  const para = (sel, st) => {
    const r = [`font-family:${cssFont(st.font)}, "Noto Serif Hebrew", serif`, `font-size:${st.size}pt`, `line-height:calc(${st.size}pt * var(--lhm, ${st.lh}))`]
    if (st.align) r.push(`text-align:${st.align}`)
    r.push(`text-align-last:${st.lastCenter ? 'center' : 'auto'}`)
    if (st.spaceAfter != null) r.push(`margin:0 0 ${st.spaceAfter}pt 0`)
    if (st.indent) r.push(`margin-inline-start:${st.indent}em`)
    out.push(`${sel}{${r.join(';')}}`)
  }
  para(`${scope} p`, def)
  for (const [id, st] of Object.entries(P)) para(`${scope} p.st-${id}`, st)
  // הגדרה מקומית של שורה אחרונה גוברת
  out.push(`${scope} p[style*="text-align-last"]{}`)
  for (const [lv, h] of Object.entries(meta.styles.heading)) {
    out.push(`${scope} h${lv}{font-family:${cssFont(h.font)}, "Noto Serif Hebrew", serif;font-size:${h.size}pt;line-height:calc(${h.size}pt * 1.35);text-align:${h.align || 'center'}}`)
  }
  const C = meta.styles.chars
  const ch = (sel, c) => {
    const r = []
    if (c.bold) r.push('font-weight:700')
    if (c.font) r.push(`font-family:${cssFont(c.font)}, "Noto Serif Hebrew", serif`)
    if (c.scale && c.scale !== 1) r.push(`font-size:${c.scale}em`)
    out.push(`${scope} ${sel}{${r.join(';')}}`)
  }
  if (C.dibur) ch('.cs-dibur', C.dibur)
  if (C.source) ch('.cs-source', C.source)
  if (C.quote) ch('.cs-quote', C.quote)
  if (C.spaced) ch('.cs-spaced', C.spaced)
  if (C.rashi) ch('.cs-rashi', C.rashi)
  if (C.inline_note) ch('.cs-inline', C.inline_note)
  if (C.lead) ch('.lead', C.lead)
  // עורך הערות
  const N = P.note || def
  out.push(`.note-editor{font-family:${cssFont(N.font)}, "Noto Serif Hebrew", serif;font-size:${Math.max(N.size, 11)}pt;line-height:1.6}`)
  // צבעי מערכות
  for (const s of meta.systems) {
    out.push(`.nref[data-sys="${s.id}"]{--nc:${s.color}}`)
    out.push(`.nref[data-sys="${s.id}"] > .nl{font-size:${s.markSize || 0.75}em${s.markFont ? ';font-family:' + cssFont(s.markFont) : ''}}`)
  }
  return out.join('\n')
}
