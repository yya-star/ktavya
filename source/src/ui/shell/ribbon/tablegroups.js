// קבוצות הטבלה בסידור המוכר, בשתי לשוניות כמו ב־Word: "עיצוב טבלה" ו"פריסת טבלה"
import { EDGE_ICONS } from './edgeicons.js'
import { TABLE_ICONS } from './tableicons.js'

export const EDGE_MENU = [
  ...['bottom', 'top', 'right', 'left', '-', 'none', 'all', 'outside', 'inside'],
  ...['-', 'insideh', 'insidev', 'down', 'up']
].map(id => (id === '-' ? id : 'table_edge_' + id))

// ההוספה והמחיקה בלחיצה ימנית ובסרגל הצף
export const TABLE_INSERT = ['table_col_before', 'table_col', '-', 'table_row_before', 'table_row']
export const TABLE_DELETE = ['table_delcells', 'table_delcol', 'table_delrow', '-', 'table_delete']

const M = (menu, icon, items, mid, big = false) => ({ menu, icon, items, big, named: true, mid })

// קבוצות שכבר קיימות בסידור הבסיסי (tabs.js)
export const TABLE_GROUPS = {
  i_tbl: {
    name: 'גבולות',
    items: [
      '@tablepen',
      M(
        'גבולות',
        EDGE_ICONS.all,
        [
          ...EDGE_MENU,
          '-',
          'table_borders_all',
          'table_borders_outer',
          'table_borders_inner',
          'table_borders_horiz',
          'table_borders_none'
        ],
        'i_tbl/גבולות',
        true
      ),
      'table_border_paint:lbl',
      'table_borders_dialog:lbl'
    ]
  },
  i_tlay: {
    name: 'שורות ועמודות',
    items: [
      M('מחיקה', TABLE_ICONS.deleteCells, TABLE_DELETE, 'i_tlay/מחיקה', true),
      'table_row_before:lbl',
      'table_row:lbl',
      'table_col_before:lbl',
      'table_col:lbl',
      M(
        'העברה',
        TABLE_ICONS.moveUp,
        ['table_move_up', 'table_move_down', '-', 'table_move_right', 'table_move_left'],
        'i_tlay/העברה'
      )
    ]
  }
}

// קבוצות שיש רק בסידור המוכר
export const TABLE_LAYOUT = [
  { id: 'i_topt', name: 'אפשרויות סגנון', items: ['@tableoptions'] },
  { id: 'i_tstyle', name: 'סגנונות טבלה', items: ['@tablelooks', 'table_fill:lbl', 'table_look_clear:lbl'] },
  {
    id: 'i_tmain',
    name: 'טבלה',
    items: [
      M(
        'בחירה',
        TABLE_ICONS.select,
        ['table_select_cell', 'table_select_col', 'table_select_row', 'table_select_all'],
        'i_tmain/בחירה',
        true
      ),
      'table_props:big',
      'table_gridlines:lbl'
    ]
  },
  { id: 'i_tmerge', name: 'מיזוג', items: ['table_merge:lbl', 'table_split:lbl', 'table_split_table:lbl'] },
  {
    id: 'i_tsize',
    name: 'גודל תא',
    items: [
      M(
        'התאמה אוטומטית',
        TABLE_ICONS.fit,
        ['table_fit_contents', 'table_fit_window', 'table_fit_fixed'],
        'i_tsize/התאמה',
        true
      ),
      '@tablesize',
      'table_even_rows:lbl',
      'table_even:lbl'
    ]
  },
  {
    id: 'i_talign',
    name: 'יישור',
    items: [
      '@cellplaces',
      'table_turn:lbl',
      'table_margins:lbl',
      M('הטבלה בעמוד', '↔', ['table_align_start', 'table_align_center', 'table_align_end'], 'i_talign/בעמוד')
    ]
  },
  {
    id: 'i_tdata',
    name: 'נתונים',
    items: [
      M(
        'שורת כותרת',
        TABLE_ICONS.headerRow,
        ['table_header', 'table_header_through', '-', 'table_row_split'],
        'i_tbl/שורת כותרת'
      ),
      'table_to_text:lbl',
      'table_formula:lbl'
    ]
  }
]

// שתי הלשוניות של הטבלה, כמו ב־Word, וסדר הקבוצות בהן
export const TABLE_PANELS = {
  table: ['i_topt', 'i_tstyle', 'i_tbl'],
  tablelayout: ['i_tmain', 'i_tlay', 'i_tmerge', 'i_tsize', 'i_talign', 'i_tdata']
}
export const TABLE_ORDER = Object.values(TABLE_PANELS).flat()
// מה נשאר פתוח אחרון כשהחלון צר
export const TABLE_KEEP = [
  ...['i_tstyle', 'i_tbl', 'i_topt'],
  ...['i_tlay', 'i_tsize', 'i_talign', 'i_tmain', 'i_tmerge', 'i_tdata']
]
