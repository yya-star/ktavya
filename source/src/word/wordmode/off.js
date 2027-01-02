// @ts-check
// הפקודות שחסומות במסמך Word פתוח, והסיבה לכל קבוצה. הסיבה מוצגת למשתמש, וההסבר המלא ב־docs/word-off.md.
// פקודה שיש לה מקבילה מדויקת ב־Word אינה כאן: היא כותבת לקובץ את מה ש־Word כותב.
import { BOOK_SPACING } from '../../doc/model.js'
import { RULE_STYLES, SIDE_PLACES } from '../../doc/notelook.js'
import { STYLE_SETS } from '../../doc/stylesets.js'
import { PALETTES, PARA_SPACINGS } from '../../doc/theme.js'

const ids = (/** @type {string} */ text) => text.trim().split(/\s+/)

/** @type {[string, string[]][]} */
const GROUPS = [
  [
    'זו תצוגה של העימוד התורני. במסמך Word עובדים ב"עמודים" או ב"עמודי Word".',
    ids('view_onpage view_pages view_split view_notes pages_panel zoom_many write_flow pw_titles')
  ],
  [
    'זה חלק מהעימוד התורני, שאין לו מקום בקובץ Word. אחרי "המרה לחיבור רושם" הכול זמין.',
    [
      ...['regular', 'mb', 'sa', 'gemara', 'parallel'].map(id => 'tpl_' + id),
      ...Object.keys(BOOK_SPACING).map(id => 'book_spacing_' + id),
      ...SIDE_PLACES.map(([id]) => 'side_place_' + id),
      ...ids('layout_settings layout_trial side_style side_heading style_to_side chapter_tpl fill_page'),
      ...ids('just_ladder loose_map proof_review print_book_pages print_press systems_settings notes_form'),
      ...ids('pl_lock pl_unlock pl_nudge pl_unnudge pl_tighter pl_looser pl_track0 pl_fit_less pl_fit_more'),
      ...ids('pl_clear pl_clear_all')
    ]
  ],
  ['הקו שמעל ההערות הוא של הקובץ, ונשמר כמו שהוא.', ['rule_style', ...RULE_STYLES.map(([id]) => 'pw_sep_' + id)]],
  [
    'העיצוב התורני הזה מחושב בעימוד של רושם, ואין לו מקבילה ב־Word. אחרי "המרה לחיבור רושם" הוא זמין.',
    ids(
      'heading_gallery indent2 last_center lead_more lead_less lead_until lead_first lead_off auto_dibur letter_big ' +
        'letter_small letter_hang dropcap_look ending_goblet seif_numbering seif_skip brackets ' +
        'mark_inline_note style_by_word'
    )
  ],
  [
    'דף השער של רושם בנוי ממסגרות ומעיטורים שאין להם מקום בקובץ Word. אחרי "המרה לחיבור רושם" הוא זמין.',
    ids(
      'title_gallery title_page title_page_plain title_page_frame title_page_gate title_page_full title_page_blank ' +
        'title_page_dedication title_page_memorial title_page_section cover_remove'
    )
  ],
  [
    'זה סגנון של רושם, והסגנונות במסמך Word הם של הקובץ. בוחרים אותם בגלריית הסגנונות.',
    ids('style_body style_dibur style_seif style_source style_summary mark_dibur mark_source mark_quote mark_rashi')
  ],
  [
    'הסגנונות, הצבעים והגופנים של המסמך כולו הם של הקובץ. סגנון אחד אפשר לשנות בניהול הסגנונות.',
    [
      ...STYLE_SETS.map(s => 'style_set_' + s.id),
      ...PALETTES.map(p => 'theme_color_' + p.id),
      ...PARA_SPACINGS.map(([id]) => 'doc_spacing_' + id),
      ...ids('style_set_save style_set_reset theme_fonts doc_spacing_reset design_default')
    ]
  ],
  [
    'ב־Word הטורים הם של מקטע ולא של פסקה. אפשר לקבוע אותם בפריסה › טורים ומקטעים.',
    ids('cols_1 cols_2 cols_3 cols_inherit')
  ],
  ['זו הדגשה של רושם. ריווח בין האותיות קובעים בחלון הגופן › מתקדם.', ['mark_spaced']],
  ['ב־Word לכל פסקה יש כיוון קבוע. בוחרים ימין לשמאל או שמאל לימין.', ['dir_auto']],
  ['ב־Word אין הערה בתוך הערה.', ['note_nested']],
  ['הסימון הזה הוא של רושם. במסמך Word אפשר להוסיף הערת מגיה.', ['query']],
  ['רשימת המקורות נבנית מהמקורות של חיבור רושם.', ['bib_insert']],
  ['המסמך הזה כבר בפורמט של Word. לעותק שלו בוחרים "שמירה בשם".', ['export_docx']],
  ['הסיסמה של רושם נשמרת רק בקובץ ‎.ktav.', ['doc_password']],
  [
    'מספר בצד אחר בכל עמוד דורש כותרת נפרדת לעמודים הזוגיים. אפשר לקבוע מספר במרכז, או לערוך את הכותרת.',
    ids('pagenum_top_outer pagenum_bottom_outer pagenum_bottom_inner')
  ],
  ['הכותרת הרשומה בתוך קובץ Word אינה שם הקובץ, והשדה היה מציג ב־Word דבר אחר.', ['field_title']],
  ['ב־Word התאריך העברי תלוי בשפה ובהגדרות של המחשב, ולכן אי אפשר לדעת מה יוצג.', ['field_hdate']]
]

/** הסיבה לכל פקודה חסומה @type {Map<string, string>} */
export const WORD_OFF_WHY = new Map(GROUPS.flatMap(([why, list]) => list.map(id => [id, why])))
export const WORD_OFF = new Set(WORD_OFF_WHY.keys())
