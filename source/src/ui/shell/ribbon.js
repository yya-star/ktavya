// הסרגל: לשוניות, קבוצות, כפתורים – עם אפשרות הסתרה וסידור
import { el, HEADING_FORMATS } from '../../util.js'
import { app } from '../../ctx.js'
import { commands, runCommand, setMarkAttr, removeMarkType, setStyle, setHeadingDeco, shortcutMap } from '../../commands.js'
import { schema } from '../../doc/schema.js'
import { fontSelect } from '../../doc/fonts.js'
import { fillStyleSelect } from '../styles/stylelist.js'
import { FONTS, HEADING_DECOS, TEMPLATES, pageSizes, BOOK_SPACING, bookSpacingOf } from '../../doc/model.js'
import { menu } from '../dom.js'
import { keyName } from '../../editor/notes.js'

// סידור הסרגל: מעט לשוניות, קבוצות ברורות, כל כפתור עם שם.
// פעולות נדירות נמצאות בתפריטים נפתחים (▾) ובפלטת הפקודות (F2).
const M = (menu, icon, items, big = true) => ({ menu, icon, items, big })
export const RIBBON = [
  { id: 'file', name: 'קובץ', groups: [
    { id: 'f_doc', name: 'חיבור', items: ['new:big', 'open:big', 'save:big', 'save_as:lbl', 'sample:lbl', 'library:lbl', 'close_tab:lbl', 'exit_app:lbl'] },
    { id: 'f_ver', name: 'גרסאות וגיבוי', items: ['snapshot:lbl', 'versions:lbl', 'compare:lbl', 'backup:lbl', 'restore:lbl'] },
    { id: 'f_out', name: 'הדפסה וייצוא', items: ['print_ready:big', 'print:big', 'print_press:big', 'preflight:lbl', 'fit_n_pages:lbl', 'proof_review:lbl', M('ייצוא', '⇪', ['export_docx', 'export_html', 'export_md', 'export_txt'])] },
  ] },
  { id: 'home', name: 'בית', groups: [
    { id: 'h_clip', name: 'לוח', items: ['paste:big', 'cut', 'copy', 'undo', 'redo'] },
    { id: 'h_font', name: 'גופן', items: ['@font', '@size', 'font_grow', 'font_shrink', '|', 'mark_bold', 'mark_italic', 'mark_underline', '@color', '@highlight', 'format_painter', M('עוד', '', ['mark_strike', 'mark_sup', 'mark_sub', '-', 'font_grow', 'font_shrink', 'format_copy', 'format_paste', '-', 'font_dialog', 'clear_format', 'clear_local'], false)] },
    { id: 'h_para', name: 'פסקה', items: ['align_right', 'align_center', 'align_left', 'align_justify', '|', 'indent_less', 'indent_more', '@lh', '|', 'show_marks', 'para_dialog', M('הזחה', '', ['indent_more', 'indent_less', '-', 'indent_none', 'first_indent', 'hanging_indent', 'indent2', '-', 'para_dialog'], false), M('העברת פסקה', '', ['move_up', 'move_down'], false), M('כיוון', '', ['dir_rtl', 'dir_ltr', 'dir_auto'], false), '|', M('רשימה', '', ['list_bullet', 'list_heb', 'list_hebg', 'list_num', '-', 'list_sink', 'list_lift', 'list_restart'], false)] },
    { id: 'h_style', name: 'סגנון פסקה', items: ['@styles', 'styles_pane:lbl'] },
    { id: 'h_notes', name: 'ביאורים', items: ['@notes'] },
  ] },
  // 3.0: עלון בעימוד חופשי
  { id: 'leaflet', name: 'עלון', groups: [
    { id: 'ly_newg', name: 'חדש', items: ['new_leaflet:big', 'new_ad:lbl'] },
    { id: 'ly_ins', name: 'הוספה', items: ['ly_text:big', 'ly_image:big', M('צורה', '◻', ['ly_rect', 'ly_roundrect', 'ly_ellipse', 'ly_line'])] },
    { id: 'ly_flow', name: 'זרימת הטקסט', items: ['ly_link:lbl', 'ly_unlink:lbl', 'ly_continue:lbl', 'ly_wrap:lbl'] },
    { id: 'ly_arr', name: 'סידור', items: ['ly_front', 'ly_back', 'ly_forward', 'ly_backward', '|', 'ly_dup', 'ly_lock', 'ly_rot0', 'ly_delete'] },
    { id: 'ly_align', name: 'יישור', items: [M('יישור', '⇥', ['ly_align_right', 'ly_align_center', 'ly_align_left', '-', 'ly_align_top', 'ly_align_middle', 'ly_align_bottom', '-', 'ly_dist_x', 'ly_dist_y', '-', 'ly_same_w', 'ly_same_h'], false)] },
    { id: 'ly_pg', name: 'עמודים', items: ['ly_page_add:lbl', 'ly_page_del:lbl', M('גודל עמוד', '▯', ['ly_size_A4', 'ly_size_A5', 'ly_size_A3', 'ly_size_Letter'], false)] },
    { id: 'ly_view', name: 'תצוגה והדפסה', items: ['ly_zoom_in', 'ly_zoom_out', 'ly_zoom_fit', 'preflight', 'print:lbl'] },
  ] },
  { id: 'torah', name: 'עיצוב תורני', groups: [
    { id: 't_para', name: 'צורת הפסקה', items: ['indent2:big', 'last_center:big', 'dropcap:big'] },
    { id: 't_lead', name: 'דיבור המתחיל', items: ['lead_more:lbl', 'lead_less:lbl', 'lead_until:lbl'] },
    { id: 't_chars', name: 'סגנון לטקסט מסומן', items: ['mark_dibur:lbl', 'mark_source:lbl', 'mark_quote:lbl', 'mark_spaced:lbl', 'mark_rashi:lbl', 'mark_inline_note:lbl'] },
    { id: 't_br', name: 'סוגריים וסגנון לפי מילה', items: ['brackets:big', 'style_by_word:lbl'] },
    { id: 't_txt', name: 'טקסט עברי', items: ['text_tools:big', 'special_chars:lbl', M('מפריד', '❦', ['divider_caption', 'divider_diamond', 'divider_leaves', 'divider_pearls', 'divider_label', 'divider_bars', 'divider_ornament', 'divider_stars', 'divider_line', 'divider_double', 'divider_edit'], false)] },
  ] },
  { id: 'headings', name: 'כותרות', groups: [
    { id: 'hd_lv', name: 'רמת כותרת', items: ['h1:big', 'h2:big', 'h3:big', 'h4:big', 'style_body:big', 'heading_nonum:lbl'] },
    { id: 'hd_num', name: 'מספור כותרות', items: ['@hnum'] },
    { id: 'hd_gal', name: 'עיצוב הכותרת', items: ['@hgallery'] },
  ] },
  { id: 'insert', name: 'הוספה', groups: [
    { id: 'i_obj', name: 'תוכן', items: ['table:big', 'image:big', 'toc:big', M('דף שער', '📖', ['title_page_plain', 'title_page_frame', 'title_page_gate', 'title_page_full'])] },
    { id: 'i_img', name: 'תמונה מסומנת', items: ['image_props:lbl', 'image_crop:lbl', 'image_caption:lbl', 'image_wrap:lbl', M('עיגון', '⚓', ['image_anchor_para', 'image_anchor_top', 'image_anchor_bottom'], false)] },
    { id: 'i_struct', name: 'מבנה', items: ['page_break:lbl', 'hard_break:lbl', 'special_chars:lbl', M('מפריד', '❦', ['divider_caption', 'divider_diamond', 'divider_leaves', 'divider_pearls', 'divider_label', 'divider_bars', 'divider_ornament', 'divider_stars', 'divider_line', 'divider_double', 'divider_edit'], false)] },
    { id: 'i_tbl', name: 'טבלה קיימת', items: [M('שורות ועמודות', '▦', ['table_row', 'table_col', 'table_delrow', 'table_delcol', '-', 'table_merge', 'table_split', '-', 'table_delete'])] },
  ] },
  { id: 'notes', name: 'ביאורים', groups: [
    { id: 'n_add', name: 'ביאור חדש', items: ['@notesbig'] },
    { id: 'n_desk', name: 'עבודה על ביאורים', items: ['view_notes:big', 'transfer:lbl', 'note_delete:lbl', 'orphans:lbl'] },
    { id: 'n_nav', name: 'מעבר', items: ['note_prev:lbl', 'note_next:lbl', M('לפי מערכת', '', ['note_prev_same', 'note_next_same'], false)] },
    { id: 'n_edit', name: 'צורת הכתיבה', items: [M('כתיבת ביאורים', '✎', ['note_edit_line', 'note_edit_paragraph', 'note_edit_inline', 'note_edit_popup', 'note_edit_panel']), 'write_pages:lbl', 'side_heading:lbl', M('עיצוב כותרות צד', '⊣', ['side_style', '-', 'side_place_outer', 'side_place_inner', 'side_place_right', 'side_place_left'], false)] },
    { id: 'n_cfg', name: 'הגדרה', items: ['notes_form:big', 'systems_settings:big'] },
  ] },
  { id: 'layout', name: 'עימוד ספר', groups: [
    { id: 'l_tpl', name: 'צורת הדף', items: ['@template', 'chapter_tpl:lbl', 'layout_trial:lbl'] },
    { id: 'l_page', name: 'עמוד', items: ['@pagesize', '@pagenum', '@header', '@bookspacing'] },
    { id: 'l_press', name: 'ספר לדפוס', items: [M('דף שער', '📖', ['title_page_plain', 'title_page_frame', 'title_page_gate', 'title_page_full'], false), 'print_press:lbl', 'fit_n_pages:lbl', 'fill_page:lbl', M('מפריד הערות', '❦', ['pw_sep_torah', 'pw_sep_center', 'pw_sep_short', 'pw_sep_full', 'pw_sep_double', 'pw_sep_thickthin', 'pw_sep_orn', 'pw_sep_stars', 'pw_sep_dots', 'pw_sep_none', '-', 'rule_style'], false), M('כותרות צד', '⊣', ['side_style', '-', 'side_place_outer', 'side_place_inner', 'side_place_right', 'side_place_left'], false)] },
    { id: 'l_more', name: 'מדורים והפקה', items: ['notes_form:big', 'layout_settings:big', '@profile'] },
  ] },
  { id: 'polish', name: 'ליטוש עמוד', groups: [
    { id: 'p_flow', name: 'מעבר עמוד', items: ['pl_break:big', 'pl_lock:big', 'pl_unlock:lbl'] },
    { id: 'p_keep', name: 'שמירה יחד', items: ['pl_keep:lbl', 'pl_keepnext:lbl', 'pl_nudge:lbl', 'pl_unnudge:lbl'] },
    { id: 'p_fit', name: 'התאמת פסקה', items: ['pl_fit_less:big', 'pl_fit_more:big', 'pl_tighter:lbl', 'pl_looser:lbl', 'pl_track0:lbl'] },
    { id: 'p_more', name: 'עמוד מלא וניקוי', items: ['fill_page:lbl', M('ניקוי ליטוש', '⌫', ['pl_clear', 'pl_clear_all'], false)] },
  ] },
  { id: 'review', name: 'סקירה', groups: [
    { id: 'r_find', name: 'חיפוש', items: ['find:big'] },  // 2.4: כפתור אחד; ההחלפה נפתחת מתוך שורת החיפוש (Ctrl+H נשאר)
    { id: 'r_author', name: 'בירורים', items: ['query:big', 'queries:big'] },
    { id: 'r_info', name: 'כלים', items: ['word_count:lbl', 'bookmarks:lbl', 'extensions:lbl'] },
  ] },
  { id: 'view', name: 'תצוגה', groups: [
    { id: 'v_mode', name: 'מצב', items: ['view_write:big', 'view_split:big', 'view_pages:big', 'view_notes:big'] },
    { id: 'v_writelayout', name: 'חלון הכתיבה', items: ['write_pages:big', 'write_flow:lbl', 'pages_panel:lbl', M('מפריד', '❦', ['pw_sep_torah', 'pw_sep_center', 'pw_sep_short', 'pw_sep_full', 'pw_sep_double', 'pw_sep_thickthin', 'pw_sep_orn', 'pw_sep_stars', 'pw_sep_dots', 'pw_sep_none', '-', 'rule_style', 'pw_titles'], false)] },
    { id: 'v_ui', name: 'חלוניות', items: ['outline:big', 'styles_pane:big', 'focus_mode:big'] },
    { id: 'v_zoom', name: 'זום', items: ['zoom_out', 'zoom_in', 'zoom_fit', M('עמודים', '', ['page_prev', 'page_next', 'goto_page', '-', 'page_smaller', 'page_larger', 'fit_pages', 'spread', 'sync_page'], false)] },
    { id: 'v_more', name: 'ממשק', items: ['@density', '@theme', 'palette:lbl', 'help:lbl'] },
  ] },
]

export function buildRibbon(tabsEl, bodyEl) {
  const prefs = app.prefs
  function renderTabs() {
    tabsEl.innerHTML = ''
    // 2.6 (מהביקורת החיצונית): קיפול הסרגל נשמר בין הפעלות; חצים עוברים בין הלשוניות
    RIBBON.forEach((t, index) => {
      const active = prefs.ribbonTab === t.id
      const button = el('button', { class: 'rtab' + (active ? ' active' : ''), 'data-tab': t.id, 'aria-expanded': String(active && !prefs.ribbonCollapsed), onclick: () => {
        const now = prefs.ribbonTab === t.id
        prefs.ribbonCollapsed = now && !prefs.ribbonCollapsed
        prefs.ribbonTab = t.id; app.savePrefs()
        renderTabs(); renderBody()
        tabsEl.querySelector('[data-tab="' + t.id + '"]')?.focus({ preventScroll: true })
      } }, t.name)
      button.onkeydown = e => {
        const next = { ArrowLeft: index + 1, ArrowRight: index - 1, Home: 0, End: RIBBON.length - 1 }[e.key]
        if (next === undefined) return
        e.preventDefault()
        tabsEl.querySelectorAll('[data-tab]')[(next + RIBBON.length) % RIBBON.length].focus()
      }
      tabsEl.append(button)
    })
    tabsEl.append(el('span', { class: 'rtab-spacer' }))
    tabsEl.append(el('button', { class: 'rtab', title: 'פלטת פקודות (F2)', onclick: () => runCommand('palette') }, '⌘ פקודות F2'))
    tabsEl.append(el('button', { class: 'rtab', title: 'הגדרות', onclick: () => runCommand('settings') }, '⚙ הגדרות'))
  }
  function renderBody() {
    document.body.classList.toggle('compact-ribbon', prefs.compactRibbon)
    bodyEl.classList.toggle('collapsed', !!prefs.ribbonCollapsed)
    bodyEl.innerHTML = ''
    const t = RIBBON.find(x => x.id === prefs.ribbonTab) || RIBBON[1]
    let groups = t.groups
    if (t.id === 'all') {
      const byGroup = {}
      for (const c of commands.values()) (byGroup[c.group] = byGroup[c.group] || []).push(c.id)
      groups = Object.entries(byGroup).map(([g, ids]) => ({ id: 'all_' + g, name: g, items: ids.map(i => i + ':lbl') }))
    }
    const order = (prefs.ribbon.order && prefs.ribbon.order[t.id]) || []
    groups = [...groups].sort((a, b) => { const ia = order.indexOf(a.id), ib = order.indexOf(b.id); return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) })
    // 2.4: כפתורי הוספת ביאור בצד ימין של הסרגל (prefs.notesSide = 'right'); ברירת המחדל: במקומם הרגיל
    if (prefs.notesSide === 'right') groups = [...groups.filter(isNotesGroup), ...groups.filter(g => !isNotesGroup(g))]
    for (const g of groups) {
      if (prefs.ribbon.hidden.includes(g.id)) continue
      const body = el('div', { class: 'rgroup-body' })
      for (const it of g.items) {
        const node = renderItem(it, g)
        if (node) body.append(node)
      }
      bodyEl.append(el('div', { class: 'rgroup', 'data-g': g.id }, body, el('div', { class: 'rgroup-title' }, g.name)))
    }
    updateActive()
  }
  renderTabs(); renderBody()
  app.on('selection', updateActive)
  app.on('meta', renderBody)
  app.on('ribbon', () => { renderTabs(); renderBody() })
  return { renderBody }
}

const isNotesGroup = g => g.items.some(it => it === '@notes' || it === '@notesbig')
export function setNotesSide(side) { app.prefs.notesSide = side; app.savePrefs(); app.emit('ribbon') }
const notesSideItem = () => app.prefs.notesSide === 'right'
  ? { label: 'כפתורי הביאורים במקומם הרגיל (שמאל)', run: () => setNotesSide('left') }
  : { label: 'כפתורי הביאורים בצד ימין של הסרגל', run: () => setNotesSide('right') }

function cmdButton(id, mode, groupId) {
  const c = commands.get(id)
  if (!c) return null
  if (app.prefs.ribbon.hidden.includes(id)) return null
  const keys = shortcutMap()
  const k = Object.entries(keys).find(([, v]) => v === id)
  const title = c.name + (k ? '  (' + keyName(k[0]) + ')' : '') + (c.desc ? '\n' + c.desc : '')
  const b = el('button', { class: 'rb' + (mode === 'big' ? ' big' : ''), title, 'aria-label': c.name, 'data-cmd': id })
  if (mode === 'big') b.append(el('span', { class: 'ic', html: c.icon || '•' }), el('span', { class: 'lbl' }, c.short || shortName(c.name)))
  else if (mode === 'lbl') { b.classList.add('lblb'); b.append(el('span', { class: 'ic-s', html: c.icon || '' }), el('span', { class: 'lbl' }, c.short || shortName(c.name))) }
  else b.innerHTML = c.icon || c.name
  b.addEventListener('mousedown', e => e.preventDefault())
  b.addEventListener('click', () => runCommand(id))
  b.addEventListener('contextmenu', e => {
    e.preventDefault()
    menu({ x: e.clientX, y: e.clientY }, [
      { label: 'הסתרת הכפתור מהסרגל', run: () => { app.prefs.ribbon.hidden.push(id); app.savePrefs(); app.emit('ribbon') } },
      { label: 'הסתרת הקבוצה', run: () => { app.prefs.ribbon.hidden.push(groupId); app.savePrefs(); app.emit('ribbon') } },
      { label: 'התאמת הסרגל…', run: () => app.ui.settings('ui') },
    ])
  })
  return b
}
function shortName(n) { return n.replace(/^(סגנון|תבנית עימוד|טבלה|דיבור המתחיל): /, '').replace(/ \(.*\)$/, '').split(' ').slice(0, 4).join(' ') }

function menuButton(it, g) {
  const keys = shortcutMap()
  const b = el('button', { class: 'rb' + (it.big ? ' big' : ' lblb') + ' has-menu', title: it.menu })
  if (it.big) b.append(el('span', { class: 'ic', html: it.icon || '▾' }), el('span', { class: 'lbl' }, it.menu + ' ▾'))
  else b.append(el('span', { class: 'lbl' }, (it.icon ? it.icon + ' ' : '') + it.menu + ' ▾'))
  b.addEventListener('mousedown', e => e.preventDefault())
  b.addEventListener('click', () => menu(b, it.items.map(id => {
    if (id === '-') return '-'
    const c = commands.get(id); if (!c) return null
    const k = Object.entries(keys).find(([, v]) => v === id)
    const on = c.active ? (() => { try { return !!c.active(app.view.state) } catch { return false } })() : false
    return { html: '<span class="mi-ic">' + (on ? '✓' : (c.icon || '')) + '</span> ' + c.name.replace(/^(טבלה|עריכת ביאורים): /, ''), title: c.desc || '', key: k ? keyName(k[0]) : '', run: () => runCommand(id) }
  }).filter(Boolean)))
  return b
}

function renderItem(it, g) {
  if (typeof it === 'object') return menuButton(it, g)
  if (it === '|') return el('span', { class: 'rsep' })
  if (it.startsWith('@')) return special(it.slice(1), g)
  const [id, mode] = it.split(':')
  return cmdButton(id, mode, g.id)
}

const SIZES = [8, 9, 10, 10.5, 11, 12, 13, 14, 16, 18, 20, 22, 24, 28, 32, 36]
const COLORS = ['#000000', '#5a3d1e', '#8a1c1c', '#1d4e89', '#2d6b2d', '#6a3d8f', '#8a5a1c', '#666666']
const HILITES = ['#fff2a8', '#ffd6a5', '#cdeccd', '#cfe3f7', '#f3d1f0', '#e8e0d0']

function special(kind, g) {
  const view = () => app.activeView()
  if (kind === 'density') {
    const button = el('button', {
      class: 'rb lblb' + (app.prefs.compactRibbon ? ' on' : ''),
      'aria-pressed': String(app.prefs.compactRibbon),
      title: 'החלפה בין סרגל קומפקטי לסרגל מרווח',
      onclick: () => {
        app.prefs.compactRibbon = !app.prefs.compactRibbon
        app.savePrefs()
        app.emit('ribbon')
        document.querySelector('[data-density]')?.focus()
      },
      'data-density': 'true',
    }, 'סרגל קומפקטי')
    return button
  }
  if (kind === 'font') {
    // 2.12: מוטמעים, עבריים, כל הגופנים המותקנים
    const s = fontSelect({ empty: 'גופן…', attrs: { class: 'rsel', title: 'גופן', 'data-k': 'font' } })
    s.addEventListener('change', () => { if (s.value) setMarkAttr(schema.marks.font, { family: s.value }); else removeMarkType(schema.marks.font); view().focus() })
    return s
  }
  if (kind === 'size') {
    const s = el('select', { class: 'rsel', title: 'גודל (נקודות)', style: { width: '64px' }, 'data-k': 'size' })
    s.append(el('option', { value: '' }, 'גודל'))
    for (const z of SIZES) s.append(el('option', { value: z }, z))
    s.addEventListener('change', () => { if (s.value) setMarkAttr(schema.marks.size, { pt: +s.value }); else removeMarkType(schema.marks.size); view().focus() })
    return s
  }
  if (kind === 'color' || kind === 'highlight') {
    const b = el('button', { class: 'rb', title: kind === 'color' ? 'צבע טקסט' : 'צבע רקע (מרקר)', html: kind === 'color' ? '<span style="border-bottom:3px solid #8a1c1c">א</span>' : '<span style="background:#fff2a8;padding:0 3px">א</span>' })
    b.addEventListener('mousedown', e => e.preventDefault())
    b.addEventListener('click', () => {
      const list = kind === 'color' ? COLORS : HILITES
      const mark = kind === 'color' ? schema.marks.color : schema.marks.highlight
      menu(b, [...list.map(c => ({ html: `<span style="display:inline-block;width:16px;height:16px;border-radius:3px;background:${c};vertical-align:middle;border:1px solid #ccc"></span> ${c}`, run: () => setMarkAttr(mark, { color: c }) })), '-', { label: 'ללא', run: () => removeMarkType(mark) }])
    })
    return b
  }
  if (kind === 'lh') {
    // 2.6: ריווח שורות ופסקה כמו ב־Word (יחיד, 1.15, 1.5, כפול…; רווח לפני/אחרי; אפשרויות)
    const b = el('button', { class: 'rb lblb has-menu ls-btn', title: 'ריווח שורות ופסקאות', 'data-k': 'lh' }, el('span', { class: 'lbl' }, '↕ ריווח ▾'))
    b.addEventListener('mousedown', e => e.preventDefault())
    const item = id => {
      const c = commands.get(id); if (!c) return null
      const on = c.active ? (() => { try { return !!c.active(app.view.state) } catch { return false } })() : false
      return { html: '<span class="mi-ic">' + (on ? '✓' : '') + '</span> ' + c.name.replace(/^ריווח שורות /, ''), title: c.desc || '', run: () => runCommand(id) }
    }
    b.addEventListener('click', () => menu(b, [
      { label: 'ריווח שורות', cls: 'mhead' },
      ...['ls_1', 'ls_1_15', 'ls_1_5', 'ls_2', 'ls_2_5', 'ls_3', 'ls_style'].map(item),
      '-', { label: 'רווח בין פסקאות', cls: 'mhead' },
      ...['space_before', 'space_after', 'space_none'].map(item),
      '-', item('ls_options'),
    ].filter(Boolean)))
    return b
  }
  if (kind === 'styles' || kind === 'template') {
    const style = kind === 'styles'
    const label = style ? 'סגנון בגוף החיבור' : 'תבנית עמוד'
    const select = el('select',{class:'rsel','aria-label':label,'data-k':kind})
    // 2.12: סגנונות – בשימוש במסמך / עוד סגנונות, שמות בעברית, תיאור בריחוף, ו"סגנון חדש מהפסקה"
    if (style) {
      fillStyleSelect(select)
      let last = null
      const refresh = () => { const v = select.value; fillStyleSelect(select, v) }
      select.addEventListener('mousedown', refresh)
      select.addEventListener('keydown', e => { if (e.key === 'ArrowDown' && e.altKey) refresh() })
      select.addEventListener('focus', () => { last = select.value })
      select.onchange = () => {
        if (select.value === '__new') { select.value = last || ''; runCommand('style_new'); return }
        setStyle(select.value)
      }
    } else {
      for (const [id,name] of Object.entries(TEMPLATES).map(([k,v])=>[k,v.name])) select.append(el('option',{value:id},name))
      select.value = app.meta?.layout.template || 'mb'
      select.onchange=()=>app.ui.setTemplate(select.value)
    }
    return el('label',{class:'labeled-control'},label,select)
  }
  if (kind === 'notes' || kind === 'notesbig') {
    const systems = (app.meta?.systems || []).filter(s => !s.nestedOnly)
    const picker = el('select',{'aria-label':'מערכת לביאור מהיר'})
    for (const sys of systems) picker.append(el('option',{value:sys.id},sys.name))
    picker.value = systems.find(s=>s.id===app.prefs.quickNoteSystem)?.id || systems[0]?.id || ''
    const add = el('button',{class:'rb lblb',disabled:!systems.length},'הוסף ביאור')
    add.onmousedown=e=>e.preventDefault()
    add.onclick=()=>runCommand('note:'+picker.value)
    picker.onchange=()=>{app.prefs.quickNoteSystem=picker.value;app.savePrefs();add.focus()}
    const split = el('div',{class:'note-split'},add,picker)
    split.addEventListener('contextmenu', e => { e.preventDefault(); menu({ x: e.clientX, y: e.clientY }, [notesSideItem(), { label: 'התאמת הסרגל…', run: () => app.ui.settings('ui') }]) })
    return split
  }
  if (kind === 'hgallery') {
    const wrap = el('div', { class: 'hgal' })
    for (const [d, n] of Object.entries(HEADING_DECOS)) {
      const it = el('div', { class: 'hgal-item ky-doc', title: 'עיצוב כותרת: ' + n + ' (לחיצה ימנית: קביעה כברירת מחדל לרמה)' }, el('div', { class: 'hd deco-' + d, style: { fontSize: '12.5px' } }, n.split(' ')[0]))
      it.addEventListener('mousedown', e => e.preventDefault())
      it.addEventListener('click', () => setHeadingDeco(d))
      it.addEventListener('contextmenu', e => {
        e.preventDefault()
        menu({ x: e.clientX, y: e.clientY }, [1, 2, 3, 4].map(l => ({ label: 'ברירת מחדל לכותרות רמה ' + l, run: () => { app.meta.styles.heading[l].deco = d; app.metaChanged() } })))
      })
      wrap.append(it)
    }
    return wrap
  }
  if (kind === 'hnum') {
    const wrap = el('div', { style: { display: 'grid', gridTemplateColumns: 'auto auto auto auto', gap: '3px 5px', alignItems: 'center', fontSize: '11.5px' } })
    for (const l of [1, 2, 3, 4]) {
      const s = el('select', { class: 'rsel', style: { height: '22px', fontSize: '12px' } })
      for (const [k, f] of Object.entries(HEADING_FORMATS)) if (k !== 'hier') s.append(el('option', { value: k }, f.name))
      s.value = app.meta ? app.meta.styles.heading[l].num : 'none'
      s.addEventListener('change', () => { app.meta.styles.heading[l].num = s.value; app.metaChanged() })
      wrap.append(el('span', {}, 'רמה ' + l), s)
    }
    const hier = el('label', { style: { gridColumn: 'span 4' } }, el('input', { type: 'checkbox', checked: app.meta && app.meta.styles.headingNumbering.hier ? true : null, onchange: e => { app.meta.styles.headingNumbering.hier = e.target.checked; app.metaChanged() } }), ' מספור היררכי 1.1')
    wrap.append(hier)
    return wrap
  }
  if (kind === 'pagesize') {
    const s = el('select', { class: 'rsel', title: 'גודל עמוד' })
    const sizes = pageSizes(app.meta?.layout.page)
    for (const k of Object.keys(sizes)) s.append(el('option', { value: k }, k))
    s.value = app.meta ? app.meta.layout.page.size : 'A4'
    s.addEventListener('change', () => { const [w, h] = sizes[s.value]; Object.assign(app.meta.layout.page, { size: s.value, w, h }); app.metaChanged() })
    return el('label', { class: 'lbl', style: { display: 'flex', gap: '4px', alignItems: 'center' } }, 'עמוד', s)
  }
  if (kind === 'pagenum') {
    const s = el('select', { class: 'rsel', title: 'מספור עמודים' })
    for (const [k, n] of [['bottom-center', 'מספר למטה במרכז'], ['bottom-outer', 'מספר למטה בצד החיצוני'], ['bottom-inner', 'מספר למטה בצד הפנימי'], ['top-center', 'מספר למעלה במרכז'], ['top-outer', 'מספר למעלה בצד החיצוני'], ['', 'ללא מספר']]) s.append(el('option', { value: k }, n))
    s.value = app.meta ? app.meta.layout.page.pageNum || '' : ''
    s.addEventListener('change', () => { app.meta.layout.page.pageNum = s.value; app.metaChanged() })
    const f = el('select', { class: 'rsel', title: 'סוג המספרים' })
    for (const [k, n] of [['heb', 'א ב ג'], ['num', '1 2 3']]) f.append(el('option', { value: k }, n))
    f.value = app.meta ? app.meta.layout.page.pageNumFmt : 'heb'
    f.addEventListener('change', () => { app.meta.layout.page.pageNumFmt = f.value; app.metaChanged() })
    return el('div', { style: { display: 'flex', gap: '3px' } }, s, f)
  }
  if (kind === 'header') {
    const s = el('select', { class: 'rsel', title: 'כותרת רצה' })
    for (const [k, n] of [['auto', 'כותרת רצה: הפרק הנוכחי'], ['book', 'כותרת רצה: שם הספר / הפרק'], ['title', 'כותרת רצה: שם החיבור'], ['none', 'ללא כותרת רצה']]) s.append(el('option', { value: k }, n))
    const P = app.meta ? app.meta.layout.page : {}
    s.value = P.header === false ? 'none' : (P.headerText || 'auto')
    s.addEventListener('change', () => { if (s.value === 'none') P.header = false; else { P.header = true; P.headerText = s.value } app.metaChanged() })
    return s
  }
  if (kind === 'bookspacing') {
    // 2.6: ריווח הספר (גוף, ביאורים ומדורים) בבחירה אחת
    const s = el('select', { class: 'rsel', title: 'ריווח השורות והפסקאות של כל החיבור (הסגנונות והמדורים)', 'data-k': 'bookspacing' })
    const cur = app.meta ? bookSpacingOf(app.meta) : 'sefer'
    if (!cur) s.append(el('option', { value: '' }, 'ריווח: מותאם אישית'))
    for (const [k, v] of Object.entries(BOOK_SPACING)) s.append(el('option', { value: k }, 'ריווח: ' + v.name))
    s.value = cur
    s.addEventListener('change', () => { if (s.value) runCommand('book_spacing_' + s.value) })
    return s
  }
  if (kind === 'profile') {
    const s = el('select', { class: 'rsel', title: 'פרופיל הפקה – אילו מדורים יוצגו' })
    for (const p of (app.meta ? app.meta.profiles : [])) s.append(el('option', { value: p.id }, 'פרופיל: ' + p.name))
    s.value = app.meta ? app.meta.profile : 'full'
    s.addEventListener('change', () => { app.meta.profile = s.value; app.metaChanged() })
    return s
  }
  if (kind === 'theme') {
    const s = el('select', { class: 'rsel', title: 'ערכת צבעים' })
    for (const [k, n] of [['light', 'בהיר'], ['sepia', 'קלף'], ['dark', 'כהה']]) s.append(el('option', { value: k }, 'ערכה: ' + n))
    s.value = app.prefs.theme
    s.addEventListener('change', () => { app.prefs.theme = s.value; app.savePrefs(); app.applyTheme() })
    return s
  }
  return null
}

function updateActive() {
  const v = app.view
  if (!v) return
  const state = app.activeView().state
  document.querySelectorAll('.ribbon [data-cmd]').forEach(b => {
    const c = commands.get(b.dataset.cmd)
    if (c && c.active) { try { b.classList.toggle('on', !!c.active((c.group === 'פסקה' || c.group === 'ליטוש') ? v.state : state)) } catch (e) { } }
  })
  // סגנון פסקה נוכחי
  const $f = v.state.selection.$from
  let cur = null
  for (let d = $f.depth; d >= 0; d--) { const n = $f.node(d); if (n.isTextblock) { cur = n.type.name === 'heading' ? 'h' + n.attrs.level : (n.attrs.style || 'body'); break } }
  document.querySelectorAll('.ribbon [data-style]').forEach(b => b.classList.toggle('on', b.dataset.style === cur))
  document.querySelectorAll('.ribbon select[data-k=styles]').forEach(s => {s.value=cur || '';s.disabled=!!app.activeInner})
  // גופן וגודל נוכחיים
  const marks = state.selection.empty ? (state.storedMarks || state.selection.$from.marks()) : state.selection.$from.marks()
  const fm = marks.find(m => m.type.name === 'font'), sm = marks.find(m => m.type.name === 'size')
  document.querySelectorAll('.ribbon select[data-k=font]').forEach(s => { s.value = fm ? fm.attrs.family : '' })
  document.querySelectorAll('.ribbon select[data-k=size]').forEach(s => { s.value = sm ? sm.attrs.pt : '' })
}
