// הסידור הקבוע של הסרגל (visualPlaces): לכל פקודה מקום אחד, קבוצות קטנות מאוחדות ושם גלוי לכפתורים לא מוכרים.
// ההגדרה המקורית (tabs.js) נשארת כמו שהיא: המתג מחזיר אליה, וקבוצה או תפריט שהמשתמש ערך נשמרים אצלו.
import { RIBBON } from './tabs.js'

// הסדר הקודם והסטודיו שומרים על החלוקה שלהם
/** @param {any} prefs */
export const placesOn = prefs =>
  prefs.visualPlaces !== false && prefs.uxNavigation !== false && prefs.ribbonArrangement !== 'studio'

const M = (menu, icon, items, mid) => ({ menu, icon, items, big: false, named: true, mid })

// קבוצה → השם והפריטים שלה בסידור הקבוע
const GROUPS = {
  f_proof: { items: ['print_ready:big', 'print_press:big', 'preflight:lbl', 'proof_review:lbl'] },
  h_font: {
    items: [
      '@font',
      '@size',
      'font_grow',
      'font_shrink',
      '|',
      'mark_bold',
      'mark_italic',
      'mark_underline',
      'mark_strike',
      'mark_sub',
      'mark_sup',
      '|',
      '@color',
      '@highlight',
      'font_dialog',
      { menu: 'רישיות', icon: 'Aa', items: ['case_upper', 'case_lower', 'case_swap'], big: false },
      M(
        'ניקוי והעתקת עיצוב',
        '',
        ['clear_format', 'clear_local', '-', 'format_copy', 'format_paste', '-', 'mark_hidden'],
        'h_font/עוד'
      )
    ]
  },
  h_para: { without: ['selection_properties'] },
  h_indent: {
    items: ['indent_less', 'indent_more', 'indent_none', '|', 'first_indent', 'hanging_indent', 'indent2']
  },
  h_style: { items: ['@styles'] },
  h_format: { items: ['format_by_type:lbl', 'fixed_format:lbl'] },

  i_obj: { name: 'טבלאות ותמונות' },
  i_refs: { items: ['link:big', 'link_remove:lbl'] },
  i_struct: { name: 'תווים ומפרידים' },
  ref_cross: { items: ['xref:big', 'bookmarks:lbl'] },

  hd_lv: { name: 'כותרות', items: ['h1:lbl', 'h2:lbl', 'h3:lbl', 'h4:lbl', 'style_body:lbl', 'heading_nonum:lbl'] },
  t_seif: { items: ['seif_numbering:lbl', 'seif_skip:lbl'] },
  t_para: {
    name: 'פסקה ואותיות',
    items: [
      'indent2:lbl',
      'last_center:lbl',
      'first_indent:lbl',
      'hanging_indent:lbl',
      'indent_more:lbl',
      'indent_less:lbl',
      'ending_goblet:lbl',
      M('אות פתיחה', 'א̲', ['dropcap', '-', 'dropcap_2', 'dropcap_3', 'dropcap_4'], 't_para/אות פתיחה')
    ]
  },
  t_lead: {
    name: 'הדגשת מילים ראשונות',
    items: [
      'lead_first:lbl',
      'lead_more:lbl',
      'lead_less:lbl',
      'lead_until:lbl',
      'lead_off:lbl',
      M('עוד', '', ['auto_dibur', '-', 'style_dibur', 'mark_dibur', '-', 'dibur_help'], 't_lead/דיבור המתחיל')
    ]
  },
  t_chars: {
    name: 'סימון טקסט',
    items: ['mark_source:lbl', 'mark_quote:lbl', 'mark_spaced:lbl', 'mark_rashi:lbl', 'mark_inline_note:lbl']
  },
  t_br: { items: ['brackets:lbl', 'style_by_word:lbl'] },
  t_txt: { items: ['text_tools:lbl'] },
  t_letters: {
    items: [
      M(
        'אותיות',
        '<b>א</b>',
        ['letter_big', 'letter_small', 'letter_hang', 'letter_normal', '-', 'nun_inverted'],
        't_letters/אותיות'
      )
    ]
  },

  l_spacing: { items: ['@measureGroup', 'para_dialog:lbl', 'para_measure_reset:lbl'] },
  l_press: { name: 'התאמה והכנה לדפוס' },
  l_more: { small: ['body_notes'] },
  p_flow: { small: ['pl_break', 'pl_lock'] },

  n_nav: {
    items: [
      'note_prev:lbl',
      'note_next:lbl',
      'back_to_anchor:lbl',
      'note_nested:lbl',
      'note_close:lbl',
      M('באותה מערכת', '', ['note_prev_same', 'note_next_same'], 'n_nav/לפי מערכת')
    ]
  },
  n_edit: { without: ['write_pages'] },

  r_info: { items: ['word_count:lbl', 'check_page_objects:lbl', 'extensions:lbl', 'plugins:lbl'] },

  v_navigation: { rename: { 'v_zoom/עמודים': 'מעבר בין עמודים' } },
  v_more: {
    items: ['@density', '@theme', M('עזרה', '?', ['help', 'whats_new', 'tour', '-', 'error_report'], 'v_more/עזרה')]
  }
}

// קבוצה שמתפרקת → הקבוצה שמקבלת אותה, והפריטים שלה שם. בלי יעד: כל הפקודות שלה כבר במקומן הקבוע
const MERGED = {
  hd_num: ['hd_lv', ['@hnum_button']],
  hd_gal: ['hd_lv', ['@hgallery_button']],
  t_letters: ['t_para'],
  t_br: ['t_chars'],
  t_txt: ['t_chars'],
  i_pics: ['i_obj'],
  i_sym: ['i_struct'],
  n_move: ['n_desk'],
  ref_notes: [],
  r_find: [],
  i_cmt: []
}

const idOf = item => (typeof item === 'string' ? item.split(':')[0] : '')
const midOf = (group, item) => item.mid || group.id + '/' + item.menu
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i])

// הקבוצות שהמשתמש שינה, הזיז או הסתיר – לא מתפרקות
function personal(gid, prefs) {
  const own = prefs.ribbonCustom?.groups?.[gid]
  const edited = own?.items && !(Array.isArray(own.base) && same(own.items, own.base))
  return !!(own?.tab || own?.name || edited) || !!prefs.ribbon?.hidden?.includes(gid)
}

function rebuild(group, menus) {
  const spec = GROUPS[group.id]
  let items = spec?.items || group.items
  if (spec?.without) items = items.filter(item => !spec.without.includes(idOf(item)))
  if (spec?.small) items = items.map(item => (spec.small.includes(idOf(item)) ? idOf(item) + ':lbl' : item))
  if (spec?.rename)
    items = items.map(item =>
      typeof item === 'object' && spec.rename[midOf(group, item)]
        ? { ...item, menu: spec.rename[midOf(group, item)], mid: midOf(group, item) }
        : item
    )
  // תפריט שהמשתמש ערך נשאר בקבוצה גם כשהסידור הקבוע מוותר עליו
  const kept = group.items.filter(
    item =>
      typeof item === 'object' &&
      menus[midOf(group, item)] &&
      !items.some(x => typeof x === 'object' && midOf(group, x) === midOf(group, item))
  )
  const inKept = new Set(kept.flatMap(item => menus[midOf(group, item)].items || item.items))
  return {
    ...group,
    name: spec?.name || group.name,
    items: [...items.filter(item => !inKept.has(idOf(item))), ...kept]
  }
}

function arrange(prefs) {
  const menus = prefs.ribbonCustom?.menus || {}
  const moved = Object.keys(MERGED).filter(gid => !personal(gid, prefs))
  const extra = {}
  for (const tab of RIBBON)
    for (const group of tab.groups) {
      const [into, items] = (moved.includes(group.id) && MERGED[group.id]) || []
      if (!into) continue
      const own = (items || rebuild(group, menus).items).map(item =>
        typeof item === 'object' ? { ...item, mid: midOf(group, item) } : item
      )
      ;(extra[into] ||= []).push(...own)
    }
  return RIBBON.map(tab => ({
    ...tab,
    groups: tab.groups
      .filter(group => !moved.includes(group.id))
      .map(group => {
        const next = rebuild(group, menus)
        return { ...next, items: [...next.items, ...(extra[group.id] || [])] }
      })
  }))
}

let memo = { key: '', tabs: RIBBON }
/** הגדרת הסרגל שממנה מחשבים את מה שמוצג; אותו אובייקט כל עוד ההעדפות שמשפיעות עליה לא השתנו.
 * @param {any} prefs */
export function ribbonSource(prefs) {
  if (!placesOn(prefs)) return RIBBON
  const key = JSON.stringify([
    Object.keys(MERGED).filter(gid => personal(gid, prefs)),
    Object.keys(prefs.ribbonCustom?.menus || {})
  ])
  if (memo.key !== key) memo = { key, tabs: arrange(prefs) }
  return memo.tabs
}

// שמות קצרים לכפתורים שהשם שלהם גלוי בסידור הקבוע
const LABELS = {
  seif_numbering: 'מספור סעיפים',
  seif_skip: 'בלי מספר',
  h1: 'ראשית',
  h2: 'משנה',
  h3: 'סעיף',
  h4: 'קטנה',
  first_indent: 'הזחת שורה ראשונה',
  indent2: 'הזחת שורה שנייה',
  hanging_indent: 'הזחה תלויה',
  ending_goblet: 'כוס הפוכה',
  mark_spaced: 'במרווח',
  mark_rashi: 'כתב רש״י',
  mark_inline_note: 'ביאור משולב',
  brackets: 'סוגריים',
  style_by_word: 'לפי מילה',
  note_close: 'חזרה לטקסט',
  note_delete: 'מחיקה',
  orphans: 'מנותקים',
  transfer: 'למערכת אחרת',
  marker_back: 'הציון אחורה',
  marker_fwd: 'הציון קדימה',
  para_measure_reset: 'איפוס מידות',
  layout_wizard: 'יוצר תבניות',
  layout_save_mine: 'שמירה כתבנית',
  fit_n_pages: 'מספר עמודים',
  just_ladder: 'סולם יישור',
  loose_map: 'שורות מרווחות',
  toc_options: 'אפשרויות',
  bookmarks: 'סימניות',
  comment_delete: 'מחיקת הערה',
  check_page_objects: 'בדיקת דף',
  write_flow: 'תצוגה רציפה',
  pages_panel: 'חלונית העימוד'
}
export const placeLabel = id => LABELS[id] || ''

// שמות הקבוצות שגוברים על שמות הסידור הרגיל (arrangement.js)
export const placeName = gid => GROUPS[gid]?.name || ''

// סדר הקבוצות, ומי נשארת פתוחה אחרונה כשהחלון צר
export const PLACE_ORDER = { torah: ['t_para', 't_lead', 't_chars', 't_seif', 'hd_lv'] }
