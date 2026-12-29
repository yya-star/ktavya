// הצבעים של אייקוני Fluent במראה אופיס (styles/47-visual-office.css). מספר – חלק מהציור, לפי סדר החלקים שבו.
// tint: חלק שנצבע במקום הצבע הרגיל. fill: שטח ריק שמתמלא בצבע, והקו סביבו נשאר. all: כל האייקון בצבע אחד.
// אייקוני היישור וההזחות אינם כאן: המראה שלהם קבוע.
export const ICON_COLORS = {
  clipboard_paste: { all: 'orange', fill: { 1: 'paper' } },
  paint_brush: { all: 'orange' },
  font_increase: { tint: { 0: 'blue' } },
  font_decrease: { tint: { 0: 'blue' } },
  text_subscript: { tint: { 1: 'blue' } },
  text_superscript: { tint: { 0: 'blue' } },
  text_clear_formatting: { tint: { 2: 'pink' } },
  eraser: { fill: { 1: 'pink' } },
  text_direction_horizontal_rtl: { all: 'blue' },
  text_direction_horizontal_ltr: { all: 'blue' },
  search: { all: 'blue' },
  save: { all: 'blue' },
  table: { fill: { 1: 'sky', 2: 'blue' } },
  image: { tint: { 0: 'orange' } },
  link: { all: 'blue' },
  document_link: { tint: { 1: 'blue', 2: 'blue' } },
  bookmark: { fill: { 1: 'sky' } },
  book_open: { fill: { 1: 'sky' } },
  folder_open: { fill: { 1: 'amber' } },
  document_page_break: { all: 'blue' },
  document_header: { fill: { 1: 'sky' } },
  library: { fill: { 1: 'sky', 3: 'amber' } },
  history: { all: 'blue' },
  comment_add: { all: 'green' },
  note: { all: 'orange' },
  document_add: { all: 'blue' },
  text_replace: { tint: { 0: 'blue' } }
}
