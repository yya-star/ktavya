// @ts-check
// מצב תאימות Word: מטא־נתונים, חבילה, מספור ותוויות, CSS
import { Plugin, EditorState } from 'prosemirror-state'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { cssFont } from '../../doc/schema.js'
import { isOpen, lineCss } from '../../doc/spacing.js'
import { fontLine } from '../../doc/fontline.js'
import { BOOK_SPACING, newDocMeta, templateLayout, defaultStyles } from '../../doc/model.js'
import { applyNoteProps } from '../../io/export/docxnoteprops.js'
import { startNoteSettings } from './noteSettings.js'
import { RULE_STYLES, SIDE_PLACES } from '../../doc/notelook.js'
import { decorMarks, keepDecor } from '../../doc/pagedecor.js'
import { STYLE_SETS } from '../../doc/stylesets.js'
import { PALETTES, PARA_SPACINGS } from '../../doc/theme.js'
import { takeProps } from '../../doc/docprops.js'
import { addKinds } from './notesystems.js'
import { computeLabels, numLevels } from '../wordnumbers.js'

// מצב תאימות Word.
// מסמך Word נפתח במראה שלו (סגנונות, מספור, מידות עמוד), נערך בתצוגת דפים, ונשמר חזרה ל־‎.docx.
// בשמירה החבילה המקורית נשמרת כמו שהיא (סגנונות, כותרות, ערכת נושא, הגדרות), ופסקה שלא נערכה נכתבת בדיוק כמו במקור.

// ---------- פקודות שאינן זמינות במסמך Word (אין להן מקבילה ב־Word) ----------
export const WORD_OFF = new Set([
  'view_onpage',
  'note_nested',
  'view_pages',
  'view_split',
  'view_notes',
  'pages_panel',
  'zoom_many',
  'write_flow',
  'layout_settings',
  'layout_trial',
  ...['regular', 'mb', 'sa', 'gemara', 'parallel'].map(id => 'tpl_' + id),
  ...Object.keys(BOOK_SPACING).map(id => 'book_spacing_' + id),
  ...RULE_STYLES.map(([id]) => 'pw_sep_' + id),
  ...SIDE_PLACES.map(([id]) => 'side_place_' + id),
  'side_style',
  'rule_style',
  'query',
  'systems_settings',
  'notes_form',
  'chapter_tpl',
  'print_book_pages',
  'print_press',
  'proof_review',
  'fill_page',
  'title_gallery',
  'title_page',
  'title_page_plain',
  'title_page_frame',
  'title_page_gate',
  'title_page_full',
  'cover_remove',
  'toc',
  'toc_options',
  'toc_update',
  'toc_remove',
  'figures_toc',
  'index_insert',
  'bib_insert',
  'notes_to_end',
  'notes_to_foot',
  'side_heading',
  'style_to_side',
  'pw_titles',
  'heading_gallery',
  'heading_nonum',
  'pl_lock',
  'pl_unlock',
  'pl_nudge',
  'pl_unnudge',
  'pl_tighter',
  'pl_looser',
  'pl_track0',
  'pl_fit_less',
  'pl_fit_more',
  'pl_clear',
  'pl_clear_all',
  'indent2',
  'last_center',
  'lead_more',
  'lead_less',
  'lead_until',
  'lead_first',
  'lead_off',
  'auto_dibur',
  'cols_1',
  'cols_2',
  'cols_3',
  'cols_inherit',
  'dir_auto',
  'letter_big',
  'letter_small',
  'letter_hang',
  'dropcap',
  'dropcap_2',
  'dropcap_3',
  'dropcap_4',
  'dropcap_look',
  'ending_goblet',
  'seif_numbering',
  'seif_skip',
  'just_ladder',
  'loose_map',
  'title_page_dedication',
  'title_page_memorial',
  'title_page_section',
  'title_page_blank',
  'brackets',
  'style_by_word',
  'style_body',
  'style_dibur',
  'style_seif',
  'style_source',
  'style_summary',
  'mark_dibur',
  'mark_source',
  'mark_quote',
  'mark_spaced',
  'mark_rashi',
  'mark_inline_note',
  'export_docx',
  'doc_password',
  'lang_he',
  'lang_yi',
  'lang_en',
  'lang_none',
  'lang_clear',
  'image_wrap',
  // הסגנונות והכותרות במסמך Word הם של הקובץ
  ...STYLE_SETS.map(s => 'style_set_' + s.id),
  'style_set_save',
  'style_set_reset',
  ...PALETTES.map(p => 'theme_color_' + p.id),
  'theme_fonts',
  ...PARA_SPACINGS.map(([id]) => 'doc_spacing_' + id),
  'doc_spacing_reset',
  'design_default',
  // בכותרות של מסמך Word עורכים את מה שבקובץ (ui/dialogs/wordheads.js); מקטעים נשמרים כמו שהם
  'header_remove',
  'footer_remove',
  'pagenum_top',
  'pagenum_top_outer',
  'pagenum_bottom',
  'pagenum_bottom_outer',
  'pagenum_bottom_inner',
  'pagenum_remove',
  'pagenum_format',
  'page_field',
  'page_of_field',
  'field_title',
  'field_author',
  'field_file',
  'field_date',
  'field_hdate',
  'section_next',
  'section_cont',
  'section_even',
  'section_odd',
  'doc_cols_1',
  'doc_cols_2',
  'doc_cols_3'
])
export const isWordTab = (tab = docState.tab) => !!tab?.meta?.word

// ---------- מטא של מסמך Word ----------
export function wordMeta(name, result) {
  const W = result.word
  const meta = newDocMeta(name)
  meta.layout = templateLayout('regular', meta.systems)
  if (result.page) Object.assign(meta.layout.page, result.page)
  Object.assign(meta.layout.page, { header: false, pageNum: 'none' })
  if (result.footCols > 1) meta.settings.footCols = result.footCols
  meta.settings.tabStop = result.tabStop
  const fc = result.firstCols
  if (fc?.cols > 1) {
    meta.layout.body.columns = fc.cols
    if (fc.colGap != null) meta.layout.body.colGap = fc.colGap
    if (fc.colRule) meta.layout.body.colRule = true
  }
  const base = defaultStyles()
  const para = { ...W.styles }
  para.note = W.noteStyle ? { ...W.noteStyle, name: 'הערת שוליים' } : base.para.note
  if (!W.defaultPara || !para[W.defaultPara]) para.body = base.para.body
  meta.styles.para = para
  for (const lv of [1, 2, 3, 4])
    meta.styles.heading[lv] = { ...meta.styles.heading[lv], deco: 'plain', num: 'none', align: 'right' }
  meta.styles.wchars = W.chars
  meta.settings.defaultStyle = W.defaultPara && para[W.defaultPara] ? W.defaultPara : 'body'
  Object.assign(meta.settings, { pwSep: 'short', pwTitles: false })
  meta.wnum = { abs: W.num.abs, nums: W.num.nums, styleNum: W.styleNum }
  meta.word = {
    v: 1,
    canResizePage: result.canResizePage === true,
    decor: decorMarks(result.decor),
    noteKinds: true,
    tracked: true
  }
  if (result.track) meta.settings.track = true
  keepDecor(meta, result.decor)
  if (result.noteProps) applyNoteProps(meta, result.noteProps)
  startNoteSettings(meta, result.noteProps)
  addKinds(meta, W.noteKinds || [])
  if (result.comments?.length) meta.settings.comments = result.comments
  takeProps(meta, result.props)
  meta.word.props = result.props || {}
  return meta
}

// החבילה המקורית ונתוני ההשוואה – נשמרים עם הטיוטה (לא בתוך meta, כדי שצעדי ביטול של הגדרות יישארו קלים)
export function wordPackage(bytes, W) {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000))
  return {
    b64: btoa(bin),
    orig: W.orig,
    parted: W.parted || {},
    around: W.around, // פקדי תוכן וסימונים שסביב הפסקאות (around.js)
    comments: W.comments || {}, // הערות המגיה שבקובץ (commentPatch.js)
    objects: W.objects || {},
    boxTexts: W.boxTexts || {},
    sect: W.sect || '', // מאפייני המקטע האחרון, לטורים שבתצוגה (ui/pages/pagewrite/wordcols.js)
    notes: W.notes,
    tables: W.tables,
    footText: W.footText,
    footRef: W.footRef,
    endText: W.endText,
    endRef: W.endRef,
    runShade: true // הצללת תווים נקראה כצבע רקע (io/highlight.js)
  }
}

// ---------- מספור Word ----------
export { computeLabels }
// תוויות המספור נשמרות במאפיין wl של הפסקה, כך שגם העימוד, ההדפסה והייצוא רואים אותן
export function labelDoc(doc, meta) {
  const ch = computeLabels(doc, meta)
  if (!ch.length) return doc
  const tr = EditorState.create({ doc }).tr
  for (const [pos, node, wl] of ch) tr.setNodeMarkup(pos, null, { ...node.attrs, wl })
  return tr.doc
}
export function wordNumPlugin() {
  return new Plugin({
    appendTransaction(trs, old, state) {
      const meta = docState.meta
      if (!meta?.wnum || !trs.some(t => t.docChanged || t.getMeta('metaChanged'))) return null
      let ch
      try {
        ch = computeLabels(state.doc, meta)
      } catch (e) {
        services.logError?.(e, 'wordnum')
        return null
      }
      if (!ch.length) return null
      const tr = state.tr
      for (const [pos, node, wl] of ch) tr.setNodeMarkup(pos, null, { ...node.attrs, wl })
      return tr.setMeta('addToHistory', false)
    }
  })
}

// ---------- CSS ----------
export function wordCSS(meta, scope) {
  const out = []
  const P = meta.styles.para
  for (const [id, st] of Object.entries(P)) {
    if (!st.word) continue
    const sel = `${scope} :is(p,h1,h2,h3,h4).st-${id}`
    // ריווח שהסגנון לא קובע בעצמו – בתוך טבלה הוא לפי סגנון הטבלה (gaps, doc/tableattrs.js)
    const gap = (name, value) => (isOpen(st, name) ? `var(--gap-${name}, ${value || 0}pt)` : `${value || 0}pt`)
    const r = [
      `font-family:${cssFont(st.font)}, "Noto Serif Hebrew", serif`,
      `font-size:${st.size}pt`,
      st.lineExact
        ? `line-height:${st.lineExact}pt`
        : lineCss(st.size, st.lh, meta, fontLine(st.font), isOpen(st, 'line')),
      `text-align:${st.align || 'justify'}`,
      `margin:${gap('before', st.spaceBefore)} 0 ${gap('after', st.spaceAfter)} 0`,
      `font-weight:${st.bold ? 700 : 400}`,
      `font-style:${st.italic ? 'italic' : 'normal'}`
    ]
    if (st.indent) r.push(`margin-inline-start:${st.indent}em`)
    if (st.indentEnd) r.push(`margin-inline-end:${st.indentEnd}em`)
    r.push(`text-indent:${st.firstIndent || 0}em`)
    if (st.underline) r.push('text-decoration:underline')
    if (st.color) r.push(`color:${st.color}`)
    if (st.bg) r.push(`background:${st.bg}`)
    if (st.border)
      for (const [side, b] of Object.entries(st.border))
        r.push(`border-${side}:${b.w}pt ${b.style} ${b.color}`, `padding-${side}:${b.space}pt`)
    if (st.runBox) {
      if (st.runBox.bg && !st.bg) r.push(`background:${st.runBox.bg}`)
      if (st.runBox.box) r.push('outline:.75pt solid currentColor', 'outline-offset:1pt')
      if (st.align === 'center') r.push('width:fit-content', 'margin-inline:auto', 'padding-inline:4pt')
    }
    out.push(`${sel}{${r.join(';')}}`)
    // ההדגשה של סגנון הטבלה, בפסקה שהסגנון שלה לא מדגיש
    if (!st.bold) out.push(`${scope} :is(td,th)[style*="font-weight: bold"] > .st-${id}{font-weight:700}`)
    if (st.ctx)
      out.push(`${scope} .st-${id} + .st-${id}{margin-top:0}`, `${scope} .st-${id}:has(+ .st-${id}){margin-bottom:0}`)
  }
  for (const [id, c] of Object.entries(meta.styles.wchars || {})) {
    const r = []
    if (c.font) r.push(`font-family:${cssFont(c.font)}, "Noto Serif Hebrew", serif`)
    if (c.size) r.push(`font-size:${c.size}pt`)
    if (c.bold != null) r.push(`font-weight:${c.bold ? 700 : 400}`)
    if (c.italic != null) r.push(`font-style:${c.italic ? 'italic' : 'normal'}`)
    if (c.underline != null) r.push(`text-decoration:${c.underline ? 'underline' : 'none'}`)
    if (c.color) r.push(`color:${c.color}`)
    if (c.va === 'superscript' || c.va === 'subscript')
      r.push(`vertical-align:${c.va === 'superscript' ? 'super' : 'sub'}`, 'font-size:.75em')
    if (c.bg) r.push(`background:${c.bg}`)
    if (c.box) r.push('outline:.75pt solid currentColor')
    out.push(`${scope} .wc-${id}{${r.join(';')}}`)
  }
  const wn = meta.wnum
  if (wn) {
    for (const numId of Object.keys(wn.nums)) {
      const lv = numLevels(wn, numId)
      if (!lv) continue
      for (const [ilvl, L] of Object.entries(lv)) {
        const sel = `${scope} :is(p,h1,h2,h3,h4)[data-wn="${numId}:${ilvl}"]`
        const start = (L.ind.start || 0) / 20,
          hang = (L.ind.hang || 0) / 20,
          first = (L.ind.first || 0) / 20
        const r = [`margin-inline-start:${start}pt`, `text-indent:${hang ? -hang : first}pt`]
        out.push(`${sel}{${r.join(';')}}`)
        const b = [`content:attr(data-wl)`, 'text-indent:0', 'white-space:pre']
        if (hang && L.suff !== 'space' && L.suff !== 'nothing') b.push('display:inline-block', `min-width:${hang}pt`)
        if (L.bold != null) b.push(`font-weight:${L.bold ? 700 : 400}`)
        if (L.font) b.push(`font-family:${cssFont(L.font)}, "Noto Serif Hebrew", serif`)
        if (L.size) b.push(`font-size:${L.size}pt`)
        if (L.color) b.push(`color:${L.color}`)
        out.push(`${sel}[data-wl]::before{${b.join(';')}}`)
      }
    }
  }
  return out.join('\n')
}
