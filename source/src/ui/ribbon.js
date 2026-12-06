// הסרגל: לשוניות, קבוצות, כפתורים – עם אפשרות הסתרה וסידור
import { el, HEADING_FORMATS } from '../util.js'
import { app } from '../ctx.js'
import { commands, runCommand, setMarkAttr, removeMarkType, setStyle, setHeadingDeco, shortcutMap } from '../commands.js'
import { schema } from '../schema.js'
import { FONTS, HEADING_DECOS, TEMPLATES, PAGE_SIZES } from '../model.js'
import { menu } from './dom.js'
import { keyName } from '../editor/notes.js'

// סידור הסרגל: מעט לשוניות, קבוצות ברורות, כל כפתור עם שם.
// פעולות נדירות נמצאות בתפריטים נפתחים (▾) ובפלטת הפקודות (F2).
const M = (menu, icon, items, big = true) => ({ menu, icon, items, big })
export const RIBBON = [
  { id: 'file', name: 'קובץ', groups: [
    { id: 'f_doc', name: 'חיבור', items: ['new:big', 'open:big', 'save:big', 'save_as:lbl', 'sample:lbl', 'library:lbl'] },
    { id: 'f_ver', name: 'גרסאות וגיבוי', items: ['snapshot:lbl', 'versions:lbl', 'compare:lbl', 'backup:lbl', 'restore:lbl'] },
    { id: 'f_out', name: 'הדפסה וייצוא', items: ['print:big', M('ייצוא', '⇪', ['export_docx', 'export_html', 'export_md', 'export_txt'])] },
  ] },
  { id: 'home', name: 'בית', groups: [
    { id: 'h_clip', name: 'לוח', items: ['paste:big', 'cut', 'copy', 'undo', 'redo'] },
    { id: 'h_font', name: 'גופן', items: ['@font', '@size', '|', 'mark_bold', 'mark_italic', 'mark_underline', '@color', '@highlight', M('עוד', '', ['mark_strike', 'mark_sup', 'mark_sub', '-', 'font_dialog', 'clear_format', 'clear_local'], false)] },
    { id: 'h_para', name: 'פסקה', items: ['align_right', 'align_center', 'align_left', 'align_justify', '|', '@lh', 'para_dialog', '|', M('רשימה', '', ['list_bullet', 'list_heb', 'list_hebg', 'list_num', '-', 'list_sink', 'list_lift', 'list_restart'], false)] },
    { id: 'h_style', name: 'סגנון פסקה', items: ['@styles'] },
    { id: 'h_notes', name: 'ביאורים', items: ['@notes'] },
  ] },
  { id: 'torah', name: 'עיצוב תורני', groups: [
    { id: 't_para', name: 'צורת הפסקה', items: ['indent2:big', 'last_center:big', 'dropcap:big'] },
    { id: 't_lead', name: 'דיבור המתחיל', items: ['lead_more:lbl', 'lead_less:lbl', 'lead_until:lbl'] },
    { id: 't_chars', name: 'סגנון לטקסט מסומן', items: ['mark_dibur:lbl', 'mark_source:lbl', 'mark_quote:lbl', 'mark_spaced:lbl', 'mark_rashi:lbl', 'mark_inline_note:lbl'] },
    { id: 't_div', name: 'מפריד', items: [M('מפריד', '❦', ['divider_ornament', 'divider_stars', 'divider_line', 'divider_double'])] },
  ] },
  { id: 'headings', name: 'כותרות', groups: [
    { id: 'hd_lv', name: 'רמת כותרת', items: ['h1:big', 'h2:big', 'h3:big', 'h4:big', 'style_body:big', 'heading_nonum:lbl'] },
    { id: 'hd_num', name: 'מספור כותרות', items: ['@hnum'] },
    { id: 'hd_gal', name: 'עיצוב הכותרת', items: ['@hgallery'] },
  ] },
  { id: 'insert', name: 'הוספה', groups: [
    { id: 'i_obj', name: 'תוכן', items: ['table:big', 'image:big', 'toc:big'] },
    { id: 'i_struct', name: 'מבנה', items: ['page_break:lbl', 'hard_break:lbl', M('מפריד', '❦', ['divider_ornament', 'divider_stars', 'divider_line', 'divider_double'], false)] },
    { id: 'i_tbl', name: 'טבלה קיימת', items: [M('שורות ועמודות', '▦', ['table_row', 'table_col', 'table_delrow', 'table_delcol', '-', 'table_merge', 'table_split', '-', 'table_delete'])] },
  ] },
  { id: 'notes', name: 'ביאורים', groups: [
    { id: 'n_add', name: 'ביאור חדש', items: ['@notesbig'] },
    { id: 'n_desk', name: 'עבודה על ביאורים', items: ['view_notes:big', 'transfer:lbl', 'note_delete:lbl', 'orphans:lbl'] },
    { id: 'n_nav', name: 'מעבר', items: ['note_prev:lbl', 'note_next:lbl', M('לפי מערכת', '', ['note_prev_same', 'note_next_same'], false)] },
    { id: 'n_cfg', name: 'הגדרה', items: ['systems_settings:big'] },
  ] },
  { id: 'layout', name: 'עימוד ספר', groups: [
    { id: 'l_tpl', name: 'צורת הדף', items: ['tpl_regular:big', 'tpl_mb:big', 'tpl_sa:big', 'tpl_gemara:big', 'tpl_parallel:big'] },
    { id: 'l_page', name: 'עמוד', items: ['@pagesize', '@pagenum', '@header'] },
    { id: 'l_more', name: 'מדורים והפקה', items: ['layout_settings:big', '@profile'] },
  ] },
  { id: 'review', name: 'סקירה', groups: [
    { id: 'r_find', name: 'חיפוש', items: ['find:big', 'replace:big'] },
    { id: 'r_author', name: 'בירורים', items: ['query:big', 'queries:big'] },
    { id: 'r_info', name: 'כלים', items: ['word_count:lbl', 'move_up:lbl', 'move_down:lbl', 'extensions:lbl'] },
  ] },
  { id: 'view', name: 'תצוגה', groups: [
    { id: 'v_mode', name: 'מצב', items: ['view_write:big', 'view_split:big', 'view_pages:big', 'view_notes:big'] },
    { id: 'v_ui', name: 'חלוניות', items: ['outline:big', 'focus_mode:big'] },
    { id: 'v_zoom', name: 'זום', items: ['zoom_out', 'zoom_in', 'zoom_fit', M('עמודים', '', ['page_prev', 'page_next', 'goto_page', '-', 'page_smaller', 'page_larger', 'fit_pages', 'spread', 'sync_page'], false)] },
    { id: 'v_more', name: 'ממשק', items: ['@theme', 'palette:lbl', 'help:lbl'] },
  ] },
]

export function buildRibbon(tabsEl, bodyEl) {
  const prefs = app.prefs
  function renderTabs() {
    tabsEl.innerHTML = ''
    for (const t of RIBBON) {
      tabsEl.append(el('button', { class: 'rtab' + (prefs.ribbonTab === t.id ? ' active' : ''), onclick: () => { if (prefs.ribbonTab === t.id && !bodyEl.classList.contains('collapsed')) { bodyEl.classList.add('collapsed') } else { bodyEl.classList.remove('collapsed'); prefs.ribbonTab = t.id; app.savePrefs() } renderTabs(); renderBody() } }, t.name))
    }
    tabsEl.append(el('span', { class: 'rtab-spacer' }))
    tabsEl.append(el('button', { class: 'rtab', title: 'פלטת פקודות (F2)', onclick: () => runCommand('palette') }, '⌘ פקודות F2'))
    tabsEl.append(el('button', { class: 'rtab', title: 'הגדרות', onclick: () => runCommand('settings') }, '⚙ הגדרות'))
  }
  function renderBody() {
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

function cmdButton(id, mode, groupId) {
  const c = commands.get(id)
  if (!c) return null
  if (app.prefs.ribbon.hidden.includes(id)) return null
  const keys = shortcutMap()
  const k = Object.entries(keys).find(([, v]) => v === id)
  const title = c.name + (k ? '  (' + keyName(k[0]) + ')' : '')
  const b = el('button', { class: 'rb' + (mode === 'big' ? ' big' : ''), title, 'data-cmd': id })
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
    return { html: '<span class="mi-ic">' + (c.icon || '') + '</span> ' + c.name.replace(/^טבלה: /, ''), key: k ? keyName(k[0]) : '', run: () => runCommand(id) }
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
  if (kind === 'font') {
    const s = el('select', { class: 'rsel', title: 'גופן', 'data-k': 'font' })
    s.append(el('option', { value: '' }, 'גופן…'))
    for (const f of FONTS) s.append(el('option', { value: f.id, style: { fontFamily: `"${f.id}"` } }, f.name))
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
    const b = el('button', { class: 'rb', title: 'ריווח שורות', html: '↕' })
    b.addEventListener('mousedown', e => e.preventDefault())
    b.addEventListener('click', () => menu(b, [['lh_1_2', 'צפוף 1.2'], ['lh_1_55', 'רגיל 1.55'], ['lh_1_9', 'רחב 1.9'], ['lh_2_3', 'כפול 2.3']].map(([id, n]) => ({ label: n, run: () => runCommand(id) })).concat(['-', { label: 'לפי הסגנון', run: () => import('../commands.js').then(m => m.setParaAttrs({ lineHeight: null })) }])))
    return b
  }
  if (kind === 'styles') {
    const wrap = el('div', { style: { display: 'flex', gap: '2px', flexWrap: 'wrap', maxWidth: '360px' } })
    const st = app.meta ? app.meta.styles.para : {}
    for (const [id, s] of Object.entries(st)) {
      if (id === 'note') continue
      const b = el('button', { class: 'rb', 'data-style': id, title: 'סגנון פסקה: ' + s.name, style: { fontFamily: `"${s.font}"` } }, s.name.split(' ')[0] === 'פסקה' ? 'ד״ה' : s.name.split(' (')[0])
      b.addEventListener('mousedown', e => e.preventDefault())
      b.addEventListener('click', () => setStyle(id))
      wrap.append(b)
    }
    for (const l of [1, 2, 3]) {
      const b = el('button', { class: 'rb', 'data-style': 'h' + l, title: 'כותרת רמה ' + l + ' (Alt+' + l + ')', style: { fontWeight: 700 } }, 'כותרת ' + l)
      b.addEventListener('mousedown', e => e.preventDefault())
      b.addEventListener('click', () => setStyle('h' + l))
      wrap.append(b)
    }
    return wrap
  }
  if (kind === 'notes') {
    const wrap = el('div', { style: { display: 'flex', gap: '2px', flexWrap: 'wrap', maxWidth: '400px', alignItems: 'center' } })
    const systems = app.meta ? app.meta.systems : []
    const main = el('button', { class: 'rb big', title: 'בחירת סוג ביאור' }, el('span', { class: 'ic' }, '✎'), el('span', { class: 'lbl' }, 'ביאור ▾'))
    main.addEventListener('mousedown', e => e.preventDefault())
    main.addEventListener('click', () => menu(main, [
      ...systems.map(s => ({ label: s.name, key: keyName(s.key), swatch: true, color: s.color, run: () => runCommand('note:' + s.id) })),
      '-', { label: 'הגדרת מערכות…', run: () => runCommand('systems_settings') }]))
    wrap.append(main)
    for (const s of systems.slice(0, 3)) {
      const b = el('button', { class: 'rb note-btn', style: { '--nc': s.color }, title: s.name + (s.key ? ' (' + keyName(s.key) + ')' : '') + ' – אותו קיצור פותח וסוגר' }, s.name)
      b.addEventListener('mousedown', e => e.preventDefault())
      b.addEventListener('click', () => runCommand('note:' + s.id))
      wrap.append(b)
    }
    return wrap
  }
  if (kind === 'notesbig') {
    const wrap = el('div', { style: { display: 'flex', gap: '2px', alignItems: 'stretch' } })
    for (const s of (app.meta ? app.meta.systems : [])) {
      const b = el('button', { class: 'rb big note-big', style: { '--nc': s.color }, title: s.name + (s.key ? ' (' + keyName(s.key) + ')' : '') + ' – אותו קיצור פותח וסוגר' }, el('span', { class: 'ic note-dot' }, '●'), el('span', { class: 'lbl' }, s.name), el('span', { class: 'kbd' }, s.key ? keyName(s.key) : ''))
      b.addEventListener('mousedown', e => e.preventDefault())
      b.addEventListener('click', () => runCommand('note:' + s.id))
      wrap.append(b)
    }
    return wrap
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
    for (const k of Object.keys(PAGE_SIZES)) s.append(el('option', { value: k }, k))
    s.value = app.meta ? app.meta.layout.page.size : 'A4'
    s.addEventListener('change', () => { const [w, h] = PAGE_SIZES[s.value]; Object.assign(app.meta.layout.page, { size: s.value, w, h }); app.metaChanged() })
    return el('label', { class: 'lbl', style: { display: 'flex', gap: '4px', alignItems: 'center' } }, 'עמוד', s)
  }
  if (kind === 'pagenum') {
    const s = el('select', { class: 'rsel', title: 'מספור עמודים' })
    for (const [k, n] of [['bottom-center', 'מספר למטה במרכז'], ['bottom-outer', 'מספר למטה בצד החיצוני'], ['top-outer', 'מספר למעלה'], ['', 'ללא מספר']]) s.append(el('option', { value: k }, n))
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
    for (const [k, n] of [['auto', 'כותרת רצה: הפרק הנוכחי'], ['title', 'כותרת רצה: שם החיבור'], ['none', 'ללא כותרת רצה']]) s.append(el('option', { value: k }, n))
    const P = app.meta ? app.meta.layout.page : {}
    s.value = P.header === false ? 'none' : (P.headerText || 'auto')
    s.addEventListener('change', () => { if (s.value === 'none') P.header = false; else { P.header = true; P.headerText = s.value } app.metaChanged() })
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
    if (c && c.active) { try { b.classList.toggle('on', !!c.active(c.group === 'פסקה' ? v.state : state)) } catch (e) { } }
  })
  // סגנון פסקה נוכחי
  const $f = v.state.selection.$from
  let cur = null
  for (let d = $f.depth; d >= 0; d--) { const n = $f.node(d); if (n.isTextblock) { cur = n.type.name === 'heading' ? 'h' + n.attrs.level : (n.attrs.style || 'body'); break } }
  document.querySelectorAll('.ribbon [data-style]').forEach(b => b.classList.toggle('on', b.dataset.style === cur))
  // גופן וגודל נוכחיים
  const marks = state.selection.empty ? (state.storedMarks || state.selection.$from.marks()) : state.selection.$from.marks()
  const fm = marks.find(m => m.type.name === 'font'), sm = marks.find(m => m.type.name === 'size')
  document.querySelectorAll('.ribbon select[data-k=font]').forEach(s => { s.value = fm ? fm.attrs.family : '' })
  document.querySelectorAll('.ribbon select[data-k=size]').forEach(s => { s.value = sm ? sm.attrs.pt : '' })
}
