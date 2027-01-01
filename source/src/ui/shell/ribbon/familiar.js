// הסידור המוכר (familiarUi): הלשוניות, "בית" ו"הפניות" כמו ב־Word, והכלים שמיוחדים לרושם בשלוש לשוניות משלהם.
// נבנה על הסידור הקבוע (places.js): אותם מזהים של קבוצות ותפריטים, כך שעריכה אישית נשמרת בכל הסידורים.
import { TORANI_ICONS } from './toraniicons.js'
import { TRACK_ICONS } from '../../trackicons.js'
import { TABLE_GROUPS, TABLE_LAYOUT } from './tablegroups.js'
import { NOTE_NUMBERS } from './tabs.js'

const M = (menu, icon, items, mid) => ({ menu, icon, items, big: false, named: true, mid })

// הלשוניות שאין ב־Word: בצבע משלהן, אחרי כל השאר
export const OWN_TABS = ['notes', 'torah', 'layout']
export const TAB_ORDER = [
  'file',
  'home',
  'insert',
  'design',
  'page',
  'references',
  'review',
  'view',
  'help',
  ...OWN_TABS,
  'leaflet'
]
export const TAB_NAMES = { notes: 'הערות', torah: 'עיצוב תורני', layout: 'עימוד הספר' }

export const GROUPS = {
  ...TABLE_GROUPS,
  h_clip: { items: ['paste:big', 'cut:lbl', 'copy:lbl', 'format_painter:lbl'] },
  // חלון הגופן נפתח מהחץ שבפינת הקבוצה, כמו ב־Word, וגם מהתפריט
  h_font: {
    items: [
      '@font',
      '@size',
      'font_grow',
      'font_shrink',
      {
        menu: 'רישיות',
        icon: 'Aa',
        items: ['case_sentence', 'case_lower', 'case_upper', 'case_title', 'case_swap', '-', 'case_cycle'],
        big: false,
        short: true
      },
      'clear_format',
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
      '@textfx',
      '|',
      'fixed_format:lbl',
      M(
        'עוד',
        '',
        [
          'clear_chars',
          'clear_local',
          '-',
          'format_copy',
          'format_paste',
          'repeat_last',
          'format_by_type',
          '-',
          'underline_double',
          'caps_small',
          'caps_all',
          'mark_hidden',
          'font_dialog'
        ],
        'h_font/עוד'
      )
    ]
  },
  h_para: {
    items: [
      '@paragraphActions',
      'indent_less',
      'indent_more',
      'sort_blocks',
      'show_marks',
      'align_right',
      'align_center',
      'align_left',
      'align_justify',
      '|',
      'dir_rtl',
      'dir_ltr',
      '@lh',
      {
        menu: 'גבולות',
        icon: 'fl:border_all',
        short: true,
        items: [
          'para_border_bottom',
          'para_border_top',
          'para_border_right',
          'para_border_left',
          '-',
          'para_border_none',
          'para_border_box',
          'para_border_topbottom',
          'para_border_between',
          '-',
          'borders_dialog'
        ],
        big: false
      },
      M(
        'עוד',
        '',
        [
          'indent_none',
          '-',
          'keep_next',
          'pl_keep',
          'pl_break',
          '-',
          'dir_auto',
          '-',
          'move_up',
          'move_down',
          '-',
          'tabs_dialog',
          'para_dialog'
        ],
        'h_para/עוד'
      )
    ]
  },
  h_edit: {
    name: 'עריכה',
    items: [
      'find:lbl',
      'replace:lbl',
      {
        menu: 'בחירה',
        icon: 'fl:cursor',
        items: ['select_all', 'select_style', 'select_similar', '-', 'select_objects'],
        big: false,
        named: true
      }
    ]
  },
  v_more: { items: ['@density', '@theme'] },
  i_obj: { name: 'טבלאות' },
  i_pics: { name: 'איורים' },
  n_add: { name: 'הוספה', items: ['@addnote', '@notetype', 'note_nested:lbl'] },
  n_nav: {
    name: 'מעבר',
    items: [
      'note_prev:lbl',
      'note_next:lbl',
      'note_close:lbl',
      'back_to_anchor:lbl',
      {
        menu: 'לפי סוג',
        icon: '',
        items: ['note_prev_same', 'note_next_same'],
        big: false,
        named: true,
        mid: 'n_nav/לפי מערכת'
      }
    ]
  },
  n_cfg: { name: 'סוגים ועיצוב' },
  n_desk: { name: 'ניהול' },
  n_edit: { name: 'צורת הכתיבה', without: ['write_pages'] },
  // הלשונית התורנית: הפסקה, הטקסט המסומן, אותיות וסעיפים, וכל החיבור
  t_para: {
    name: 'עיצוב הפסקה',
    items: ['@applyall', 'clear_local:big', '@checklead', '@checkdrop', '@checkindent', '@checklast', '@checkgoblet']
  },
  t_chars: {
    name: 'סימון בטקסט',
    items: [
      'mark_dibur:lbl',
      'mark_source:lbl',
      'mark_quote:lbl',
      'mark_rashi:lbl',
      'mark_spaced:lbl',
      'mark_inline_note:lbl',
      'mark_clear:lbl',
      M('עוד', '', ['auto_dibur', 'style_dibur', '-', 'dibur_help'], 't_lead/דיבור המתחיל')
    ]
  },
  t_letters: {
    name: 'אותיות וסעיפים',
    items: [
      M(
        'גודל אותיות',
        '<b>א</b>',
        ['letter_big', 'letter_small', 'letter_hang', 'letter_normal', '-', 'nun_inverted'],
        't_letters/אותיות'
      )
    ]
  },
  l_tpl: { name: 'צורת הדף', items: ['@shapegallery', M('עוד', '', ['chapter_tpl', 'layout_trial'], 'l_tpl/עוד')] },
  l_more: {
    name: 'הגדרות',
    items: [
      'layout_settings:big',
      'body_notes:lbl',
      'design_form:lbl',
      'layout_wizard:lbl',
      'layout_save_mine:lbl',
      '@profile'
    ]
  },
  t_br: {
    name: 'על כל החיבור',
    items: [
      M('סוגריים', '( )', ['brackets', '-', 'brackets_smaller', 'brackets_larger'], 't_br/סוגריים'),
      'style_by_word:lbl'
    ]
  },
  ref_notes: {
    name: 'הערות שוליים',
    items: ['@notefoot', '@noteend', NOTE_NUMBERS, 'note_prev:lbl', 'note_next:lbl', 'view_notes:lbl']
  }
}

// הקבוצות שהתוכן שלהן נמצא כבר ב־GROUPS שלמעלה או בכלים התורניים
export const MERGED = {
  h_lists: [],
  h_indent: [],
  h_format: [],
  h_notes: [],
  t_lead: [],
  t_seif: ['t_letters'],
  t_txt: ['t_br']
}
// מתפרקות בסידור הקבוע, ונשארות בסידור הזה
export const APART = ['t_letters', 't_br', 'i_pics']
// קבוצה שנשארת נפרדת כי המשתמש ערך אותה – הפקודות שלה לא חוזרות בקבוצה שהייתה מקבלת אותן
export const RECEIVES = { h_lists: 'h_para', h_indent: 'h_para', h_format: 'h_font' }

// "עזרה": הדרכה למתחילים ולמתקדמים (dialogs/guide.js)
export const NEW_TABS = [
  {
    id: 'help',
    name: 'עזרה',
    groups: [
      {
        id: 'he_start',
        name: 'למתחילים',
        items: [
          'help:big',
          'tour:big',
          'guide_notes:lbl',
          'guide_shape:lbl',
          'guide_lead:lbl',
          'guide_word:lbl',
          'guide_print:lbl',
          'guide_lost:lbl'
        ]
      },
      {
        id: 'he_pro',
        name: 'למתקדמים',
        items: [
          'guide_pro:big',
          'guide_types:lbl',
          'guide_book:lbl',
          'guide_text:lbl',
          'guide_parts:lbl',
          'guide_press:lbl',
          'guide_safe:lbl'
        ]
      },
      { id: 'he_keys', name: 'חיפוש וקיצורים', items: ['palette:big', 'guide_keys:big'] },
      { id: 'he_app', name: 'התוכנה', items: ['whats_new:lbl', 'error_report:lbl', 'guide_mine:lbl'] }
    ]
  }
]

export const NEW_GROUPS = {
  home: [
    {
      id: 'h_torah',
      name: 'כלים תורניים',
      items: [
        '@addnote',
        '@pageshape',
        '@leadword',
        {
          menu: 'הזחה וסיום',
          icon: TORANI_ICONS.lines,
          items: ['indent2', 'first_indent', 'hanging_indent', '-', 'last_center', 'ending_goblet'],
          big: false,
          named: true
        }
      ]
    }
  ],
  insert: TABLE_LAYOUT,
  review: [
    {
      id: 'r_track',
      name: 'מעקב',
      items: [
        'track_changes:big',
        {
          ...M('תצוגת שינויים', TRACK_ICONS.all, [
            'track_view_all',
            'track_view_final',
            'track_view_original',
            '-',
            'track_print_final'
          ]),
          big: false,
          named: true
        },
        'changes_pane:lbl'
      ]
    },
    {
      id: 'r_changes',
      name: 'שינויים',
      items: ['change_accept:big', 'change_reject:big', 'change_prev:lbl', 'change_next:lbl']
    },
    {
      id: 'r_compare',
      name: 'השוואה',
      items: [{ ...M('השוואה', TRACK_ICONS.compare, ['compare_docs', 'combine_docs', '-', 'compare']), big: true }]
    }
  ],
  notes: [
    {
      id: 'n_br',
      name: 'סוגריים',
      items: [
        'brackets_to_notes:lbl',
        'notes_to_brackets:lbl',
        'typed_to_notes:lbl',
        'style_to_notes:lbl',
        'notes_split:lbl',
        '|',
        'brackets_smaller:lbl',
        'brackets_larger:lbl'
      ]
    }
  ]
}

export const GROUP_ORDER = {
  torah: ['t_para', 't_chars', 't_letters', 't_br', 'hd_lv'],
  notes: ['n_add', 'n_nav', 'n_cfg', 'n_desk', 'n_br', 'n_edit'],
  layout: ['l_tpl', 'l_more', 'l_page', 'p_flow', 'l_press'],
  home: ['h_clip', 'h_font', 'h_para', 'h_style', 'h_torah', 'h_edit'],
  references: ['ref_contents', 'ref_notes', 'ref_sources', 'ref_fig', 'ref_cross', 'ref_index']
}
// מי נשארת פתוחה אחרונה כשהחלון צר
export const KEEP_OPEN = {
  design: ['d_sets', 'd_styles', 'd_page', 'd_gallery', 'd_para', 'd_text', 'd_frame'],
  torah: ['t_para', 't_chars', 't_letters', 't_br', 'hd_lv'],
  layout: ['l_tpl', 'l_more', 'p_flow', 'l_page', 'l_press'],
  notes: ['n_add', 'n_nav', 'n_cfg', 'n_br', 'n_desk', 'n_edit'],
  help: ['he_start', 'he_pro', 'he_keys', 'he_app'],
  home: ['h_torah', 'h_font', 'h_para', 'h_clip', 'h_style', 'h_edit'],
  insert: ['i_img', 'i_tbl', 'i_tlay', 'i_pics', 'i_obj', 'i_pages', 'i_refs', 'i_struct', 'l_header'],
  review: ['r_changes', 'r_track', 'r_compare', 'r_cmt', 'r_author', 'r_info']
}

// השורה הראשונה בקבוצות "גופן" ו"פסקה"; השאר בשנייה
export const FIRST_LINE = {
  h_font: ['@font', '@size', 'font_grow', 'font_shrink', 'רישיות', 'clear_format', 'עוד'],
  h_para: ['@paragraphActions', 'indent_less', 'indent_more', 'sort_blocks', 'show_marks']
}

// שמות קצרים שגוברים על השמות שב־places.js
export const LABELS = {
  find: 'חיפוש',
  fixed_format: 'נעילת עיצוב',
  mark_dibur: 'דיבור המתחיל',
  mark_clear: 'הסרת סימון',
  clear_local: 'הסרת עיצוב',
  style_by_word: 'סגנון לפי מילה',
  text_tools: 'כלי טקסט',
  orphans: 'מנותקות',
  brackets: 'עיצוב סוגריים',
  sources_list: 'רשימה חופשית',
  help: 'מדריך למתחילים',
  tour: 'סיור קצר',
  palette: 'חיפוש פעולה',
  whats_new: 'מה חדש',
  error_report: 'דוח תקלות'
}
