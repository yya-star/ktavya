// A widget can expose multiple existing commands and non-command controls.
// Include only actions that can actually be reached inside that widget.
export const widgetCommands = {
  paragraphActions: [
    'list_num',
    'list_bullet',
    'list_heb',
    'list_hebg',
    'list_alpha',
    'list_heb_paren',
    'list_sink',
    'list_lift',
    'list_restart',
    'para_shade',
    'para_shade_clear'
  ],
  lh: [
    'ls_1',
    'ls_1_15',
    'ls_1_5',
    'ls_2',
    'ls_2_5',
    'ls_3',
    'ls_style',
    'space_before',
    'space_after',
    'space_none',
    'ls_options'
  ],
  styles: [
    'style_new',
    'style_manager',
    'style_body',
    'h1',
    'h2',
    'h3',
    'h4',
    'style_seif',
    'style_source',
    'style_summary',
    'styles_pane'
  ],
  template: ['tpl_regular', 'tpl_mb', 'tpl_sa', 'tpl_gemara', 'tpl_parallel'],
  bookspacing: ['book_spacing_tight', 'book_spacing_sefer', 'book_spacing_airy']
}

const aliases = {
  cols: 'טור טורים עמודה עמודות שתי עמודות',
  columns: 'טורים עמודות חלוקת פסקה מקטע',
  indent: 'כניסה כניסות הזחה הזחות שוליים',
  para: 'פיסקה פסקה פסקאות מאפיינים',
  note: 'ביאור ביאורים הערות שוליים הערת שוליים הערות סיום',
  ls_: 'מרווח רווח ריווח שורות',
  lh_: 'מרווח ריווח שורות',
  space: 'רווח מרווח לפני אחרי פסקה',
  mark_: 'גופן כתב תווים עיצוב',
  table: 'טבלה טבלאות תא תאים שורה עמודה',
  image: 'תמונה תמונות איור צילום',
  style: 'סגנון סגנונות עיצוב',
  header: 'כותרת רצה עליונה תחתונה מספור',
  page: 'עמוד דף פריסה'
}
export function searchAliases(id) {
  return Object.entries(aliases)
    .filter(([key]) => id.startsWith(key))
    .map(([, terms]) => terms)
    .join(' ')
}
export const searchText = value =>
  String(value ?? '')
    .normalize('NFKC')
    .replace(/[\u0591-\u05c7]/g, '')
    .replace(/["׳״']/g, '')
    .toLowerCase()
    .trim()
