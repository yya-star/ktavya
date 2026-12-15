// הגדרת הלשוניות, הקבוצות והכפתורים של הסרגל (RIBBON)
import { docState } from '../../../ctx/doc.js'
import { menu } from '../../dom.js'
import { moduleOn } from '../../../app/modules.js'

// הסרגל: לשוניות, קבוצות, כפתורים – עם אפשרות הסתרה וסידור

// סידור הסרגל: מעט לשוניות, קבוצות ברורות, כל כפתור עם שם.
// פעולות נדירות נמצאות בתפריטים נפתחים (▾) ובפלטת הפקודות (F2).
const M = (menu, icon, items, big = true) => ({ menu, icon, items, big })
export const RIBBON = [
  {
    id: 'file',
    name: 'קובץ',
    groups: [
      {
        id: 'f_doc',
        name: 'חיבור',
        items: [
          'new:big',
          'open:big',
          'recent_files:big',
          'save:big',
          'save_as:lbl',
          'template_save:lbl',
          'sample:lbl',
          'library:lbl',
          'merge_docx:lbl',
          'close_tab:lbl',
          'exit_app:lbl'
        ]
      },
      {
        id: 'f_ver',
        name: 'גרסאות וגיבוי',
        items: ['snapshot:lbl', 'versions:lbl', 'compare:lbl', 'backup:lbl', 'restore:lbl']
      },
      {
        id: 'f_out',
        name: 'הדפסה וייצוא',
        items: [
          'print_ready:big',
          'print:big',
          M('בחירת הדפסה', '🖨', ['print_write_pages', 'print_book_pages'], false),
          'print_press:big',
          'print_booklet:lbl',
          'print_preview:lbl',
          'preflight:lbl',
          'fit_n_pages:lbl',
          'proof_review:lbl',
          M('ייצוא', '⇪', ['export_docx', 'export_html', 'export_md', 'export_txt'])
        ]
      }
    ]
  },
  {
    id: 'home',
    name: 'בית',
    groups: [
      { id: 'h_clip', name: 'לוח', items: ['paste:big', 'cut', 'copy', 'undo', 'redo'] },
      {
        id: 'h_font',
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
          'format_painter',
          'fixed_format',
          M('עוד', '', ['format_copy', 'format_paste', '-', 'font_dialog', 'clear_format', 'clear_local'], false)
        ]
      },
      {
        id: 'h_para',
        name: 'פסקה',
        items: [
          'align_right',
          'align_center',
          'align_left',
          'align_justify',
          'last_center',
          '|',
          '@lh',
          'show_marks',
          'para_dialog',
          M('העברת פסקה', '', ['move_up', 'move_down'], false),
          M('כיוון', '', ['dir_rtl', 'dir_ltr', 'dir_auto'], false),
          '|',
          M(
            'רשימה',
            '',
            ['list_bullet', 'list_heb', 'list_hebg', 'list_num', '-', 'list_sink', 'list_lift', 'list_restart'],
            false
          ),
          'format_by_type:lbl'
        ]
      },
      // כל סוגי ההזחה במקום אחד
      {
        id: 'h_indent',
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
      { id: 'h_style', name: 'סגנון פסקה', items: ['@styles', 'styles_pane:lbl'] },
      { id: 'h_notes', name: 'ביאורים', items: ['@notes'] }
    ]
  },
  {
    id: 'torah',
    name: 'עיצוב תורני',
    groups: [
      {
        id: 't_para',
        name: 'צורת הפסקה',
        items: [
          'indent2:big',
          'last_center:big',
          'ending_goblet:big',
          M('אות פתיחה', 'א̲', ['dropcap', '-', 'dropcap_2', 'dropcap_3', 'dropcap_4'])
        ]
      },
      { id: 't_seif', name: 'מספור סעיפים', items: ['seif_numbering:big', 'seif_skip:lbl'] },
      {
        id: 't_lead',
        name: 'דיבור המתחיל',
        items: [
          M('דיבור המתחיל', 'ד״ה', [
            'auto_dibur',
            '-',
            'lead_more',
            'lead_less',
            'lead_until',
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
        name: 'אותיות',
        items: [
          M('אותיות', '<b>א</b>', ['letter_big', 'letter_small', 'letter_hang', 'letter_normal', '-', 'nun_inverted'])
        ]
      },
      {
        id: 't_chars',
        name: 'סגנון לטקסט מסומן',
        items: [
          'mark_dibur:lbl',
          'mark_source:lbl',
          'mark_quote:lbl',
          'mark_spaced:lbl',
          'mark_rashi:lbl',
          'mark_inline_note:lbl'
        ]
      },
      { id: 't_br', name: 'סוגריים וסגנון לפי מילה', items: ['brackets:big', 'style_by_word:lbl'] },
      { id: 't_txt', name: 'טקסט עברי', items: ['text_tools:big'] }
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
      { id: 'hd_gal', name: 'עיצוב הכותרת', items: ['@hgallery'] }
    ]
  },
  {
    id: 'insert',
    name: 'הוספה',
    groups: [
      {
        id: 'i_obj',
        name: 'תוכן',
        items: [
          'table:big',
          'image:big',
          'toc:big',
          M('דף שער', '📖', ['title_page_plain', 'title_page_frame', 'title_page_gate', 'title_page_full']),
          M('דפים מיוחדים', '✿', [
            'title_page_dedication',
            'title_page_memorial',
            'title_page_section',
            'title_page_blank'
          ])
        ]
      },
      {
        id: 'i_img',
        name: 'תמונה מסומנת',
        items: [
          'image_props:lbl',
          'image_crop:lbl',
          'image_caption:lbl',
          'image_wrap:lbl',
          M('עיגון', '⚓', ['image_anchor_para', 'image_anchor_top', 'image_anchor_bottom'], false)
        ]
      },
      {
        id: 'i_struct',
        name: 'מבנה',
        items: [
          'page_break:lbl',
          M('מעברים', '§', ['section_break', 'column_break', '-', 'section_edit'], false),
          'hard_break:lbl',
          'special_chars:lbl',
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
      {
        id: 'i_refs',
        name: 'קישורים והפניות',
        items: [
          'link:big',
          'xref:lbl',
          'bookmarks:lbl',
          M('מפתח', '⌗', ['index_mark', 'index_insert', '-', 'toc_options', '-', 'link_remove'], false)
        ]
      },
      {
        id: 'i_tbl',
        name: 'טבלה קיימת',
        items: [
          M('שורות ועמודות', '▦', [
            'table_row',
            'table_col',
            'table_delrow',
            'table_delcol',
            '-',
            'table_merge',
            'table_split',
            '-',
            'table_delete'
          ])
        ]
      }
    ]
  },
  {
    id: 'notes',
    name: 'ביאורים',
    groups: [
      { id: 'n_add', name: 'ביאור חדש', items: ['@notesbig'] },
      {
        id: 'n_desk',
        name: 'עבודה על ביאורים',
        items: ['view_notes:big', 'transfer:lbl', 'note_delete:lbl', 'orphans:lbl']
      },
      {
        id: 'n_nav',
        name: 'מעבר',
        items: ['note_prev:lbl', 'note_next:lbl', M('לפי מערכת', '', ['note_prev_same', 'note_next_same'], false)]
      },
      { id: 'n_move', name: 'הזזת ציון', items: ['marker_back:lbl', 'marker_fwd:lbl'] },
      {
        id: 'n_edit',
        name: 'צורת הכתיבה',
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
      },
      { id: 'n_cfg', name: 'הגדרה', items: ['notes_form:big', 'systems_settings:big'] }
    ]
  },
  {
    id: 'layout',
    name: 'עימוד ספר',
    groups: [
      { id: 'l_tpl', name: 'צורת הדף', items: ['@template', 'chapter_tpl:lbl', 'layout_trial:lbl'] },
      {
        id: 'l_cols',
        name: 'טורים ומקטעים',
        items: [
          M('טורים', '▥', ['cols_1', 'cols_2', 'cols_3', 'columns_dialog', '-', 'column_break', 'section_edit']),
          'section_break:lbl'
        ]
      },
      {
        id: 'l_page',
        name: 'עמוד',
        items: ['@pagesize', '@margins', '@pagenum', '@header', 'header_footer:lbl', '@bookspacing']
      },
      {
        id: 'l_press',
        name: 'ספר לדפוס',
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
      // "ליטוש עמוד" (הייתה לשונית נפרדת) – קבוצה אחת כאן
      {
        id: 'p_flow',
        name: 'ליטוש עמוד',
        items: [
          'pl_break:big',
          'pl_lock:big',
          M('שמירה יחד', '⛓', ['pl_keep', 'pl_keepnext', 'pl_nudge', 'pl_unnudge', '-', 'pl_unlock'], false),
          M('התאמת פסקה', '↔', ['pl_fit_less', 'pl_fit_more', 'pl_tighter', 'pl_looser', 'pl_track0'], false),
          M('ניקוי ליטוש', '⌫', ['pl_clear', 'pl_clear_all'], false)
        ]
      },
      { id: 'l_more', name: 'מדורים והגדרות', items: ['layout_settings:big', '@profile'] }
    ]
  },
  {
    id: 'review',
    name: 'סקירה',
    groups: [
      { id: 'r_find', name: 'חיפוש', items: ['find:big'] }, // כפתור אחד; ההחלפה נפתחת מתוך שורת החיפוש (Ctrl+H נשאר)
      { id: 'r_cmt', name: 'הערות מגיה', items: ['comment_add:big', 'comment_list:big', 'comment_delete:lbl'] },
      { id: 'r_author', name: 'בירורים', items: ['query:big', 'queries:big'] },
      { id: 'r_info', name: 'כלים', items: ['word_count:lbl', 'bookmarks:lbl', 'extensions:lbl'] }
    ]
  },
  {
    id: 'view',
    name: 'תצוגה',
    groups: [
      {
        id: 'v_mode',
        name: 'מצב',
        items: ['view_write:big', 'view_split:big', 'view_onpage:big', 'view_pages:big', 'view_notes:big']
      },
      {
        id: 'v_writelayout',
        name: 'חלון הכתיבה',
        items: ['print_layout:big', 'write_pages:big', 'write_flow:lbl', 'pages_panel:lbl']
      },
      { id: 'v_ui', name: 'חלוניות', items: ['outline:big', 'styles_pane:big', 'focus_mode:big'] },
      {
        id: 'v_zoom',
        name: 'זום',
        items: [
          'zoom_out',
          'zoom_in',
          'zoom_fit',
          M(
            'עמודים',
            '',
            [
              'page_prev',
              'page_next',
              'goto_page',
              'nav_back',
              '-',
              'page_smaller',
              'page_larger',
              'fit_pages',
              'spread',
              'sync_page'
            ],
            false
          )
        ]
      },
      {
        id: 'v_more',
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
      { id: 'ly_flow', name: 'זרימת הטקסט', items: ['ly_link:lbl', 'ly_unlink:lbl', 'ly_continue:lbl', 'ly_wrap:lbl'] },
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
