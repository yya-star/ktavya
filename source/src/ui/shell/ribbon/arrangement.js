// Presentation only. Keep every historical group and menu ID, including custom
// positions, so switching the arrangement never rewrites user customizations.
/** @param {any} prefs */
export const modernArrangement = prefs => prefs.ribbonArrangement === 'studio'

const order = [
  'file',
  'home',
  'insert',
  'page',
  'torah',
  'headings',
  'references',
  'notes',
  'review',
  'view',
  'leaflet'
]
const groupNames = {
  h_clip: 'לוח',
  h_cols: 'טורים לפסקה',
  h_edit: 'עריכה וחיפוש',
  i_obj: 'טבלה ותמונה',
  i_tbl: 'עיצוב טבלה',
  i_tlay: 'פריסת טבלה',
  i_img: 'עריכת תמונה',
  i_struct: 'מעברים ותווים',
  l_orientation: 'הגדרת עמוד',
  l_spacing: 'כניסות ורווחים',
  l_sections: 'מקטעים וטורי חיבור',
  l_header: 'כותרות רצות ומספור',
  t_para: 'פסקה תורנית',
  hd_lv: 'רמות כותרת',
  hd_num: 'מספור כותרות',
  l_tpl: 'תבניות ספר',
  l_more: 'מדורים והפקה',
  n_add: 'הוספת ביאור',
  n_nav: 'ניווט וחזרה',
  n_cfg: 'מערכות ועיצוב',
  v_mode: 'סביבת עבודה',
  v_writelayout: 'פריסת כתיבה',
  v_ui: 'חלוניות צד'
}
const placement = { l_tpl: 'torah', l_page: 'torah', l_press: 'torah', p_flow: 'torah', l_more: 'torah' }
const tabNames = { torah: 'עיצוב ספר' }
const priorities = {
  home: ['h_font', 'h_para', 'h_notes', 'h_style', 'h_indent', 'h_clip', 'h_cols', 'h_edit', 'h_lists', 'h_format'],
  insert: ['i_obj', 'i_struct', 'i_refs', 'i_pages', 'i_tbl', 'i_tlay', 'i_img'],
  page: ['l_orientation', 'l_spacing', 'l_sections', 'l_cols'],
  torah: [
    't_para',
    'l_tpl',
    't_lead',
    'hd_lv',
    't_seif',
    'l_more',
    't_chars',
    't_letters',
    'hd_num',
    'hd_gal',
    'p_flow',
    'l_press',
    't_br',
    't_txt'
  ],
  notes: ['n_add', 'n_nav', 'n_cfg', 'n_desk', 'n_move', 'n_edit'],
  references: ['ref_contents', 'ref_cross', 'ref_notes', 'ref_index', 'ref_sources'],
  review: ['r_cmt', 'r_author', 'r_find', 'r_info']
}

/** @param {any[]} tabs @param {any} prefs @param {any} custom */
export function arrangedTabs(tabs, prefs, custom) {
  if (!modernArrangement(prefs)) return tabs
  const result = tabs.map(t => ({
    ...t,
    name: custom.tabs[t.id]?.name || tabNames[t.id] || t.name,
    groups: t.groups.map(g => ({ ...g }))
  }))
  const find = id => result.find(t => t.id === id)
  const hasPersonalOrder = id => (prefs.ribbon.order?.[id] || []).length > 0
  // Preserve an explicitly named/hidden heading tab, or a customized placement
  // within it. Otherwise fold its three original groups into Book Design.
  const heading = find('headings')
  const keepHeadings =
    !!custom.tabs.headings ||
    !!custom.tabOrder?.includes('headings') ||
    hasPersonalOrder('headings') ||
    heading?.groups.some(g => !!custom.groups[g.id]?.tab || g.user)
  if (heading && !keepHeadings && !find('torah')?.hidden) {
    for (const g of heading.groups) placementFor(g, 'torah', heading)
    if (!heading.groups.length) result.splice(result.indexOf(heading), 1)
  }
  function placementFor(group, targetId, from) {
    const target = find(targetId)
    if (
      !target ||
      target.hidden ||
      from.hidden ||
      custom.groups[group.id]?.tab ||
      hasPersonalOrder(from.id) ||
      hasPersonalOrder(targetId)
    )
      return
    from.groups = from.groups.filter(g => g.id !== group.id)
    target.groups.push(group)
  }
  for (const [gid, target] of Object.entries(placement)) {
    const from = result.find(t => t.groups.some(g => g.id === gid))
    const group = from?.groups.find(g => g.id === gid)
    if (group && from.id === 'layout') placementFor(group, target, from)
  }
  // בסדר החדש מה שנשאר ב"עימוד ספר" עבר ל"עיצוב ספר"; לשונית ריקה לא מוצגת
  const bookLayout = find('layout')
  if (bookLayout && !bookLayout.groups.length) result.splice(result.indexOf(bookLayout), 1)
  for (const t of result) {
    const ranking = priorities[t.id] || []
    const rank = id => {
      const n = ranking.indexOf(id)
      return n < 0 ? 100 : n + 1
    }
    for (const g of t.groups) {
      if (g.user) continue
      if (!custom.groups[g.id]?.name) g.name = groupNames[g.id] || g.name
      if (ranking.includes(g.id)) {
        g.displayOrder = rank(g.id)
        g.compactPriority = rank(g.id)
      }
    }
    if (!hasPersonalOrder(t.id)) t.groups.sort((a, b) => (a.displayOrder ?? 100) - (b.displayOrder ?? 100))
  }
  if (custom.tabOrder?.length) return result
  const rankTab = id => (order.includes(id) ? order.indexOf(id) : order.length)
  return result.sort((a, b) => rankTab(a.id) - rankTab(b.id))
}
