// @ts-check
// יצירת CSS של החיבור מתוך הגדרות הסגנונות – משותף לעורך ולעימוד
import { cssFont } from './schema.js'
import { wordCSS } from '../word/wordmode.js'
import { ctxSpaceCSS } from './ctxspace.js'

export function docCSS(meta, scope = '.ky-doc') {
  const P = meta.styles.para
  const def = P[meta.settings.defaultStyle] || P.body
  const out = []
  const para = (sel, st) => {
    const r = [
      `font-family:${cssFont(st.font)}, "Noto Serif Hebrew", serif`,
      `font-size:${st.size}pt`,
      `line-height:calc(${st.size}pt * var(--lhm, ${st.lh}))`
    ]
    if (st.align) r.push(`text-align:${st.align}`)
    r.push(`text-align-last:${st.lastCenter ? 'center' : 'auto'}`)
    if (st.spaceAfter != null || st.spaceBefore) r.push(`margin:${st.spaceBefore || 0}pt 0 ${st.spaceAfter || 0}pt 0`)
    if (st.indent) r.push(`margin-inline-start:${st.indent}em`)
    if (st.firstIndent) r.push(`text-indent:${st.firstIndent}em`)
    out.push(`${sel}{${r.join(';')}}`)
  }
  para(`${scope} p`, def)
  for (const [id, st] of Object.entries(P)) para(`${scope} p.st-${id}`, st)
  out.push(ctxSpaceCSS(meta, scope)) // בלי רווח בין פסקאות באותו סגנון
  // הגדרה מקומית של שורה אחרונה גוברת
  out.push(`${scope} p[style*="text-align-last"]{}`)
  for (const [lv, h] of Object.entries(meta.styles.heading)) {
    out.push(
      `${scope} h${lv}{font-family:${cssFont(h.font)}, "Noto Serif Hebrew", serif;font-size:${h.size}pt;line-height:calc(${h.size}pt * 1.35);text-align:${h.align || 'center'}}`
    )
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
  out.push(
    `.note-editor{font-family:${cssFont(N.font)}, "Noto Serif Hebrew", serif;font-size:${Math.max(N.size, 11)}pt;line-height:1.6}`
  )
  // צבעי מערכות
  for (const s of meta.systems) {
    out.push(`.nref[data-sys="${s.id}"]{--nc:${s.color}}`)
    out.push(
      `.nref[data-sys="${s.id}"] > .nl{font-size:${s.markSize || 0.75}em${s.markFont ? ';font-family:' + cssFont(s.markFont) : ''}}`
    )
    // מיקום הציון: גובה, רווח מהמילה, הדגשה וצבע בעמוד
    const m = markPlacement(s)
    out.push(
      `.nref[data-sys="${s.id}"]{padding-inline-start:${m.gap}} .nref[data-sys="${s.id}"] > .nl{vertical-align:${m.va};font-weight:${m.weight}}`
    )
    out.push(
      `${scope} .nmark[data-sys="${s.id}"]{vertical-align:${m.va};padding-inline-start:${m.pgap};font-weight:${m.weight}${s.markFont ? ';font-family:' + cssFont(s.markFont) : ''}${s.markColor === 'system' ? ';color:' + s.color : ''}}`
    )
  }
  // כיווניות
  const bidi = meta.settings.bidi || 'smart'
  out.push(`${scope} .ltr-run{unicode-bidi:isolate;direction:ltr}`)
  if (bidi === 'auto')
    out.push(
      ['p', 'h1', 'h2', 'h3', 'h4', 'li'].map(t => `${scope} ${t}:not([dir])`).join(',') + '{unicode-bidi:plaintext}'
    )
  // סגנונות, סגנונות תו ומספור של מסמך Word
  if (meta.wnum || meta.styles.wchars || Object.values(P).some(s => s.word)) out.push(wordCSS(meta, scope))
  if (meta.systems.some(s => s.separator || s.ruleWidth || s.ruleColor || s.ruleThickness || s.ruleSpace || s.sepLabel))
    for (const sys of meta.systems) {
      const id = CSS.escape(sys.id)
      out.push(`.flow-piece[data-series="${id}"] + .flow-piece[data-series="${id}"] > .series-rule{display:none}`)
    }
  // גופן שמות המדורים (עימוד הספר) ושם המערכת על קו המפריד (פריסת הדפסה); בלי הגדרה – פרנק־רוהל, כמו בקובצי הסגנון
  if (meta.settings.noteTitleFont)
    out.push(
      `.flow-titles, .pw-sep.sep-label > .sep-text, .pw-sname{font-family:${cssFont(meta.settings.noteTitleFont)}, "Frank Ruhl Libre", serif}`
    )
  return out.join('\n')
}

export const MARK_POSITIONS = [
  ['base', 'על השורה'],
  ['super', 'כתב עילי'],
  ['half', 'מוגבה מעט'],
  ['sub', 'כתב תחתי']
]
export const MARK_GAPS = [
  ['attached', 'צמוד למילה'],
  ['thin', 'רווח דק'],
  ['space', 'רווח רגיל']
]
// הגדרות מיקום הציון של מערכת (ברירות המחדל שומרות על המראה הקודם)
export function markPlacement(s) {
  const pos = s.markPos || (s.raise ? 'super' : 'base')
  const va = { base: 'baseline', super: 'super', half: '.3em', sub: 'sub' }[pos] || 'baseline'
  const gap = { attached: '0', thin: '.08em', space: '.25em' }[s.markGap || 'thin']
  const pgap = { attached: '0', thin: '.06em', space: '.25em' }[s.markGap || 'thin']
  return { pos, va, gap, pgap, weight: s.markBold === false ? 400 : 700 }
}
