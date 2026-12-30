// אייקונים אחידים (SVG מונוכרומי מ־Lucide) במקום אמוג'ים צבעוניים של Windows. הנתונים – iconset.js (נוצר ב־tools/gen-icons.py).
// פקודה בלי אייקון ממופה שומרת את הסימן שלה (למשל אותיות עבריות כמו "ד״ה", שהן חלק מהמשמעות).
import { TORANI_ICONS } from './shell/ribbon/toraniicons.js'
import { ICONS, CMD_ICONS, GLYPH_ICONS } from './iconset.js'
import { FLUENT, FLUENT_CMD, FLUENT_GLYPH, FLUENT_UI } from './fluentset.js'
import { ICON_COLORS } from './iconcolors.js'

// מראה אופיס: אייקוני Fluent (מלאים, לא קווים) לפקודות שממופות בהם; השאר – כמו במראה הקלאסי
export const officeLook = () => document.body.classList.contains('look-office')
const FLUENT_FLIP = new Set(['arrow_undo', 'arrow_redo'])
// הצבע הוא משתנה CSS עם ברירת מחדל, ולכן בלי מראה אופיס האייקון נראה בדיוק כמו בלי החלוקה
const coloredPaths = (paths, { all, tint = {}, fill = {} }) => {
  const parts = paths.flatMap(d => d.split(/(?=M)/)),
    base = all ? ` style="fill:var(--ic-${all},currentColor)"` : ''
  return [
    ...Object.entries(fill).map(([i, c]) => `<path style="fill:var(--ic-${c},none)" d="${parts[i]}"/>`),
    `<path${base} d="${parts.filter((_, i) => !tint[i]).join('')}"/>`,
    ...Object.entries(tint).map(([i, c]) => `<path style="fill:var(--ic-${c},currentColor)" d="${parts[i]}"/>`)
  ]
}
const fluentSvg = name => {
  const shape = FLUENT[name]
  if (!shape) return ''
  const [box, paths] = shape
  return (
    `<svg class="ki ki-f${FLUENT_FLIP.has(name) ? ' ki-flip' : ''}" viewBox="0 0 ${box} ${box}" aria-hidden="true" focusable="false">` +
    (ICON_COLORS[name] ? coloredPaths(paths, ICON_COLORS[name]) : paths.map(d => `<path d="${d}"/>`)).join('') +
    '</svg>'
  )
}
// אייקון Fluent לפי שם (גם לבורר הסמלים בהתאמת הסרגל)
export const fluentIcon = name => fluentSvg(name)
export const FLUENT_NAMES = () => Object.keys(FLUENT)
const iconId = c => (c.id === 'table_choose' ? 'table' : c.id)
const fluentOf = c => (c && officeLook() && FLUENT_CMD[iconId(c)]) || null
// בסידור הקבוע של הסרגל השמות גלויים, ולכן לפקודות שונות באותה לשונית אין סמל משותף (fl: מ־Fluent, תגית: אות לדוגמה, השאר מ־Lucide)
const PLACE_ICONS = {
  fixed_format: TORANI_ICONS.fixed,
  highlight_pen: 'fl:' + FLUENT_UI.marker,
  paste_keep: 'fl:paint_brush',
  paste_match: 'fl:text_edit_style',
  paste_text: 'fl:text_font',
  paste_special: 'fl:clipboard_paste',
  paste_default: 'fl:settings',
  clip_history: 'fl:clipboard_task_list',
  clear_chars: 'fl:eraser',
  underline_double: '<u style="text-decoration-style:double">ק</u>',
  caps_small: '<span style="font-variant:small-caps">Aa</span>',
  caps_all: '<span>AA</span>',
  help: 'fl:book_open',
  guide_pro: 'fl:library',
  guide_keys: 'fl:text_font',
  guide_notes: TORANI_ICONS.note,
  guide_shape: TORANI_ICONS.shape,
  guide_lead: TORANI_ICONS.lead,
  guide_word: 'fl:document_text',
  guide_print: 'printer',
  guide_lost: 'fl:search',
  guide_types: 'fl:note',
  guide_book: 'fl:document_header',
  guide_text: 'fl:text_edit_style',
  guide_parts: 'table-of-contents',
  guide_press: 'printer-check',
  guide_safe: 'fl:history',
  guide_mine: 'settings',
  tour: 'compass',
  error_report: 'bug',
  note_prev: 'fl:comment_arrow_right',
  note_next: 'fl:comment_arrow_left',
  print_ready: 'compass',
  print_press: 'printer-check',
  print_layout: 'fl:document_text',
  write_pages: 'fl:document_edit',
  view_split: 'columns-2',
  column_break: 'columns-2-plus-left',
  toc: 'table-of-contents',
  toc_options: 'settings-2',
  index_mark: 'text-search',
  index_insert: 'book-a',
  styles_pane: 'layout-list',
  fill_page: 'arrow-down-to-line',
  text_tools: 'replace',
  mark_source: '<small>א</small>',
  mark_quote: '<span>״א״</span>',
  mark_spaced: '<span>א ב</span>',
  mark_rashi: '<span style="font-family:\'Noto Rashi Hebrew\'">א</span>',
  mark_inline_note: '<small>(א)</small>'
}
const placeIcon = c => {
  const name = c && document.body.classList.contains('visual-places') && PLACE_ICONS[c.id]
  if (!name) return ''
  if (name.startsWith('<')) return name
  return name.startsWith('fl:') ? fluentSvg(name.slice(3)) : svg(name)
}
// אייקונים של הממשק עצמו (חיפוש, החץ שפותח את חלון הקבוצה)
export const uiIcon = key => fluentSvg(FLUENT_UI[key])

const FLIP = new Set(['undo-2', 'redo-2']) // חיצים שמתהפכים בכתיבה מימין לשמאל (כמו ב־Word העברי)
export const svg = name =>
  ICONS[name]
    ? `<svg class="ki${FLIP.has(name) ? ' ki-flip' : ''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`
    : ''
export const hasIcon = c => !!(c && (CMD_ICONS[iconId(c)] || fluentOf(c)))
export function cmdIcon(c, fallback = '') {
  const own = placeIcon(c)
  if (own) return own
  const f = fluentOf(c)
  if (f) return fluentSvg(f)
  const n = c && CMD_ICONS[iconId(c)]
  return n ? svg(n) : c?.icon || fallback
}
export const glyph = s => {
  if (s && officeLook() && FLUENT_GLYPH[s]) return fluentSvg(FLUENT_GLYPH[s])
  return s && GLYPH_ICONS[s] ? svg(GLYPH_ICONS[s]) : s || ''
}
