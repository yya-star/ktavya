// הגדרת הלשוניות, הקבוצות והכפתורים של הסרגל (RIBBON)
import { docState } from '../../../ctx/doc.js'
import { moduleOn } from '../../../app/modules.js'
import { def } from '../../../commands/registry.js'
import { DECOR_ICONS } from '../../decoricons.js'
import { REF_ICONS } from '../../reficons.js'
import { PAGE_ICONS } from '../../pageicons.js'
import { REVIEW_ICONS } from '../../reviewicons.js'

// אותו חלון ואותן פעולות, עם תחום ברירת מחדל מפורש.
def(
  'columns_document',
  'טורים לכל החיבור…',
  'פריסה',
  () => import('../../dialogs/columns.js').then(m => m.columnsDialog('doc')),
  { icon: '▥', desc: 'הגדרת טורי הגוף, הרווח והקו לכל החיבור. ניתן לבחור תחום אחר בחלון.' }
)

// הסרגל: לשוניות, קבוצות, כפתורים – עם אפשרות הסתרה וסידור

// תמונה מסומנת (i_img), לפי הסדר של "עיצוב תמונה" ב־Word
const PICTURE_ALIGN = ['image_align_right', 'image_align_center', 'image_align_left']
const PICTURE_TURN = ['image_rotate_right', 'image_rotate_left', '-', 'image_flip_h', 'image_flip_v']
const PICTURE_MORE = [
  'object_edit',
  '-',
  'image_replace',
  'image_save',
  '-',
  'image_compress',
  'image_reset',
  'image_reset_size'
]

// סידור הסרגל: מעט לשוניות, קבוצות ברורות, כל כפתור עם שם.
// פעולות נדירות נמצאות בתפריטים נפתחים (▾) ובפלטת הפקודות (F2).
const M = (menu, icon, items, big = true) => ({ menu, icon, items, big })
const TOC_TEXT = {
  ...M(
    'הוספת טקסט',
    REF_ICONS.level,
    ['toc_level_1', 'toc_level_2', 'toc_level_3', 'toc_level_4', '-', 'toc_level_0'],
    false
  ),
  named: true,
  mid: 'ref_contents/הוספת טקסט'
}
const FREE_CAPTIONS = {
  ...M('כיתוב חופשי', '', ['image_caption', 'figures_list'], false),
  named: true,
  mid: 'ref_fig/כיתוב חופשי'
}
export const NOTE_NUMBERS = {
  ...M(
    'מספור והמרה',
    REF_ICONS.noteformat,
    ['footnote_dialog', 'note_mark', '-', 'notes_to_end', 'notes_to_foot'],
    false
  ),
  named: true,
  mid: 'ref_notes/מספור'
}
export const RIBBON = [
  {
    id: 'file',
    name: 'קובץ',
    groups: [
      {
        id: 'f_doc',
        displayOrder: 1,
        compactPriority: 1,
        name: 'חיבור',
        items: [
          'new:big',
          'open:big',
          'recent_files:big',
          'save:big',
          'save_as:lbl',
          'save_type:lbl',
          M('ניהול חיבור', '▤', ['close_tab', 'exit_app'], false)
        ]
      },
      {
        id: 'f_info',
        displayOrder: 3,
        compactPriority: 4,
        name: 'מידע והגנה',
        items: ['doc_props:big', 'doc_inspect:lbl', 'doc_final:lbl', 'doc_password:lbl', 'user_name:lbl']
      },
      {
        id: 'f_library',
        displayOrder: 3,
        name: 'תבניות ומסמכים',
        items: ['library:big', 'template_save:lbl', 'sample:lbl', 'merge_docx:lbl', 'import_codes:lbl']
      },
      {
        id: 'f_ver',
        displayOrder: 4,
        compactPriority: 3,
        name: 'גרסאות וגיבוי',
        items: ['snapshot:lbl', 'versions:lbl', 'compare:lbl', 'backup:lbl', 'restore:lbl']
      },
      {
        id: 'f_out',
        displayOrder: 2,
        compactPriority: 2,
        name: 'הדפסה וייצוא',
        items: [
          'print:big',
          'print_options:lbl',
          'print_ways:lbl',
          'print_preview:lbl',
          M('בחירת הדפסה', '🖨', ['print_write_pages', 'print_book_pages'], false),
          'print_booklet:lbl',
          'export_docx:big',
          M('ייצוא', '⇪', ['export_pdf', '-', 'export_rtf', 'export_html', 'export_md', 'export_txt'])
        ]
      },
      {
        id: 'f_proof',
        displayOrder: 5,
        name: 'הכנה לדפוס',
        items: ['print_ready:big', 'print_press:big', 'preflight:lbl', 'fit_n_pages:lbl', 'proof_review:lbl']
      }
    ]
  },
  {
    id: 'home',
    name: 'בית',
    groups: [
      // ביטול וחזרה – בשורת הכותרת, כמו ב־Word
      { id: 'h_clip', compactPriority: 6, name: 'לוח', items: ['paste:big', 'cut', 'copy', 'format_painter'] },
      {
        id: 'h_font',
        compactPriority: 1,
        name: 'גופן',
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
          M(
            'רישיות',
            'Aa',
            ['case_sentence', 'case_lower', 'case_upper', 'case_title', 'case_swap', '-', 'case_cycle'],
            false
          ),
          M(
            'עוד',
            '',
            [
              'format_copy',
              'format_paste',
              '-',
              'clear_format',
              'clear_chars',
              'clear_local',
              '-',
              'underline_double',
              'caps_small',
              'caps_all',
              'mark_hidden'
            ],
            false
          )
        ]
      },
      {
        id: 'h_para',
        compactPriority: 2,
        name: 'פסקה',
        items: [
          '@paragraphActions',
          'align_right',
          'align_center',
          'align_left',
          'align_justify',
          'last_center',
          '|',
          '@lh',
          'show_marks',
          'sort_blocks',
          'para_dialog',
          'selection_properties',
          M(
            'גבולות',
            '',
            [
              'para_border_box',
              'para_border_bottom',
              'para_border_top',
              'para_border_topbottom',
              'para_border_right',
              'para_border_left',
              'para_border_between',
              '-',
              'para_border_none',
              '-',
              'borders_dialog'
            ],
            false
          ),
          M('מעברי עמוד', '', ['keep_next', 'pl_keep', 'pl_break'], false),
          M('כיוון', '', ['dir_rtl', 'dir_ltr', 'dir_auto'], false)
        ]
      },
      {
        id: 'h_lists',
        name: 'רשימות וסדר',
        items: [
          {
            ...M(
              'רשימה',
              '',
              ['list_bullet', 'list_heb', 'list_hebg', 'list_num', '-', 'list_sink', 'list_lift', 'list_restart'],
              true
            ),
            mid: 'h_para/רשימה'
          },
          { ...M('העברת פסקה', '', ['move_up', 'move_down'], false), mid: 'h_para/העברת פסקה' }
        ]
      },
      // כל סוגי ההזחה במקום אחד, ככפתורים ישירים כמו ב־Word
      {
        id: 'h_indent',
        compactPriority: 5,
        name: 'הזחה',
        items: [
          'indent_less',
          'indent_more',
          'indent_none',
          '|',
          'first_indent:lbl',
          'hanging_indent:lbl',
          'indent2:lbl'
        ]
      },
      { id: 'h_style', compactPriority: 4, name: 'סגנונות', items: ['@styles', 'styles_pane:lbl'] },
      {
        id: 'h_format',
        name: 'החלת עיצוב',
        items: ['format_painter:lbl', 'fixed_format:lbl', 'format_by_type:lbl']
      },
      {
        id: 'h_edit',
        name: 'עריכה',
        items: [
          'find:lbl',
          'replace:lbl',
          {
            ...M('בחירה', '', ['select_all', 'select_style', 'select_similar', '-', 'select_objects'], false),
            named: true
          }
        ]
      },
      { id: 'h_notes', compactPriority: 3, name: 'ביאורים', items: ['@notes'] }
    ]
  },
  {
    id: 'torah',
    name: 'עיצוב תורני',
    groups: [
      {
        id: 't_para',
        displayOrder: 1,
        name: 'עיצוב פסקה תורנית',
        items: [
          'indent2:big',
          'last_center:big',
          'ending_goblet:big',
          M('אות פתיחה', 'א̲', ['dropcap', '-', 'dropcap_2', 'dropcap_3', 'dropcap_4'])
        ]
      },
      { id: 't_seif', displayOrder: 3, name: 'מספור סעיפים', items: ['seif_numbering:big', 'seif_skip:lbl'] },
      {
        id: 't_lead',
        displayOrder: 2,
        name: 'דיבור המתחיל',
        items: [
          M('דיבור המתחיל', 'ד״ה', [
            'lead_first',
            'lead_more',
            'lead_less',
            'lead_until',
            'lead_off',
            '-',
            'body_notes',
            'auto_dibur',
            '-',
            'style_dibur',
            'mark_dibur',
            'notes_form',
            '-',
            'dibur_help'
          ])
        ]
      },
      {
        id: 't_letters',
        displayOrder: 4,
        name: 'עיצוב אותיות',
        items: [
          M('אותיות', '<b>א</b>', ['letter_big', 'letter_small', 'letter_hang', 'letter_normal', '-', 'nun_inverted'])
        ]
      },
      {
        id: 't_chars',
        displayOrder: 5,
        name: 'סימון סוגי טקסט',
        items: [
          'mark_dibur:lbl',
          'mark_source:lbl',
          'mark_quote:lbl',
          'mark_spaced:lbl',
          'mark_rashi:lbl',
          'mark_inline_note:lbl'
        ]
      },
      {
        id: 't_br',
        displayOrder: 6,
        name: 'סוגריים וסגנון לפי מילה',
        items: ['brackets:big', 'style_by_word:lbl']
      },
      { id: 't_txt', displayOrder: 7, name: 'טקסט עברי', items: ['text_tools:big'] }
    ]
  },
  {
    id: 'headings',
    name: 'כותרות',
    groups: [
      {
        id: 'hd_lv',
        name: 'רמת כותרת',
        items: ['h1:big', 'h2:big', 'h3:big', 'h4:big', 'style_body:big', 'heading_nonum:lbl']
      },
      { id: 'hd_num', name: 'מספור כותרות', items: ['@hnum'] },
      { id: 'hd_gal', name: 'עיצוב הכותרת', items: ['@hgallery', 'heading_gallery:lbl'] }
    ]
  },
  {
    id: 'insert',
    name: 'הוספה',
    groups: [
      {
        id: 'i_pages',
        displayOrder: 1,
        compactPriority: 4,
        name: 'דפים',
        items: [
          {
            ...M('דף שער', '📖', [
              'title_page_plain',
              'title_page_frame',
              'title_page_gate',
              'title_page_full',
              '-',
              'cover_remove'
            ]),
            mid: 'i_obj/דף שער'
          },
          'title_page_blank:lbl',
          'page_break:lbl',
          {
            ...M(
              'דפים מיוחדים',
              '✿',
              ['title_page_dedication', 'title_page_memorial', 'title_page_section', 'title_page_blank'],
              false
            ),
            named: true,
            mid: 'i_obj/דפים מיוחדים'
          }
        ]
      },
      { id: 'i_obj', displayOrder: 2, compactPriority: 1, name: 'טבלאות', items: ['table_choose:big'] },
      {
        id: 'i_pics',
        displayOrder: 3,
        compactPriority: 2,
        name: 'איורים',
        items: ['image:big', '@objectshapes', 'text_box:lbl', 'chart_insert:lbl', 'word_art:lbl']
      },
      {
        id: 'i_refs',
        displayOrder: 4,
        compactPriority: 3,
        name: 'קישורים',
        items: [
          'link:big',
          'bookmarks:lbl',
          'xref:lbl',
          M('מפתח', '⌗', ['index_mark', 'index_insert', '-', 'toc_options', '-', 'link_remove'], false)
        ]
      },
      { id: 'i_cmt', displayOrder: 5, compactPriority: 5, name: 'הערות', items: ['comment_add:big'] },
      {
        id: 'i_struct',
        displayOrder: 7,
        compactPriority: 7,
        name: 'טקסט',
        items: [
          'insert_datetime:lbl',
          M(
            'שדה',
            'cmd:field_title',
            ['field_title', 'field_author', 'field_file', '-', 'field_date', 'field_hdate'],
            false
          ),
          'insert_file:lbl',
          'hard_break:lbl',
          'tab:lbl',
          M(
            'מפריד',
            '❦',
            [
              'divider_caption',
              'divider_diamond',
              'divider_leaves',
              'divider_pearls',
              'divider_label',
              'divider_bars',
              'divider_ornament',
              'divider_stars',
              'divider_line',
              'divider_double',
              'divider_edit'
            ],
            false
          )
        ]
      },
      { id: 'i_sym', displayOrder: 8, compactPriority: 8, name: 'סימנים', items: ['@symbols', '@autotext'] },
      {
        id: 'i_img',
        displayOrder: 10,
        name: 'תמונה מסומנת',
        items: [
          '@piccolor',
          '@picstyles',
          'image_caption:lbl',
          'image_alt:lbl',
          'image_wrap:lbl',
          M('עיגון', '⚓', ['image_anchor_para', 'image_anchor_top', 'image_anchor_bottom'], false),
          { ...M('יישור', 'cmd:image_align_center', PICTURE_ALIGN, false), named: true },
          { ...M('סיבוב', 'cmd:image_rotate_right', PICTURE_TURN, false), named: true },
          'image_crop:lbl',
          'image_size:lbl',
          'image_props:lbl',
          { ...M('עוד', '', PICTURE_MORE, false), named: true }
        ]
      },
      {
        id: 'i_tbl',
        displayOrder: 9,
        name: 'עיצוב טבלה',
        items: [
          'table_fill:lbl',
          { ...M('שורת כותרת', '▤', ['table_header', 'table_header_through'], false), named: true },
          {
            ...M(
              'גבולות',
              '▦',
              [
                'table_borders_all',
                'table_borders_outer',
                'table_borders_inner',
                'table_borders_horiz',
                'table_borders_none'
              ],
              false
            ),
            named: true
          }
        ]
      },
      {
        id: 'i_tlay',
        displayOrder: 9,
        name: 'פריסת טבלה',
        items: [
          M('הוספה', '▦', ['table_row_before', 'table_row', 'table_col_before', 'table_col']),
          M('מחיקה', '▦', ['table_delrow', 'table_delcol', '-', 'table_delete']),
          'table_merge:lbl',
          'table_split:lbl',
          'table_even:lbl',
          {
            ...M(
              'יישור',
              '⇕',
              [
                'table_valign_top',
                'table_valign_middle',
                'table_valign_bottom',
                '-',
                'table_align_start',
                'table_align_center',
                'table_align_end'
              ],
              false
            ),
            named: true
          }
        ]
      },
      {
        id: 'l_header',
        displayOrder: 7,
        compactPriority: 6,
        name: 'כותרת עליונה ותחתונה',
        items: [
          '@headerlooks',
          '@footerlooks',
          M('מספר עמוד', PAGE_ICONS.number, [
            'pagenum_top',
            'pagenum_top_outer',
            '-',
            'pagenum_bottom',
            'pagenum_bottom_outer',
            'pagenum_bottom_inner',
            '-',
            'page_field',
            'page_of_field',
            '-',
            'pagenum_format',
            'pagenum_remove'
          ]),
          'header_footer:lbl'
        ]
      }
    ]
  },
  // "פריסה" כמו ב־Word: הגדרת העמוד, הטורים והפסקה. מה שייחודי לספר תורני – ב"עימוד ספר"
  {
    id: 'page',
    name: 'פריסה',
    groups: [
      {
        id: 'l_orientation',
        displayOrder: 1,
        compactPriority: 1,
        name: 'הגדרת עמוד',
        items: [
          '@margins',
          M('כיוון', PAGE_ICONS.portrait, ['orient_portrait', 'orient_landscape']),
          '@papersize',
          'page_setup:big',
          {
            ...M(
              'מספרי שורות',
              DECOR_ICONS.lines,
              [
                'line_numbers_none',
                'line_numbers_cont',
                'line_numbers_page',
                'line_numbers_section',
                '-',
                'line_numbers_skip',
                '-',
                'line_numbers_options'
              ],
              false
            ),
            named: true
          }
        ]
      },
      {
        id: 'l_sections',
        displayOrder: 2,
        compactPriority: 3,
        name: 'טורים ומקטעים',
        items: [
          M('טורים', PAGE_ICONS.columns2, ['doc_cols_1', 'doc_cols_2', 'doc_cols_3', '-', 'columns_document']),
          {
            ...M('מעברים', PAGE_ICONS.next, [
              'page_break',
              'column_break',
              'hard_break',
              '-',
              'section_next',
              'section_cont',
              'section_even',
              'section_odd',
              '-',
              'section_break',
              'section_edit'
            ]),
            notes: true // הסבר מתחת לכל מעבר, כמו ב־Word
          },
          'columns_align:lbl'
        ]
      },
      {
        id: 'l_spacing',
        displayOrder: 3,
        compactPriority: 2,
        name: 'פסקה',
        items: [
          '@measureGroup',
          'para_dialog:lbl',
          'body_notes:lbl',
          M(
            'כניסות ורווחים',
            '¶',
            [
              'indent_less',
              'indent_more',
              'first_indent',
              'hanging_indent',
              'indent2',
              '-',
              'space_before',
              'space_after',
              'space_none',
              'para_measure_reset',
              'ls_options'
            ],
            false
          )
        ]
      },
      {
        id: 'l_cols',
        displayOrder: 4,
        compactPriority: 4,
        name: 'טורים לפסקאות',
        items: [
          'cols_1:lbl',
          'cols_2:lbl',
          'cols_3:lbl',
          { ...M('עוד טורים לפסקה', '▥', ['cols_inherit', 'columns_dialog'], false), mid: 'l_cols/טורים' }
        ]
      }
    ]
  },
  {
    id: 'references',
    name: 'הפניות',
    groups: [
      {
        id: 'ref_contents',
        name: 'תוכן עניינים',
        items: ['toc:big', TOC_TEXT, 'toc_update:lbl', 'toc_options:lbl', 'toc_remove:lbl']
      },
      {
        id: 'ref_notes',
        name: 'הערות וביאורים',
        items: ['@notes', 'note_prev', 'note_next', NOTE_NUMBERS, 'view_notes:lbl']
      },
      { id: 'ref_cross', name: 'קישורים והפניות', items: ['xref:big', 'bookmarks:lbl', 'link:lbl'] },
      { id: 'ref_fig', name: 'כיתובים ואיורים', items: ['caption_add:big', 'figures_toc:lbl', FREE_CAPTIONS] },
      { id: 'ref_index', name: 'מפתח עניינים', items: ['index_mark:lbl', 'index_insert:lbl'] },
      {
        id: 'ref_sources',
        name: 'ביבליוגרפיה',
        items: ['cite_insert:big', 'sources_manage:lbl', 'bib_insert:lbl', 'sources_list:lbl']
      }
    ]
  },
  {
    id: 'notes',
    name: 'ביאורים',
    groups: [
      { id: 'n_add', displayOrder: 1, compactPriority: 1, name: 'הוספת ביאור', items: ['@notesbig'] },
      {
        id: 'n_cfg',
        displayOrder: 5,
        compactPriority: 3,
        name: 'מערכות וסגנונות',
        items: ['systems_settings:big', 'notes_form:big']
      },
      {
        id: 'n_desk',
        displayOrder: 4,
        compactPriority: 4,
        name: 'ניהול ביאורים',
        items: ['view_notes:big', 'notes_list:lbl', 'transfer:lbl', 'note_delete:lbl', 'orphans:lbl']
      },
      {
        id: 'n_nav',
        displayOrder: 2,
        compactPriority: 2,
        name: 'ניווט בין ביאורים',
        items: [
          'note_prev:lbl',
          'note_next:lbl',
          'back_to_anchor:lbl',
          'note_nested:lbl',
          'note_close:lbl',
          M('לפי מערכת', '', ['note_prev_same', 'note_next_same'], false)
        ]
      },
      { id: 'n_move', displayOrder: 3, name: 'הזזת ציון', items: ['marker_back:lbl', 'marker_fwd:lbl'] },
      {
        id: 'n_edit',
        displayOrder: 6,
        name: 'תצוגה ועריכת ביאורים',
        items: [
          M('כתיבת ביאורים', '✎', [
            'note_edit_line',
            'note_edit_popup',
            'note_edit_inline',
            '-',
            'note_edit_paragraph',
            'note_edit_panel',
            '-',
            'note_fold',
            'note_open_all',
            'note_close_all',
            'note_fold_type'
          ]),
          'write_pages:lbl',
          'side_heading:lbl',
          M(
            'עיצוב כותרות צד',
            '⊣',
            [
              'side_style',
              'side_this',
              '-',
              'side_place_right',
              'side_place_left',
              'side_place_outer',
              'side_place_inner'
            ],
            false
          )
        ]
      }
    ]
  },
  {
    id: 'layout',
    name: 'עימוד ספר',
    groups: [
      {
        id: 'l_tpl',
        displayOrder: 6,
        compactPriority: 6,
        name: 'תבנית עימוד',
        items: ['@template', 'chapter_tpl:lbl', 'layout_trial:lbl']
      },
      { id: 'l_page', displayOrder: 4, compactPriority: 4, name: 'ריווח הספר', items: ['@bookspacing'] },
      {
        id: 'l_press',
        displayOrder: 9,
        name: 'יישור והכנה לדפוס',
        items: [
          'fit_n_pages:lbl',
          'fill_page:lbl',
          'just_ladder:lbl',
          'loose_map:lbl',
          M(
            'מפריד הערות',
            '❦',
            [
              'pw_sep_torah',
              'pw_sep_center',
              'pw_sep_short',
              'pw_sep_full',
              'pw_sep_double',
              'pw_sep_thickthin',
              'pw_sep_orn',
              'pw_sep_stars',
              'pw_sep_dots',
              'pw_sep_none',
              '-',
              'rule_style',
              'pw_titles'
            ],
            false
          )
        ]
      },
      // "ליטוש עמוד" – קבוצה אחת כאן
      {
        id: 'p_flow',
        displayOrder: 8,
        name: 'ליטוש עמוד',
        items: [
          'pl_break:big',
          'pl_lock:big',
          M('שמירה יחד', '⛓', ['pl_keep', 'pl_keepnext', 'pl_nudge', 'pl_unnudge', '-', 'pl_unlock'], false),
          M('התאמת פסקה', '↔', ['pl_fit_less', 'pl_fit_more', 'pl_tighter', 'pl_looser', 'pl_track0'], false),
          M('ניקוי ליטוש', '⌫', ['pl_clear', 'pl_clear_all'], false)
        ]
      },
      {
        id: 'l_more',
        displayOrder: 10,
        name: 'מדורים והגדרות',
        items: ['layout_settings:big', 'body_notes:big', 'layout_wizard:lbl', 'layout_save_mine:lbl', '@profile']
      }
    ]
  },
  {
    id: 'review',
    name: 'סקירה',
    groups: [
      { id: 'r_find', compactPriority: 1, name: 'חיפוש', items: ['find:big'] }, // כפתור אחד; ההחלפה נפתחת מתוך שורת החיפוש (Ctrl+H נשאר)
      {
        id: 'r_cmt',
        compactPriority: 2,
        name: 'הערות מגיה',
        items: [
          'comment_add:big',
          'comment_list:big',
          'comment_prev:lbl',
          'comment_next:lbl',
          'comment_done:lbl',
          M('מחיקת הערות', '⌫', ['comment_delete', '-', 'comment_delete_done', 'comment_delete_all'], false),
          'comment_marks:lbl'
        ]
      },
      {
        id: 'r_proof',
        compactPriority: 4,
        name: 'הגהה',
        items: [
          'spellcheck:lbl',
          M(
            'שפת הגהה',
            REVIEW_ICONS.language,
            ['lang_he', 'lang_yi', 'lang_en', 'lang_none', '-', 'lang_clear'],
            false
          ),
          'read_aloud:lbl'
        ]
      },
      { id: 'r_author', compactPriority: 3, name: 'בירורים', items: ['query:big', 'queries:big'] },
      {
        id: 'r_info',
        name: 'כלים',
        items: [
          'word_count:lbl',
          'bookmarks:lbl',
          'extensions:lbl',
          'plugins:lbl',
          'check_page_objects:lbl',
          'error_report:lbl'
        ]
      }
    ]
  },
  {
    id: 'view',
    name: 'תצוגה',
    groups: [
      {
        id: 'v_mode',
        displayOrder: 1,
        compactPriority: 1,
        name: 'מצב',
        items: [
          'view_write:big',
          'view_split:big',
          'view_onpage:big',
          'view_pages:big',
          'read_mode:big',
          'view_notes:big'
        ]
      },
      {
        id: 'v_writelayout',
        displayOrder: 2,
        name: 'חלון הכתיבה',
        items: ['print_layout:big', 'write_pages:big', 'write_flow:lbl', 'pages_panel:lbl']
      },
      {
        id: 'v_ui',
        displayOrder: 3,
        compactPriority: 2,
        name: 'חלוניות',
        items: [
          'outline:big',
          'selection_properties:lbl',
          'styles_pane:lbl',
          'view_ruler:lbl',
          'view_grid:lbl',
          'focus_mode:lbl',
          'full_screen:lbl'
        ]
      },
      {
        id: 'v_zoom',
        displayOrder: 5,
        compactPriority: 3,
        name: 'זום',
        items: [
          'zoom_dialog:big',
          'zoom_100:big',
          'zoom_page:lbl',
          'zoom_many:lbl',
          'zoom_width:lbl',
          M('עוד', '', ['zoom_text', 'zoom_fit', '-', 'zoom_in', 'zoom_out'], false)
        ]
      },
      {
        id: 'v_navigation',
        displayOrder: 4,
        name: 'ניווט ופריסת תצוגה',
        items: [
          'goto_page:lbl',
          {
            ...M(
              'עמודים',
              '',
              [
                'page_prev',
                'page_next',
                'nav_back',
                '-',
                'page_smaller',
                'page_larger',
                'fit_pages',
                'spread',
                'sync_page',
                '-',
                'next_pane',
                'doc_next',
                'doc_prev'
              ],
              false
            ),
            named: true,
            mid: 'v_zoom/עמודים'
          },
          {
            ...M(
              'סידור פרקים',
              '',
              ['heading_promote', 'heading_demote', '-', 'section_up', 'section_down', 'section_select'],
              false
            ),
            named: true
          }
        ]
      },
      {
        id: 'v_more',
        displayOrder: 6,
        name: 'ממשק',
        items: ['@density', '@theme', 'palette:lbl', M('עזרה', '?', ['help', 'whats_new', 'tour'], false)]
      }
    ]
  },
  // עלון בעימוד חופשי. הלשונית מופיעה כשמודול העלונים מופעל בהגדרות, או כשהמסמך הפעיל הוא עלון (ואז נבחרת לבד)
  {
    id: 'leaflet',
    name: 'עלון',
    when: () => !!docState.meta?.leaflet || moduleOn('leaflet'),
    groups: [
      { id: 'ly_newg', name: 'חדש', items: ['new_leaflet:big', 'new_ad:lbl'] },
      {
        id: 'ly_ins',
        name: 'הוספה',
        items: ['ly_text:big', 'ly_image:big', M('צורה', '◻', ['ly_rect', 'ly_roundrect', 'ly_ellipse', 'ly_line'])]
      },
      {
        id: 'ly_flow',
        name: 'זרימת הטקסט',
        items: ['ly_link:lbl', 'ly_unlink:lbl', 'ly_continue:lbl', 'ly_wrap:lbl']
      },
      {
        id: 'ly_arr',
        name: 'סידור',
        items: ['ly_front', 'ly_back', 'ly_forward', 'ly_backward', '|', 'ly_dup', 'ly_lock', 'ly_rot0', 'ly_delete']
      },
      {
        id: 'ly_align',
        name: 'יישור',
        items: [
          M(
            'יישור',
            '⇥',
            [
              'ly_align_right',
              'ly_align_center',
              'ly_align_left',
              '-',
              'ly_align_top',
              'ly_align_middle',
              'ly_align_bottom',
              '-',
              'ly_dist_x',
              'ly_dist_y',
              '-',
              'ly_same_w',
              'ly_same_h'
            ],
            false
          )
        ]
      },
      {
        id: 'ly_pg',
        name: 'עמודים',
        items: [
          'ly_page_add:lbl',
          'ly_page_del:lbl',
          M('גודל עמוד', '▯', ['ly_size_A4', 'ly_size_A5', 'ly_size_A3', 'ly_size_Letter'], false)
        ]
      },
      {
        id: 'ly_view',
        name: 'תצוגה והדפסה',
        items: ['ly_zoom_in', 'ly_zoom_out', 'ly_zoom_fit', 'preflight', 'print:lbl']
      }
    ]
  }
]

export const visibleTabs = () => RIBBON.filter(t => !t.when || t.when())
export const MERGED_TABS = { polish: 'layout' } // לשוניות שאוחדו
