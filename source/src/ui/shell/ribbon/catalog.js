import { PASTE_MENU } from '../../../commands/clipboard.js'
import { STYLE_SETS } from '../../../doc/stylesets.js'
import { PALETTES, PARA_SPACINGS } from '../../../doc/theme.js'
import { PICTURE_STYLES, PICTURE_TONES } from '../../../editor/picturestyles.js'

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
    'list_none',
    'list_from_one',
    'list_continue',
    'list_value',
    'list_bullet_new',
    'list_format_new',
    'list_levels',
    'list_indents',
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
    'text_style_new',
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
  stylesets: [...STYLE_SETS.map(s => 'style_set_' + s.id), 'style_set_save', 'style_set_reset'],
  designtheme: [
    ...PALETTES.map(p => 'theme_color_' + p.id),
    'theme_fonts',
    ...PARA_SPACINGS.map(([id]) => 'doc_spacing_' + id),
    'doc_spacing_reset'
  ],
  highlight: ['highlight_pen'],
  textfx: ['mark_textoutline', 'mark_textshadow', 'text_border', 'text_shade'],
  symbols: [
    'symbol',
    'special_chars',
    'nbsp',
    'nb_hyphen',
    'soft_hyphen',
    'en_dash',
    'em_dash',
    'ellipsis',
    'unicode_toggle'
  ],
  autotext: ['autotext', 'autotext_save', 'autotext_expand'],
  hgallery_button: ['heading_gallery'],
  leadword: ['lead_first', 'lead_more', 'lead_less', 'lead_until', 'lead_off', 'lead_design', 'body_notes'],
  applyall: ['body_notes'],
  checklead: ['lead_first', 'lead_until', 'lead_off', 'lead_design', 'body_notes'],
  checkdrop: ['dropcap', 'dropcap_2', 'dropcap_3', 'dropcap_4', 'dropcap_look'],
  checkindent: ['first_indent', 'indent2', 'hanging_indent'],
  checklast: ['last_center'],
  checkgoblet: ['ending_goblet'],
  pageshape: ['page_setup', 'columns_document', 'layout_settings'],
  shapegallery: ['tpl_regular', 'tpl_mb', 'tpl_sa', 'tpl_gemara', 'tpl_parallel'],
  template: ['tpl_regular', 'tpl_mb', 'tpl_sa', 'tpl_gemara', 'tpl_parallel'],
  objectshapes: ['shape_insert'],
  picstyles: PICTURE_STYLES.map(s => 'image_look_' + s.id).concat('image_frame'),
  piccolor: PICTURE_TONES.map(([id]) => 'image_tone_' + (id || 'none')).concat('image_adjust'),
  pagecolor: ['page_color', 'page_color_print'],
  headerlooks: ['header_edit', 'header_remove'],
  footerlooks: ['footer_edit', 'footer_remove'],
  papersize: ['page_setup'],
  tablesize: ['table_props'],
  tableoptions: ['header', 'total', 'rows', 'first', 'last', 'cols'].map(part => 'table_opt_' + part),
  tablelooks: ['table_styles'],
  tablepen: ['table_borders_dialog'],
  cellplaces: ['top', 'middle', 'bottom'].flatMap(row =>
    ['right', 'center', 'left'].map(side => `table_place_${row}_${side}`)
  ),
  bookspacing: ['book_spacing_tight', 'book_spacing_sefer', 'book_spacing_airy']
}

// פקודות שנמצאות בחץ של כפתור מפוצל (office.js)
export const splitCommands = {
  paste: [...PASTE_MENU, 'clip_history'],
  toc: ['toc_options', 'toc_update', 'toc_remove'],
  image: ['image_here'],
  image_wrap: ['image_inline', 'image_block'],
  image_crop: [
    'image_crop_1_1',
    'image_crop_3_2',
    'image_crop_4_3',
    'image_crop_16_9',
    'image_crop_2_3',
    'image_crop_3_4',
    '-',
    'image_crop_ellipse'
  ],
  change_accept: ['change_accept_all'],
  change_reject: ['change_reject_all']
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
  shape: 'צורה צורות ציור חץ מלבן עיגול',
  chart: 'גרף דיאגרמה',
  toc: 'תוכן העניינים',
  caption: 'כתובית מספור איור טבלה',
  cite: 'ציטוט מראה מקום',
  bib: 'ביבליוגרפיה מקורות',
  footnote: 'הערת שוליים הערת סיום מספור הערות',
  track: 'מעקב שינויים רוויזיה סקירה סימונים',
  change: 'מעקב שינויים קבל דחה הבא הקודם',
  word_art: 'wordart וורד ארט',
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

// Task phrases are ranked above partial matches and shared with the tool map.
const phrases = {
  clip_history: ['לוח Office', 'לוח', 'מה העתקתי', 'העתקות קודמות'],
  paste_text: ['הדבקה בלי עיצוב', 'הדבקת טקסט נקי'],
  page_setup: ['גודל עמוד', 'גודל דף', 'מידות דף', 'רוחב וגובה', 'גודל מותאם אישית'],
  note_nested: ['הערה בתוך הערה', 'ביאור בתוך ביאור', 'הערת שוליים בתוך הערת שוליים', 'הערה פנימית', 'הערה מקוננת'],
  link_remove: ['מחיקת קישור', 'מחק קישור', 'הסר קישור', 'ביטול קישור', 'מחיקת היפר קישור', 'הסרת לינק'],
  comment_add: ['הערת מגיה', 'הוספת הערת מגיה', 'הערת ביקורת', 'תגובה חדשה'],
  back_to_anchor: ['חזרה לטקסט', 'חזרה לגוף', 'חזרה מהערה', 'חזרה למקום הביאור'],
  columns_document: ['טורים לכל החיבור', 'טורים לכל המסמך'],
  columns_align: ['איזון טורים', 'השוואת גובה טורים'],
  lead_first: ['דיבור המתחיל', 'הדגשת מילה ראשונה', 'הדגשת מילים ראשונות', 'מילה פותחת'],
  lead_more: ['דיבור המתחיל מילה נוספת', 'הדגשת מילים ראשונות'],
  lead_until: ['דיבור המתחיל עד הנקודה'],
  auto_dibur: ['דיבור המתחיל אוטומטי'],
  symbol: ['תו מיוחד', 'סימן', 'יוניקוד', 'אותיות יווניות', 'מטבע', 'שקל', 'אירו', 'חצים', 'שברים'],
  autocorrect: ['החלפה אוטומטית', 'תיקון שגיאות', 'עיצוב אוטומטי', 'קיצורי טקסט'],
  autotext: ['טקסט אוטומטי', 'חלקים מהירים', 'אבני בניין', 'קטעים קבועים'],
  overtype: ['החלפה', 'דריסה', 'Insert'],
  image_rotate_right: ['סיבוב תמונה', 'סובב תמונה'],
  image_compress: ['הקטנת הקובץ', 'כיווץ תמונות'],
  image_adjust: ['תמונה בשחור לבן', 'בהירות', 'ניגודיות'],
  image_size: ['שינוי גודל תמונה', 'רוחב תמונה בסנטימטרים'],
  page_borders: ['מסגרת לעמוד', 'מסגרת סביב הדף', 'גבול עמוד'],
  page_color: ['רקע לדף', 'רקע צבעוני'],
  watermark_custom: ['חותמת על הדף', 'כיתוב ברקע', 'תמונה ברקע הדף'],
  line_numbers_cont: ['מספור שורות'],
  style_update: ['עדכן סגנון כך שיתאים לבחירה', 'שינוי סגנון לפי הפסקה'],
  format_reveal: ['בודק הסגנונות', 'גלה עיצוב', 'מאיפה העיצוב'],
  styles_organizer: ['מארגן', 'ייבוא סגנונות', 'סגנונות ממסמך אחר'],
  select_similar: ['טקסט עם עיצוב דומה', 'בחירה לפי עיצוב'],
  select_objects: ['חלונית בחירה', 'בחירת אובייקטים', 'כל התמונות'],
  design_default: ['ברירת מחדל למסמכים חדשים', 'גופן ברירת מחדל'],
  theme_fonts: ['ערכת גופנים'],
  orient_landscape: ['דף לרוחב', 'עמוד שוכב'],
  standard_page: ['שולי העמוד', 'שוליים מותאמים'],
  pagenum_format: ['מספור עמודים', 'להתחיל ממספר', 'מספרים רומיים', 'דף ועמוד'],
  page_field: ['שדה מספר עמוד'],
  header_footer: ['כותרת רצה', 'לוגו בכותרת', 'תאריך בכותרת'],
  cols_2: ['2 טורים', 'שתי עמודות'],
  cols_3: ['3 טורים', 'שלוש עמודות']
}
export const taskPhrases = id => phrases[id] || []
export const taskLabel = id => (id === 'comment_add' ? 'הערת מגיה' : '')
export function systemPhrases(role) {
  if (role === 'foot') return ['הערת שוליים', 'הערות שוליים', 'הוספת הערת שוליים']
  if (role === 'end') return ['הערת סיום', 'הערות סיום', 'הוספת הערת סיום']
  return []
}

// Never guess a destructive action from a fuzzy match. Direct matches by
// name, shortcut or explicit task phrase (including link removal) still work.
export const destructive = id => /(^|_)(delete|delrow|delcol|remove|clear|reset)(_|$)/.test(id)
