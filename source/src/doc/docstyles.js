// @ts-check
// יצירת CSS של החיבור מתוך הגדרות הסגנונות – משותף לעורך ולעימוד
import { cssFont } from './schema.js'
import { looksCSS } from '../ornaments/looks.js'
import { listCSS } from './listlabels.js'
import { flatCSS } from './flatlist.js'
import { wordCSS } from '../word/wordmode/view.js' // ישירות מהמקור, בלי מעגל עם write.js
import { ctxSpaceCSS } from './ctxspace.js'
import { frameCss } from './paraframe.js'
import { fontLine } from './fontline.js'
import { lineCss, spacingCss } from './spacing.js'
import { writingLast } from './lastlines.js'

/** ריווח השורות של כותרת שלא נקבע לה בסגנון */
export const HEADING_LH = 1.35

/** התבנית ממרכזת את השורה האחרונה בכל פסקאות הפנים (layout.body.lastCenter). בפריסת הדפסה זה בעימוד ('.pv'),
 *  ודפי הכתיבה לפי writingLast */
export const centerLast = (meta, scope = '.ky-doc') =>
  byLayout(meta, scope) ? !!meta.layout?.body?.lastCenter : writingLast(meta)
/** אותו כלל בכותרות, והיוצאים ממנו: רשימות, טבלאות וטאבים */
export const centerHeads = (meta, scope = '.ky-doc') =>
  byLayout(meta, scope) ? !!meta.layout?.body?.lastHeads : writingLast(meta)
/** העיצוב של עמודי העימוד, או של דפי כתיבה שהולכים לפי התבנית */
const byLayout = (meta, scope) => scope === '.pv' || !meta.settings?.printLayout

/** עיצוב האותיות והמסגרת שבסגנון פסקה או כותרת. בסגנון שבא מ־Word – wordCSS @param {any} st */
export function styleLookCSS(st) {
  if (st.word) return []
  const r = []
  if (st.bold != null) r.push(`font-weight:${st.bold ? 700 : 400}`)
  if (st.italic) r.push('font-style:italic')
  if (st.underline) r.push('text-decoration:underline')
  if (st.color) r.push(`color:${st.color}`)
  r.push(...spacingCss(st))
  r.push(
    ...frameCss({
      indentEnd: st.indentEnd || null,
      border: st.border,
      edges: st.edges,
      borderColor: st.borderColor,
      shade: st.shade,
      tabs: st.tabs
    })
  )
  return r
}

/** looks – רק העיטורים שבשימוש, לקובץ שיוצא מהתוכנה (ornaments/looks.js); בלעדיו – כולם
 * @param {any} meta @param {string} [scope] @param {{ heads: Set<string>, caps: Set<string> } | null} [looks] */
export function docCSS(meta, scope = '.ky-doc', looks = null) {
  const P = meta.styles.para
  const def = P[meta.settings.defaultStyle] || P.body
  const out = []
  const single = font => (meta.word ? fontLine(font) : undefined)
  const center = centerLast(meta, scope),
    heads = centerHeads(meta, scope),
    // גם דפי הספר נושאים ky-doc, והמרכוז של דפי הכתיבה לא שייך להם. ‎:where – בלי להעלות את הקדימות
    writing = byLayout(meta, scope) ? '' : scope + ':where(:not(.pv))'
  const onPages = own => out.push(`${writing} ${own}{text-align-last:center}`)
  const letters = st =>
    `font-family:${cssFont(st.font)}, "Noto Serif Hebrew", serif;font-size:${st.size}pt;` +
    lineCss(st.size, st.lh, meta, single(st.font))
  const para = (sel, st) => {
    const r = [letters(st)]
    if (st.align) r.push(`text-align:${st.align}`)
    const byRule = center && !st.lastCenter && st !== P.note && st.align === 'justify'
    r.push(`text-align-last:${st.lastCenter || (byRule && !writing) ? 'center' : 'auto'}`)
    if (st.spaceAfter != null || st.spaceBefore) r.push(`margin:${st.spaceBefore || 0}pt 0 ${st.spaceAfter || 0}pt 0`)
    if (st.indent) r.push(`margin-inline-start:${st.indent}em`)
    if (st.firstIndent) r.push(`text-indent:${st.firstIndent}em`)
    r.push(...styleLookCSS(st))
    out.push(`${sel}{${r.join(';')}}`)
    if (byRule && writing) onPages(sel.slice(scope.length + 1))
    // פריט ברשימה ותא בטבלה הם לרוב שורה אחת, ובמרכז הם היו מתרחקים מהמספר ומהעמודה; ושורה עם טאבים הייתה זזה
    // מהתחנות. lastHeads – רק בפריסה חדשה
    if (byRule && heads) {
      const own = sel.slice(scope.length + 1)
      out.push(`${scope} :is(li,td,th) ${own},${scope} ${own}[data-gap]{text-align-last:auto}`)
    }
  }
  para(`${scope} p`, def)
  for (const [id, st] of Object.entries(P)) para(`${scope} p.st-${id}`, st)
  out.push(ctxSpaceCSS(meta, scope)) // בלי רווח בין פסקאות באותו סגנון
  // הגדרה מקומית של שורה אחרונה גוברת
  out.push(`${scope} p[style*="text-align-last"]{}`)
  for (const [lv, h] of Object.entries(meta.styles.heading)) {
    const r = [
      `font-family:${cssFont(h.font)}, "Noto Serif Hebrew", serif`,
      `font-size:${h.size}pt`,
      lineCss(h.size, h.lh || HEADING_LH, meta, single(h.font)),
      `text-align:${h.align || 'center'}`
    ]
    if (heads && !writing) r.push('text-align-last:center')
    if (h.spaceBefore != null) r.push(`margin-top:${h.spaceBefore}pt`)
    if (h.spaceAfter != null) r.push(`margin-bottom:${h.spaceAfter}pt`)
    if (h.indent) r.push(`margin-inline-start:${h.indent}em`)
    r.push(...styleLookCSS(h))
    if (h.color && !h.word) r.push(`--hd-ink:${h.color}`) // העיטור בצבע הכותרת
    out.push(`${scope} h${lv}{${r.join(';')}}`)
    if (heads && writing) onPages('h' + lv)
  }
  out.push(...looksCSS(meta, scope, looks)) // כותרות מעוטרות ומסגרות של אותיות פתיחה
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
  out.push(...listCSS(scope, letters(def)), ...flatCSS(scope))
  // תוכן עניינים, כיתוב ורשימות שהתוכנה בונה (doc/toclook.js, doc/refnodes.js): בגופן של הטקסט, ובחלק מהגודל שלו
  out.push(
    `${scope} .doc-font.doc-font{font-family:${cssFont(def.font)}, "Noto Serif Hebrew", serif;font-size:calc(var(--doc-part,1)*${def.size}pt);line-height:1.45}`
  )
  // הכיתוב של מפריד מצויר, והגודל שלפיו המדליון גדל איתו: כמו הטקסט, וכמו ב־Word (io/export/docxdivider.js)
  out.push(`${scope} .dvo{font-family:${cssFont(def.font)}, "Noto Serif Hebrew", serif;font-size:${def.size}pt}`)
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
  // שמות ביאורים בגודל שנקבע בעימוד: בלי קו מעליהם
  const { template, body } = meta.layout || {}
  if (template === 'mb' && body?.titleSize > 0)
    out.push(
      `.flow-titles{font-size:${Math.min(30, body.titleSize)}pt;line-height:1.25;border-top-color:transparent;border-top-width:0}`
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
