// תפריטי לחיצה ימנית (בעורך, בעמוד ובביאור)
import { NodeSelection, TextSelection } from 'prosemirror-state'
import { usable, usableSystems } from '../doc/notetypes.js'
import { isPicture } from '../doc/inlinepicture.js'
import { docState } from '../ctx/doc.js'
import { userPrefs } from '../ctx/prefs.js'
import { services } from '../ctx/services.js'
import { isCover } from '../doc/cover.js'
import { PASTE_MENU, commands, listAround, listNow, runCommand, shortcutMap } from '../commands.js'
import { commandMenuItem } from './commandmenu.js'
import { officeRibbon } from './shell/ribbon/places.js'
import { openNoteById, findNote, canNest } from '../editor/notes.js'
import { systemMenuItems } from './notes/quicknotes.js'
import { currentSideNote, sideHeadItems } from './notes/sideheads.js'
import { isSideHead } from '../doc/notelook.js'
import { noteOpenPref } from './shell/docview.js'
const editModeNow = () => (userPrefs.prefs.writeLayout === 'pages' ? 'pages' : noteOpenPref())
import { moveMarkerBy } from '../editor/markermove.js'
import { menu } from '../ui/dom.js'
import { spellOn, takeNextMenu } from '../editor/spellcheck.js'
import { editPrintedFragment } from '../ui/pages/fragmentedit.js'
import { WORD_OFF } from '../word/wordmode.js'
import { CELL_PLACES } from '../commands/cellalign.js'
import { EDGE_MENU, TABLE_DELETE, TABLE_INSERT } from './shell/ribbon/tablegroups.js'
import { editorAt } from './editorat.js'
import { miniBarOver } from './minibar/bar.js'
import { colsActive, colsSettable } from '../doc/sections.js'
import { colsMenuItems } from '../editor/colstag.js'
import { pictureMenu, WRAP_MENU } from './pictures/menu.js'
import { refMenu } from './refmenu.js'
import { followLink } from '../editor/xref.js'
import { canTrack } from '../editor/track/dispatch.js'
import { hasChanges } from '../editor/track/resolve.js'

function command(id, prepare = () => true, options = {}) {
  const command = commands.get(id)
  if (!command || (docState.meta.word && WORD_OFF.has(id))) return null
  const run = () => {
    if (prepare()) runCommand(id)
  }
  return officeRibbon(userPrefs.prefs) ? commandMenuItem(id, { ...options, run }) : { label: command.name, run }
}

// כמו ב־Word: ההוספה, המחיקה והמיזוג, ואחריהם העיצוב והמידות
const TABLE_MENU = [
  ['הוספה', ...TABLE_INSERT],
  ['מחיקה', ...TABLE_DELETE],
  ['בחירה', 'table_select_cell', 'table_select_col', 'table_select_row', 'table_select_all'],
  ['מיזוג ופיצול', 'table_merge', 'table_split', 'table_split_table'],
  ['העברה', 'table_move_up', 'table_move_down', '-', 'table_move_right', 'table_move_left'],
  [
    'התאמה ופיזור',
    'table_fit_contents',
    'table_fit_window',
    'table_fit_fixed',
    '-',
    'table_even_rows',
    'table_even',
    '-',
    'table_row_split'
  ],
  [
    'עיצוב טבלה',
    'table_styles',
    'table_fill',
    'table_borders_dialog',
    '-',
    'table_header',
    'table_header_through',
    '-',
    'table_gridlines'
  ],
  ['גבולות', ...EDGE_MENU],
  ['יישור הטקסט בתא', ...CELL_PLACES, '-', 'table_turn', 'table_margins'],
  ['המרה וחישוב', 'table_to_text', 'table_formula']
]

/** מה נלחץ בעורך, והבחירה שהפקודות יפעלו עליה: מה שהיה מסומן, או המקום שנלחץ */
function aimAt(view, target, point) {
  const image = target.closest('.img-ed')
  const tab = docState.tab
  const initial = view.state
  const hit = point && view.posAtCoords({ left: point.x, top: point.y })
  const selection = initial.selection
  // בבחירת תאים יש טווח לכל תא
  const inside =
    !selection.empty && (!hit || selection.ranges.some(r => hit.pos >= r.$from.pos && hit.pos <= r.$to.pos))
  const prepare = () => {
    if (view.isDestroyed || !view.dom.isConnected || docState.tab !== tab || view.state.doc !== initial.doc)
      return false
    let sel = selection
    if (image) {
      let pos
      initial.doc.descendants((n, p) => {
        if (isPicture(n) && view.nodeDOM(p) === image) pos = p
      })
      if (pos == null) return false
      sel = NodeSelection.create(initial.doc, pos)
    } else if (hit && !inside) {
      sel = TextSelection.near(initial.doc.resolve(hit.pos))
    }
    if (sel && !view.state.selection.eq(sel)) view.dispatch(view.state.tr.setSelection(sel))
    view.focus()
    return true
  }
  return { view, target, image, initial, hit, selection, inside, prepare }
}

function editorItems({ view, target, image, initial, hit, selection, inside, prepare }) {
  const table = target.closest('td,th')
  const modern = officeRibbon(userPrefs.prefs)
  const keys = modern ? shortcutMap() : null
  const items = (...ids) =>
    ids.map(id =>
      id === '-'
        ? id
        : command(id, prepare, {
            state: initial,
            keys,
            check: !image && (!hit || inside),
            limit: !hit || inside || hit.pos === selection.head,
            disabled: (id === 'cut' || id === 'copy') && !image && !inside
          })
    )
  const box = target.closest('.wo-box')
  if (box)
    return [
      {
        label: box.classList.contains('wo-table') ? 'עריכת הטקסט בשורה' : 'עריכת תיבת טקסט',
        run: () => {
          box.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }))
        }
      },
      ...(docState.meta.word && !box.classList.contains('wo-table')
        ? [{ label: 'גלישת טקסט', sub: items(...WRAP_MENU) }]
        : []),
      ...items('copy', 'undo')
    ]
  const auto = refMenu(view, target)
  if (auto) return auto
  if (image)
    return [
      ...(modern ? [...items('cut', 'copy'), '-'] : []),
      ...pictureMenu(image.classList.contains('img-shape'), items)
    ]
  const note = view !== docState.view
  /** @typedef {{label:string,run:()=>void}} Action */
  /** @type {Array<Action | '-' | {label:string, sub:Array<Action | '-'>}>} */
  const base = items('cut', 'copy', 'paste')
  const submenu = (label, ...ids) => {
    const sub = items(...ids).filter(Boolean)
    if (sub.length) base.push({ label, sub })
  }
  base.push({
    label: 'אפשרויות הדבקה',
    sub: PASTE_MENU.map(id =>
      id === '-' ? id : { ...items(id)[0], label: commands.get(id).short || commands.get(id).name }
    )
  })
  // על שינוי שנרשם במעקב – כמו ב־Word
  const $at = initial.doc.resolve(hit ? hit.pos : selection.head)
  if (canTrack() && [$at.nodeBefore, $at.nodeAfter].some(n => n?.isInline && hasChanges(n)))
    base.push('-', ...items('change_accept', 'change_reject'))
  if (!modern) submenu('פעולות עריכה', 'undo', 'redo', 'select_all')
  base.push('-')
  const styleManager = {
    label: 'מנהל הסגנונות…',
    run: () => {
      if (prepare()) import('./styles/stylemanager.js').then(m => m.openStyleManager())
    }
  }
  const styleTools = () => {
    base.push(...items('font_dialog'))
    if (!note) base.push(...items('para_dialog'))
    submenu('עיצוב טקסט', 'mark_bold', 'mark_italic', 'mark_underline', 'clear_format')
    const own = !note && !docState.meta.leaflet
    const styles = items(...(own ? ['style_update', 'style_new', '-'] : []), 'format_reveal', 'styles_pane').filter(
      Boolean
    )
    if (own) styles.push(styleManager)
    if (styles.length) base.push({ label: 'סגנונות', sub: styles })
  }
  const list =
    !docState.meta.leaflet && (note ? listNow() : listAround(hit ? initial.doc.resolve(hit.pos) : selection.$from))
  if (spellOn() && hit && !inside && initial.doc.resolve(hit.pos).parent.isTextblock)
    base.push({ ...items('spell_suggest')[0], run: () => runCommand('spell_suggest'), key: 'Shift+לחיצה ימנית' }, '-')
  if (list) {
    const numbers = list.fmt === 'bullet' ? [] : ['list_from_one', 'list_continue', 'list_value']
    submenu('רשימה', ...numbers, 'list_sink', 'list_lift', 'list_levels', 'list_indents', 'list_none')
    base.push('-')
  }
  if (modern && !table) {
    styleTools()
    base.push('-')
  }
  if (note) {
    const head = currentSideNote()
    if (head) base.push({ label: 'עיצוב כותרות צד', sub: sideHeadItems(head) })
    base.push(...items('back_to_anchor', 'note_nested'))
    const from = docState.activeInner?.node.attrs.sys
    const others = from ? docState.meta.systems.filter(s => canNest(from, s.id)) : []
    if (others.length)
      base.push({
        label: 'ביאור מסוג אחר בתוך הביאור',
        sub: others.map(s => ({
          label: s.name,
          run: () => {
            if (prepare()) runCommand('note:' + s.id)
          }
        }))
      })
  }
  if (table) {
    for (const [label, ...ids] of TABLE_MENU) submenu(label, ...ids)
    base.push(...items('table_props', 'caption_add'))
    if (modern) {
      base.push('-')
      styleTools()
    }
  }
  if (!docState.meta.leaflet && !table && !note) {
    const series = usableSystems(docState.meta)
    // כל הסדרות בתפריט משנה אחד – כדי שהתפריט לא יתארך
    if (series.length)
      base.push({
        label: 'הוספת ביאור',
        sub: series.map(s => ({
          label: s.name,
          run: () => {
            if (prepare()) runCommand('note:' + s.id)
          }
        }))
      })
  }
  if (!note && !table && !docState.meta.leaflet && colsActive(docState.meta))
    base.push({ label: 'יישור טורים', run: () => runCommand('columns_align') })
  if (!note && !table && !docState.meta.leaflet && colsSettable(docState.meta))
    base.push({
      label: 'טורים לפסקה',
      sub: colsMenuItems().map(x =>
        x === '-'
          ? x
          : {
              ...x,
              run: () => {
                if (prepare()) x.run()
              }
            }
      )
    })
  const titlePage = /** @type {HTMLElement | null} */ (target.closest('section.titlepage'))
  if (titlePage) {
    base.push('-', ...items('title_gallery').map(it => it && { ...it, label: 'עיצוב דף השער…' }))
    if (isCover(titlePage.dataset.look || 'plain')) base.push(...items('cover_remove'))
  }
  if (!note && !table && !docState.meta.leaflet && editModeNow() === 'inline')
    submenu('תצוגת ביאורים', 'note_fold', 'note_open_all', 'note_close_all', 'note_fold_type')
  if (base.at(-1) !== '-') base.push('-')
  const $hit = hit ? initial.doc.resolve(hit.pos) : selection.$from
  const link = target.closest('a.ky-link')
  if (link)
    base.push(
      { label: 'פתיחת הקישור', run: () => followLink(link) },
      { ...items('link')[0], label: 'עריכת הקישור…' },
      ...items('link_remove'),
      '-'
    )
  if ([...$hit.marks(), ...($hit.nodeAfter?.marks || [])].some(m => m.type.name === 'comment'))
    submenu('הערת מגיה', 'comment_add', '-', 'comment_reply', 'comment_done', 'comment_delete')
  else base.push(...items('comment_add'))
  if (!link) base.push(...items('link'))
  if (!modern && !note) base.push(...items('para_dialog'))
  // כלים תורניים נשארים בהישג יד, אחרי כלי העריכה השכיחים.
  if (!table) submenu('הדגשת מילים ראשונות', 'lead_first', 'lead_more', 'lead_until', 'lead_off', 'body_notes')
  if (modern) {
    submenu('פעולות עריכה', 'undo', 'redo', 'select_all', 'select_style', 'select_similar')
  } else {
    submenu('עיצוב טקסט', 'mark_bold', 'mark_italic', 'mark_underline', 'font_dialog')
    base.push(...items('styles_pane'))
    if (!note && !docState.meta.leaflet) base.push(styleManager)
  }
  return base
}

function markerItems(id) {
  const tab = docState.tab
  const find = () => docState.tab === tab && findNote(docState.view.state.doc, id)
  const go = () => {
    if (!find()) return
    if (['pages', 'notes'].includes(userPrefs.prefs.view)) services.ui.setView('write')
    openNoteById(id)
  }
  const move = direction => () => {
    const mark = find(),
      view = docState.view
    if (!mark || !view.state.doc.resolve(mark.pos).parent.isTextblock) return
    view.focus()
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, mark.pos)))
    moveMarkerBy(view, direction)
  }
  /** @type {Array<'-' | {label:string, run?:Function, sub?:Array<unknown>}>} */
  const items = [{ label: 'פתיחת הביאור', run: go }]
  const mark = find()
  if (mark && isSideHead(docState.sys(mark.node.attrs.sys))) items.push('-', ...sideHeadItems(id), '-')
  if (mark && docState.view.state.doc.resolve(mark.pos).parent.isTextblock && !docState.meta.word)
    items.push({ label: 'הזזת הציון מילה קדימה', run: move(1) }, { label: 'הזזת הציון מילה אחורה', run: move(-1) })
  if (mark && userPrefs.prefs.uxNotes !== false) {
    const s = docState.meta.systems.find(system => system.id === mark.node.attrs.sys)
    if (s && !s.nestedOnly && usable(docState.meta, s.id))
      items.push({ label: 'מערכת ' + s.name, sub: systemMenuItems(s) })
  }
  if (docState.activeInner) items.push(command('back_to_anchor'))
  return items
}

function itemsAt(target, point) {
  const piece = target.closest('.pages-wrap .flow-piece')
  const marker = target.closest('.nref[data-nid],.nmark[data-nid]')
  if (marker) return markerItems(marker.dataset.nid)
  const sys = target.closest('.note-strip [data-sys],.pw-sys[data-sys]')
  const series = docState.meta.systems.find(s => s.id === sys?.dataset.sys)
  const head = target.closest('.pw-shead')
  if (series && (head || target.closest('.note-strip'))) {
    const more = head?.querySelector('.pw-smenu')
    return [
      more
        ? { label: 'מפריד וכותרות', run: () => more.click() }
        : { label: 'פתיחת ביאור · ' + series.name, run: () => runCommand('note:' + series.id) },
      command('systems_settings'),
      command('view_notes')
    ]
  }
  const editor = editorAt(target)
  if (editor) return editorItems(aimAt(editor, target, point))
  const row = target.closest('.pw-row[data-nid],.desk-card[data-nid]')
  if (row) return markerItems(row.dataset.nid)
  const frame = target.closest('.ly-frame')
  if (frame && docState.meta.leaflet) {
    const tab = docState.tab
    const select = () => {
      if (docState.tab !== tab || !services.leaflet.frame(frame.dataset.id)) return false
      services.leaflet.select(frame.dataset.id)
      return true
    }
    const ids = ['ly_dup', 'ly_lock', 'ly_front', 'ly_back', 'ly_wrap']
    if (frame.dataset.type === 'text') ids.push('ly_continue', 'ly_link')
    return ids.map(id => command(id, select))
  }
  if (target.closest('.ly-scroll'))
    return ['ly_text', 'ly_image', 'ly_page_add', 'ly_zoom_fit', 'print'].map(id => command(id))
  if (target.closest('.pages-wrap'))
    return [
      piece ? { label: 'תיקון הטקסט בקטע', run: () => editPrintedFragment(piece) } : null,
      ...['print_book_pages', 'preflight', 'layout_settings', 'view_write'].map(id => command(id))
    ]
  if (target.closest('.paper,.pw-w'))
    return ['standard_page', 'check_page_objects', 'print_write_pages', 'print_book_pages'].map(id => command(id))
  if (target.closest('.style-cards')) {
    const card = target.closest('.style-card')
    return card
      ? [
          { label: 'החלת הסגנון', run: () => card.querySelector('.sty-item').click() },
          { label: 'עריכת הסגנון', run: () => card.querySelector('.style-edit').click() }
        ]
      : []
  }
  if (target.closest('.desk-main')) return ['view_write', 'systems_settings'].map(id => command(id))
  return []
}

export function installContextMenus() {
  function show(event, keyboard = false) {
    if (
      (event.shiftKey && !keyboard) ||
      event.defaultPrevented ||
      !docState.meta ||
      !event.target.closest ||
      event.target.closest('input,textarea,select,.dlg,.menu,.docx-preview')
    )
      return
    const target = event.target
    if (target.closest('.ProseMirror') && !keyboard && takeNextMenu()) return
    const point = keyboard || (!event.clientX && !event.clientY) ? null : { x: event.clientX, y: event.clientY }
    const items = itemsAt(target, point).filter(Boolean)
    if (!items.length) return
    event.preventDefault()
    let anchor = point || target
    if (!point) {
      const view = editorAt(target)
      if (view) {
        const rect = view.coordsAtPos(view.state.selection.head)
        anchor = {
          x: Math.max(8, Math.min(innerWidth - 8, rect.right)),
          y: Math.max(8, Math.min(innerHeight - 8, rect.bottom))
        }
      }
    }
    const opened = menu(anchor, items, { commandRows: officeRibbon(userPrefs.prefs) })
    // סרגל צף מעל התפריט – רק מעל התפריט של טקסט או תמונה, לא של ציון, תוכן עניינים וכדומה
    if (point && items.some(item => item.commandId === 'cut'))
      miniBarOver(opened, aimAt(editorAt(target), target, point))
  }
  document.addEventListener('contextmenu', event => show(event))
  document.addEventListener('keydown', event => {
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) show(event, true)
  })
}
