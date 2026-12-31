// Presentation only. Keep every historical group and menu ID, including custom
// positions, so switching the arrangement never rewrites user customizations.
import { officeRibbon, familiarPlaces, placesOn, placeName, PLACE_ORDER } from './places.js'
import { GROUP_ORDER, KEEP_OPEN, TAB_NAMES, TAB_ORDER } from './familiar.js'
import { TABLE_ORDER } from './tablegroups.js'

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
  review: ['r_proof', 'r_cmt', 'r_author', 'r_find', 'r_info']
}

// Default task order. An explicit studio layout keeps its own grouping.
// Historical identifiers stay unchanged, including the original menu tokens.
const taskOrder = [
  'file',
  'home',
  'insert',
  'torah',
  'headings',
  'notes',
  'page',
  'layout',
  'references',
  'review',
  'view',
  'leaflet'
]
const taskGroups = {
  ...priorities,
  home: ['h_font', 'h_para', 'h_indent', 'h_style', 'h_edit', 'h_notes', 'h_clip', 'h_lists', 'h_format'],
  insert: [
    'i_pages',
    'i_obj',
    'i_pics',
    'i_refs',
    'l_header',
    'i_cmt',
    'i_struct',
    'i_sym',
    'i_tbl',
    'i_tlay',
    'i_img'
  ],
  torah: ['hd_lv', 't_seif', 't_lead', 't_br', 'hd_num', 'hd_gal', 't_para', 't_chars', 't_letters', 't_txt'],
  page: ['l_orientation', 'l_sections', 'l_cols', 'l_spacing'],
  layout: ['l_tpl', 'l_more', 'l_page', 'p_flow', 'l_press'],
  references: ['ref_contents', 'ref_cross', 'ref_index', 'ref_sources', 'ref_fig', 'ref_notes']
}
const officeGroups = {
  home: ['h_clip', 'h_font', 'h_para', 'h_style', 'h_edit', 'h_torah'],
  insert: ['i_pages', 'i_obj', 'i_pics', 'i_refs', 'i_cmt', 'l_header', 'i_struct', 'i_sym', ...TABLE_ORDER, 'i_img'],
  page: ['l_orientation', 'l_sections', 'l_cols', 'l_spacing'],
  references: ['ref_contents', 'ref_notes', 'ref_sources', 'ref_fig', 'ref_index', 'ref_cross'],
  review: ['r_proof', 'r_cmt', 'r_track', 'r_changes', 'r_compare', 'r_author', 'r_find', 'r_info'],
  view: ['v_mode', 'v_writelayout', 'v_ui', 'v_zoom', 'v_navigation', 'v_more']
}
const homePriority = ['h_font', 'h_para', 'h_torah', 'h_clip', 'h_edit', 'h_style']

const taskNames = {
  ...groupNames,
  i_obj: 'טבלאות',
  i_pics: 'תמונות',
  i_cmt: 'הערות מגיה',
  i_pages: 'דפים ושערים',
  n_nav: 'ביאור פנימי וניווט',
  l_sections: 'טורים ומקטעים',
  l_tpl: 'תבנית עימוד',
  l_more: 'מדורים והגדרות'
}

// Expose the actual link command next to its counterpart. If the user has
// edited either container, their placement wins. Never mutate the source menu.
function directLink(group, custom) {
  if (group.id !== 'i_refs' || custom.groups[group.id]?.items) return
  const original = group.items.find(i => i.mid === 'i_refs/מפתח')
  if (!original || custom.menus[original.mid] || !original.items.includes('link_remove')) return
  const items = original.items.filter(id => id !== 'link_remove')
  if (items.at(-1) === '-') items.pop()
  group.items = group.items.flatMap(i =>
    i === original ? [{ ...i, items }] : i === 'link:big' ? [i, 'link_remove:lbl'] : [i]
  )
}

/** @param {any[]} tabs @param {any} prefs @param {any} custom */
export function arrangedTabs(tabs, prefs, custom) {
  const navigation = prefs.uxNavigation !== false
  const tasks = navigation && !modernArrangement(prefs)
  if (!navigation && !modernArrangement(prefs)) return tabs
  const known = familiarPlaces(prefs)
  const office = officeRibbon(prefs)
  const names = known ? TAB_NAMES : tasks ? { torah: 'מבנה ועיצוב' } : tabNames
  const result = tabs.map(t => ({
    ...t,
    name: custom.tabs[t.id]?.name || names[t.id] || t.name,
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
  for (const [gid, target] of Object.entries(tasks ? {} : placement)) {
    const from = result.find(t => t.groups.some(g => g.id === gid))
    const group = from?.groups.find(g => g.id === gid)
    if (group && from.id === 'layout') placementFor(group, target, from)
  }
  // בסדר החדש מה שנשאר ב"עימוד ספר" עבר ל"עיצוב ספר"; לשונית ריקה לא מוצגת
  const bookLayout = find('layout')
  if (!tasks && bookLayout && !bookLayout.groups.length) result.splice(result.indexOf(bookLayout), 1)
  for (const t of result) {
    const ranking =
      (office && officeGroups[t.id]) ||
      (known && GROUP_ORDER[t.id]) ||
      (tasks && placesOn(prefs) && PLACE_ORDER[t.id]) ||
      (tasks ? taskGroups : priorities)[t.id] ||
      []
    const rank = id => {
      const n = ranking.indexOf(id)
      return n < 0 ? 100 : n + 1
    }
    for (const g of t.groups) {
      if (g.user) continue
      if (navigation) directLink(g, custom)
      if (!custom.groups[g.id]?.name)
        g.name = (placesOn(prefs) && placeName(g.id, prefs)) || (navigation ? taskNames : groupNames)[g.id] || g.name
      if (ranking.includes(g.id)) {
        g.displayOrder = rank(g.id)
        const keep = office && t.id === 'home' ? homePriority : known && KEEP_OPEN[t.id]
        g.compactPriority = keep ? keep.indexOf(g.id) + 1 : rank(g.id)
      }
    }
    if (!hasPersonalOrder(t.id)) t.groups.sort((a, b) => (a.displayOrder ?? 100) - (b.displayOrder ?? 100))
  }
  if (custom.tabOrder?.length) return result
  const sequence = known ? TAB_ORDER : tasks ? taskOrder : order
  const rankTab = id => (sequence.includes(id) ? sequence.indexOf(id) : sequence.length)
  return result.sort((a, b) => rankTab(a.id) - rankTab(b.id))
}
