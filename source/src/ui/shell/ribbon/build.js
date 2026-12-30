import { officeButton, officeRows } from './office.js'
import { rowCount } from '../visual-flags.js'
import { wordCommandLimit } from '../../../commands/availability.js'
import { taskLabel } from './catalog.js'
import {
  activeCommand,
  selectionKind,
  CONTEXT_GROUPS,
  SELECTION_GROUPS,
  paraColsContext,
  groupHint
} from './selection.js'
import { singleGroup, tabPicker, groupPicker } from './compact.js'
import { atlas } from './toolMap.js'
import { visibleGroups, isNotesGroup, itemCommands, orderedGroups } from './groups.js'
import { TABLE_KEEP, TABLE_ORDER, TABLE_PANELS } from './tablegroups.js'
import { showFontPicker } from '../../fontpicker.js'
import { fitWorkspace } from './workspace.js'
import { modernArrangement } from './arrangement.js'
import { officeRibbon, familiarPlaces, placesOn, placeLabel } from './places.js'
import { FIRST_LINE, OWN_TABS } from './familiar.js'
// בניית הסרגל: לשוניות, כפתורי פקודה ותפריטים
import { cmdIcon, glyph, officeLook, uiIcon } from '../../icons.js'
import { el } from '../../../util.js'
import { docState } from '../../../ctx/doc.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { services } from '../../../ctx/services.js'
import { events } from '../../../ctx/events.js'
import { commands, runCommand, shortcutMap } from '../../../commands.js'
import { menu } from '../../dom.js'
import { commandMenuItem } from '../../commandmenu.js'
import { qaList } from '../quick-access.js'
import { keyName } from '../../../editor/notes.js'
import { MERGED_TABS } from './tabs.js'
import {
  visibleTabs,
  labelOf,
  iconHtml,
  isLibIcon,
  explodeMenu,
  saveCustom,
  takeOut,
  locate,
  groupTokens,
  keyOf
} from './custom.js'
import { editCommandDlg, editMenuDlg, moveDlg } from '../../dialogs/uicust.js'
import { special, updateActive } from './special.js'
import { fitTabs } from '../narrow.js'
import { fileAsScreen, openBackstage } from '../backstage.js'
import { arrangeRows } from './rows.js'

// מראה אופיס: החץ הקטן בשם הקבוצה פותח את החלון שלה
const LAUNCHERS = {
  h_clip: 'clip_history',
  h_font: 'font_dialog',
  h_para: 'para_dialog',
  h_indent: 'para_dialog',
  t_para: 'para_dialog',
  h_style: 'styles_pane',
  i_img: 'image_props',
  l_cols: 'columns_dialog',
  l_sections: 'columns_document',
  l_orientation: 'page_setup',
  l_header: 'header_footer',
  h_cols: 'columns_dialog',
  l_more: 'layout_settings',
  n_cfg: 'systems_settings',
  ref_contents: 'toc_options',
  ref_notes: 'footnote_dialog',
  r_cmt: 'comment_list'
}

export function buildRibbon(tabsEl, bodyEl) {
  const prefs = userPrefs.prefs
  if (MERGED_TABS[prefs.ribbonTab]) prefs.ribbonTab = MERGED_TABS[prefs.ribbonTab]
  if (prefs.ribbonTab === 'file' && fileAsScreen(prefs)) prefs.ribbonTab = 'home'
  let preferred = null
  let contextMode = ''
  let renderingTabs = false
  const recentGroup = new Map()
  let wasNarrow = singleGroup()
  events.on('reveal-command', ({ tab, group }) => reveal(tab, group))
  const context = el('button', { class: 'rtab va-context', onmousedown: e => e.preventDefault() })
  const noteTools = el(
    'button',
    {
      class: 'rtab va-note-tools',
      hidden: true,
      onmousedown: e => e.preventDefault(),
      onclick: () => openContextPanel('note')
    },
    'כלי ביאור'
  )
  // בסידור המוכר כלי הטבלה מוצגים לבדם בשתי לשוניות, "עיצוב טבלה" ו"פריסת טבלה", כמו ב־Word; בסטודיו כך מוצג כל הקשר
  const tableTabs = () => familiarPlaces(prefs) && !modernArrangement(prefs)
  const ownPanel = kind => modernArrangement(prefs) || (kind in TABLE_PANELS && tableTabs())
  const kindOf = mode => (mode in TABLE_PANELS ? 'table' : mode)
  const tableLayout = el('button', {
    class: 'rtab va-context va-table-layout',
    hidden: true,
    onmousedown: e => e.preventDefault(),
    onclick: () => openContextPanel('tablelayout')
  })
  function openContextPanel(kind) {
    contextMode = contextMode === kind ? '' : kind
    prefs.ribbonCollapsed = false
    const target = { table: 'i_tbl', tablelayout: 'i_tlay', image: 'i_img', note: 'n_nav' }[contextMode]
    preferred = target || null
    renderTabs()
    renderBody()
    if (target && !tableTabs()) bodyEl.querySelector('[data-g="' + target + '"]')?.classList.add('va-target')
  }
  const reveal = (tab, id) => {
    if (CONTEXT_GROUPS[id] === 'table' && ownPanel('table') && selectionKind() === 'table') {
      const panel = tableTabs() && TABLE_PANELS.tablelayout.includes(id) ? 'tablelayout' : 'table'
      if (contextMode !== panel) openContextPanel(panel)
      return
    }
    if (prefs.uxNavigation !== false && !modernArrangement(prefs)) {
      const hint = groupHint(id)
      if (hint) return services.toast(hint)
    }
    preferred = id
    selectTab(tab)
    const target = [...bodyEl.children].find(g => g.dataset.g === id)
    if (target) {
      target.classList.add('va-target')
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    } else if (prefs.uxNavigation !== false) services.toast('הקבוצה אינה מוצגת בסרגל הנוכחי')
  }
  function syncContext() {
    const kind = selectionKind()
    const chosen = String(paraColsContext())
    if (
      context.dataset.kind === kind &&
      context.dataset.chosen === chosen &&
      context.dataset.studio === String(modernArrangement(prefs))
    )
      return
    const chosenChanged = context.dataset.chosen !== chosen
    context.dataset.chosen = chosen
    const closePanel = !!contextMode && (kindOf(contextMode) !== kind || !ownPanel(contextMode))
    if (closePanel) contextMode = ''
    context.dataset.studio = String(modernArrangement(prefs))
    context.dataset.kind = kind
    context.hidden = !kind
    context.title = kind === 'note' ? 'חזרה לטקסט (Esc)' : ''
    context.textContent =
      { note: 'חזרה לטקסט', image: 'כלי תמונה', table: tableTabs() ? 'עיצוב טבלה' : 'כלי טבלה' }[kind] || ''
    tableLayout.hidden = kind !== 'table' || !tableTabs()
    tableLayout.textContent = tableLayout.hidden ? '' : 'פריסת טבלה'
    noteTools.hidden = kind !== 'note' || !modernArrangement(prefs)
    context.onclick = () => {
      if (kind === 'note') return runCommand('back_to_anchor')
      if (kind && ownPanel(kind)) return openContextPanel(kind)
      const gid = kind === 'image' ? 'i_img' : 'i_tbl'
      const tab = visibleTabs().find(t => t.groups.some(g => g.id === gid))
      if (!tab || prefs.ribbon.hidden.includes(gid)) return runCommand('palette')
      reveal(tab.id, gid)
    }
    const contextGroups =
      !modernArrangement(prefs) &&
      visibleTabs()
        .find(t => t.id === prefs.ribbonTab)
        ?.groups.some(g => g.id in CONTEXT_GROUPS || (chosenChanged && g.id in SELECTION_GROUPS))
    if (closePanel && !renderingTabs) {
      renderTabs()
      renderBody()
    } else if (contextGroups && !renderingTabs) renderBody()
    requestAnimationFrame(() => fitNow())
  }
  events.on('selection', syncContext)
  document.addEventListener('focusin', () => queueMicrotask(syncContext))
  // בפתיחה בלחיצה הראשונה הכפתור נבנה מחדש. הלחיצה השנייה באותו רצף לא תקפל שוב.
  let expandedByClick = null
  function toggleRibbon() {
    prefs.ribbonCollapsed = !prefs.ribbonCollapsed
    userPrefs.savePrefs()
    renderTabs()
    renderBody()
    docState.activeView()?.focus()
  }
  document.addEventListener('keydown', e => {
    if (e.key !== 'F1' || !e.ctrlKey || e.shiftKey || e.altKey || e.metaKey || e.repeat || e.defaultPrevented) return
    if (
      !officeRibbon(prefs) ||
      !tabsEl.offsetHeight ||
      document.querySelector('.dlg, .backstage, .palette, .sg-pop') ||
      shortcutMap()['Mod-F1']
    )
      return
    e.preventDefault()
    toggleRibbon()
  })
  document.addEventListener('keydown', e => {
    if (!e.ctrlKey || !e.shiftKey || e.altKey || e.metaKey || e.repeat || e.defaultPrevented || e.isComposing) return
    const font = e.code === 'KeyF'
    if (!font && e.code !== 'KeyP') return
    if (
      !officeRibbon(prefs) ||
      !tabsEl.offsetHeight ||
      !docState.activeView()?.hasFocus() ||
      shortcutMap()[font ? 'Mod-Shift-f' : 'Mod-Shift-p'] ||
      document.querySelector('.dlg,.backstage,.palette')
    )
      return
    const selector = font ? 'select[data-k=font]' : 'input[data-k=size]'
    const field = () => [...bodyEl.querySelectorAll(selector)].find(n => n.offsetWidth && !n.disabled)
    if (
      !field() &&
      visibleTabs().some(t => t.id === 'home' && t.groups.some(g => g.id === 'h_font')) &&
      !prefs.ribbon.hidden.includes('h_font')
    ) {
      preferred = 'h_font'
      selectTab('home')
    }
    const input = field()
    if (!input) return
    e.preventDefault()
    if (font) showFontPicker(input)
    else {
      input.focus()
      input.select()
    }
  })
  function renderTabs() {
    renderingTabs = true
    tabsEl.innerHTML = ''
    // קיפול הסרגל נשמר בין הפעלות; חצים עוברים בין הלשוניות
    document.body.classList.toggle('office-active', officeRibbon(prefs))
    const shown = visibleTabs()
    const navigation = prefs.uxNavigation !== false
    document.body.classList.toggle('ux-navigation', navigation)
    document.body.classList.toggle('ribbon-studio', modernArrangement(prefs))
    if (!ownPanel(contextMode)) contextMode = ''
    if (!shown.some(t => t.id === prefs.ribbonTab)) {
      prefs.ribbonTab =
        prefs.ribbonTab === 'headings' && shown.some(t => t.id === 'torah')
          ? 'torah'
          : shown.find(t => t.id === 'home')?.id || shown[0]?.id || 'home'
    }
    if (singleGroup()) tabsEl.append(tabPicker(shown, prefs.ribbonTab, selectTab))
    const own = familiarPlaces(prefs) ? OWN_TABS : []
    shown.forEach((t, index) => {
      const active = !contextMode && prefs.ribbonTab === t.id
      const button = el(
        'button',
        {
          class: 'rtab' + (active ? ' active' : '') + (own.includes(t.id) ? ' rtab-own' : ''),
          'data-tab': t.id,
          'aria-expanded': String(active && !prefs.ribbonCollapsed),
          'aria-current': active ? 'page' : null,
          ondblclick: e => {
            if (
              officeRibbon(prefs) &&
              active &&
              t.id !== 'file' &&
              e.currentTarget.isConnected &&
              expandedByClick !== t.id
            ) {
              e.preventDefault()
              toggleRibbon()
            }
          },
          onclick: e => {
            if (prefs.ribbonCollapsed || e.detail !== 2) expandedByClick = prefs.ribbonCollapsed ? t.id : null
            if (t.id === 'file' && officeLook() && fileAsScreen(prefs)) return openBackstage(t, () => selectTab('file'))
            preferred = null
            const now = !contextMode && prefs.ribbonTab === t.id
            const mouse = officeRibbon(prefs) && e.detail > 0
            if (now && !prefs.ribbonCollapsed && officeRibbon(prefs)) {
              if (mouse) docState.activeView()?.focus()
              return
            }
            contextMode = ''
            prefs.ribbonCollapsed = now && !prefs.ribbonCollapsed
            prefs.ribbonTab = t.id
            userPrefs.savePrefs()
            renderTabs()
            renderBody()
            if (mouse) docState.activeView()?.focus()
            else tabsEl.querySelector('[data-tab="' + t.id + '"]')?.focus({ preventScroll: true })
          }
        },
        t.name
      )
      button.onkeydown = e => {
        const next = { ArrowLeft: index + 1, ArrowRight: index - 1, Home: 0, End: shown.length - 1 }[e.key]
        if (next === undefined) return
        e.preventDefault()
        const available = [...tabsEl.querySelectorAll('[data-tab]:not([hidden])')]
        const here = available.indexOf(button)
        const dest = { ArrowLeft: here + 1, ArrowRight: here - 1, Home: 0, End: available.length - 1 }[e.key]
        available[(dest + available.length) % available.length]?.focus()
      }
      tabsEl.append(button)
    })
    tabsEl.append(
      el(
        'button',
        {
          class: 'rtab va-map',
          title: 'מפת הכלים וחיפוש לפי תחום (כל הפקודות)',
          onmousedown: e => e.preventDefault(),
          onclick: () => atlas(visibleTabs(), prefs.ribbonTab, prefs, reveal)
        },
        'מפת הכלים'
      )
    )
    tabsEl.append(context, tableLayout, noteTools)
    syncContext()
    const press = (button, on) => {
      button.classList.toggle('active', on)
      button.setAttribute('aria-pressed', String(on))
    }
    press(context, !!contextMode && !['note', 'tablelayout'].includes(contextMode))
    press(tableLayout, contextMode === 'tablelayout')
    press(noteTools, contextMode === 'note')
    tabsEl.append(el('span', { class: 'rtab-spacer' }))
    // סרגל הביאורים יושב בשורת הלשוניות (במקום שורה נפרדת מתחת לרצועה)
    if (docState.noteStripTop) tabsEl.append(docState.noteStripTop)
    tabsEl.append(
      el(
        'button',
        {
          class: navigation ? 'rtab ux-find-command' : 'rtab rtab-ic',
          title: navigation ? 'חיפוש פקודה (F2)' : 'פלטת פקודות (F2)',
          'aria-label': navigation ? 'חיפוש פקודה (F2)' : 'פלטת פקודות',
          onclick: () => runCommand('palette')
        },
        navigation ? [el('span', {}, 'חיפוש פקודה '), 'F2'] : '⌘'
      )
    )
    tabsEl.append(
      el(
        'button',
        {
          class: 'rtab rtab-ic rtab-gear',
          title: 'הגדרות',
          'aria-label': 'הגדרות',
          onclick: () => runCommand('settings')
        },
        '⚙'
      )
    )
    if (officeRibbon(prefs)) {
      const caption = prefs.ribbonCollapsed ? 'הצגת רצועת הכלים' : 'קיפול רצועת הכלים'
      tabsEl.append(
        el(
          'button',
          {
            type: 'button',
            class: 'ribbon-toggle',
            title: caption + ' (Ctrl+F1)',
            'aria-label': caption,
            'aria-expanded': String(!prefs.ribbonCollapsed),
            onmousedown: e => e.preventDefault(),
            onclick: toggleRibbon
          },
          prefs.ribbonCollapsed ? '⌄' : '⌃'
        )
      )
    }
    renderingTabs = false
    requestAnimationFrame(fitNow) // חלון צר – "עוד ▾" במקום גלילה (ui/shell/narrow.js)
    if (docState.noteStripTop) stripWidth.observe(docState.noteStripTop)
  }
  const selectTab = id => {
    contextMode = ''
    prefs.ribbonTab = id
    prefs.ribbonCollapsed = false
    userPrefs.savePrefs()
    renderTabs()
    renderBody()
  }
  const fitNow = () => {
    if (!singleGroup()) fitTabs(tabsEl, selectTab)
  }
  // סרגל ההערות מתרחב גם בלי שהלשוניות נבנות מחדש: כיתוב שהתעדכן, כניסה להערה
  const stripWidth = new ResizeObserver(() => requestAnimationFrame(fitNow))
  let fitTimer = 0
  window.addEventListener('resize', () => {
    clearTimeout(fitTimer)
    fitTimer = setTimeout(() => {
      if (wasNarrow !== singleGroup()) {
        wasNarrow = singleGroup()
        renderTabs()
      }
      fitNow()
      renderBody()
    }, 150)
  })
  function renderBody() {
    document.body.classList.toggle('compact-ribbon', prefs.compactRibbon)
    document.body.classList.toggle('ribbon-rows-3', rowCount(prefs) === 3)
    bodyEl.classList.remove('office-dense')
    bodyEl.classList.toggle('collapsed', !!prefs.ribbonCollapsed)
    const office = officeRibbon(prefs)
    document.body.classList.toggle('office-active', office)
    bodyEl.innerHTML = ''
    bodyEl.classList.add('ribbon-fit')
    bodyEl.onkeydown = null
    const vt = visibleTabs(),
      t = vt.find(x => x.id === prefs.ribbonTab) || vt.find(x => x.id === 'home') || vt[0] || { id: 'home', groups: [] }
    let groups = t.groups
    // Contextual groups expose existing commands only; never modify the selection,
    // document, or the user's saved ribbon layout.
    if (contextMode) {
      const groupId = contextMode === 'image' ? 'i_img' : contextMode in TABLE_PANELS ? 'i_tbl' : 'n_nav'
      const target = vt.flatMap(tab => tab.groups).find(g => g.id === groupId)
      const contextGroups =
        contextMode === 'note'
          ? vt.flatMap(tab => tab.groups).filter(g => ['n_nav', 'n_add', 'n_desk', 'n_move', 'n_edit'].includes(g.id))
          : contextMode in TABLE_PANELS
            ? orderedGroups(
                vt
                  .flatMap(tab => tab.groups)
                  .filter(g =>
                    tableTabs() ? TABLE_PANELS[contextMode].includes(g.id) : CONTEXT_GROUPS[g.id] === 'table'
                  ),
                TABLE_ORDER
              )
            : target
              ? [target]
              : []
      groups = contextGroups
        .filter(g => !prefs.ribbon.hidden.includes(g.id))
        .map(g => {
          if (g !== target || contextMode === 'note' || !modernArrangement(prefs)) return g
          const available = new Set(g.items.flatMap(itemCommands))
          const shortcuts =
            contextMode === 'table'
              ? [
                  'table_row_before',
                  'table_row',
                  'table_col_before',
                  'table_col',
                  'table_merge',
                  'table_split',
                  'table_delrow',
                  'table_delcol',
                  'table_delete'
                ]
              : ['image_anchor_para', 'image_anchor_top', 'image_anchor_bottom']
          const extras = shortcuts.filter(
            id => available.has(id) && !g.items.some(i => typeof i === 'string' && i.split(':')[0] === id)
          )
          return { ...g, items: [...g.items, '|', ...extras.map(id => id + ':lbl')] }
        })
    }
    bodyEl.classList.toggle('studio-context', !!contextMode && modernArrangement(prefs))
    if (!contextMode && t.id === 'all') {
      const byGroup = {}
      for (const c of commands.values()) (byGroup[c.group] = byGroup[c.group] || []).push(c.id)
      groups = Object.entries(byGroup).map(([g, ids]) => ({
        id: 'all_' + g,
        name: g,
        items: ids.map(i => i + ':lbl')
      }))
    }
    groups = visibleGroups(contextMode || t.id, groups, prefs)
    if (!modernArrangement(prefs) && !contextMode) {
      groups = groups.filter(g => !groupHint(g.id) && !(CONTEXT_GROUPS[g.id] === 'table' && ownPanel('table')))
    }
    for (const g of groups) {
      const body = el('div', { class: 'rgroup-body' })
      for (const it of g.items) {
        let node = renderItem(it, g)
        if (node && office && !prefs.ribbonCustom?.groups?.[g.id]) node = officeButton(node, it, g.id)
        if (node) {
          if ((g.id === 'h_font' || g.id === 'h_para') && !prefs.ribbonCustom?.groups?.[g.id]) {
            const primary = familiarPlaces(prefs)
              ? FIRST_LINE[g.id]
              : g.id === 'h_font'
                ? ['@font', '@size', 'font_grow', 'font_shrink', 'font_dialog']
                : ['@paragraphActions', 'align_right', 'align_center', 'align_left', 'align_justify', 'last_center']
            node.dataset.line = primary.includes(typeof it === 'object' ? it.menu : it) ? '1' : '2'
          }
          body.append(node)
        }
      }
      if (office && g.id === 'h_para' && !prefs.ribbonCustom?.groups?.[g.id]) officeRows(body)
      // קבוצה שכל הפקודות בה שייכות למודול כבוי – לא מוצגת
      if (!body.querySelector('button, select, input')) continue
      const title = el('div', { class: 'rgroup-title' }, g.name)
      const launch = LAUNCHERS[g.id] && commands.get(LAUNCHERS[g.id])
      if (launch)
        title.append(
          el('button', {
            type: 'button',
            class: 'rg-launch',
            title: launch.name,
            'aria-label': launch.name,
            html: uiIcon('launcher'),
            onmousedown: e => e.preventDefault(),
            onclick: () => runCommand(launch.id)
          })
        )
      const ge = el('div', { class: 'rgroup', 'data-g': g.id }, body, title)
      ge._group = g
      bodyEl.append(ge)
    }
    if (contextMode && !bodyEl.children.length)
      bodyEl.append(el('button', { class: 'rb lblb', onclick: () => runCommand('palette') }, 'חיפוש כלים לפי בחירה'))
    arrangeRows(bodyEl)
    const priority = t.groups
      .filter(group => group.compactPriority)
      .sort((a, b) => a.compactPriority - b.compactPriority)
      .map(g => g.id)
    // An explicit placement on the right should also keep the note controls visible.
    if (contextMode in TABLE_PANELS) priority.unshift(...TABLE_KEEP)
    if (prefs.notesSide === 'right') priority.unshift(...groups.filter(isNotesGroup).map(g => g.id))
    if (singleGroup() && bodyEl.querySelector('.rgroup'))
      groupPicker(bodyEl, contextMode || t.id, preferred, recentGroup)
    else fitWorkspace(bodyEl, priority, preferred)
    preferred = null
    updateActive()
  }
  // לשונית "עלון" רק בעלון – נבחרת לבד במעבר לעלון, וחוזרים ל"בית" ביציאה ממנו
  let wasLeaflet = null
  events.on('tab', () => {
    const lf = !!docState.meta?.leaflet
    if (lf === wasLeaflet) return
    if (wasLeaflet !== null || lf) {
      if (lf) prefs.ribbonTab = 'leaflet'
      else if (prefs.ribbonTab === 'leaflet') prefs.ribbonTab = 'home'
    }
    wasLeaflet = lf
    renderTabs()
    renderBody()
  })
  renderTabs()
  renderBody()
  events.on('selection', updateActive)
  events.on('meta', renderBody)
  events.on('ribbon', () => {
    renderTabs()
    renderBody()
  })
  events.on('notestrip', renderBody)
  return { renderBody }
}

export { setNotesSide, notesSideItem } from './notes-side.js'

function cmdButton(id, mode, groupId) {
  const c = commands.get(id)
  if (!c) return null
  if (userPrefs.prefs.ribbon.hidden.includes(id)) return null
  const keys = shortcutMap()
  const k = Object.entries(keys).find(([, v]) => v === id)
  const navigation = userPrefs.prefs.uxNavigation !== false
  const name = (navigation && taskLabel(id)) || c.name
  const title =
    (labelOf(id).name ? labelOf(id).name + ' – ' : '') +
    name +
    (k ? '  (' + keyName(k[0]) + ')' : '') +
    (c.desc ? '\n' + c.desc : '')
  const b = el('button', {
    class: 'rb' + (mode === 'big' ? ' big' : ''),
    title,
    'aria-label': (navigation && labelOf(id).name) || name,
    'data-cmd': id
  })
  // שם וסמל אישיים (עיצוב הממשק)
  const lab = labelOf(id),
    ic = lab.icon ? iconHtml(lab.icon) : null,
    nm =
      lab.name ||
      (navigation && taskLabel(id)) ||
      (placesOn(userPrefs.prefs) && placeLabel(id)) ||
      c.short ||
      shortName(c.name)
  if (mode === 'big')
    b.append(el('span', { class: 'ic', html: ic ?? cmdIcon(c, '•') }), el('span', { class: 'lbl' }, nm))
  else if (mode === 'lbl') {
    b.classList.add('lblb')
    const h = ic ?? cmdIcon(c)
    // מראה אופיס: כפתור עם אייקון מצויר – אייקון בלבד, השם בחלונית המעבר; בקבוצות שבהן גם Word מציג שם – גם שם
    if (navigation && ['note_nested', 'back_to_anchor', 'link_remove', 'fixed_format'].includes(id))
      b.classList.add('ux-label')
    else if (officeLook() && /^\s*<svg/.test(h) && !LABELED_GROUPS.includes(groupId) && !placesOn(userPrefs.prefs))
      b.classList.add('icon-only')
    b.append(el('span', { class: 'ic-s', html: h }), el('span', { class: 'lbl' }, nm))
  }
  // שם אישי נכנס כטקסט, לא כ־HTML (הוא יכול להגיע מקובץ עיצוב ממשק שמייבאים)
  else {
    const h = ic ?? cmdIcon(c)
    if (h) b.innerHTML = h
    else b.textContent = lab.name || c.name
    if (!b.textContent.trim()) b.setAttribute('aria-label', c.name)
  } // כפתור אייקון בלבד – שם לקורא מסך
  b.addEventListener('mousedown', e => e.preventDefault())
  b.addEventListener('click', () => runCommand(id))
  b.addEventListener('contextmenu', e => {
    e.preventDefault()
    const quick = officeRibbon(userPrefs.prefs)
    const inQA = quick && qaList().includes(id)
    menu({ x: e.clientX, y: e.clientY }, [
      ...(quick
        ? [
            {
              label: inQA ? 'הסרה מסרגל הגישה המהירה' : 'הוספה לסרגל הגישה המהירה',
              run: () => {
                const current = qaList()
                userPrefs.prefs.qa = inQA ? current.filter(x => x !== id) : [...new Set([...current, id])]
                userPrefs.savePrefs()
                events.emit('qa')
              }
            },
            '-'
          ]
        : []),
      { label: 'שינוי שם וסמל…', run: () => editCommandDlg(id, groupId) },
      { label: 'העברה לקבוצה או לתפריט אחר…', run: () => moveDlg(id, c.name) },
      {
        label: 'הסרה מהקבוצה',
        run: () => {
          const i = groupTokens(groupId).findIndex(t => keyOf(t) === id)
          if (i >= 0) takeOut({ kind: 'group', id: groupId, index: i })
          else if (navigation && groupId === 'i_refs' && id === 'link_remove') takeOut(locate(id))
          else return
          saveCustom()
        }
      },
      '-',
      {
        label: 'הסתרת הכפתור מהסרגל',
        run: () => {
          userPrefs.prefs.ribbon.hidden.push(id)
          userPrefs.savePrefs()
          events.emit('ribbon')
        }
      },
      {
        label: 'הסתרת הקבוצה',
        run: () => {
          userPrefs.prefs.ribbon.hidden.push(groupId)
          userPrefs.savePrefs()
          events.emit('ribbon')
        }
      },
      { label: 'התאמת הסרגל…', run: () => services.ui.settings('ui') }
    ])
  })
  return b
}
const LABELED_GROUPS = ['h_cols', 'l_cols', 'l_sections', 'h_edit', 'i_pages', 'i_refs', 'i_struct', 'i_tbl', 'i_tlay']

function shortName(n) {
  return (
    n
      .replace(/^(סגנון|תבנית עימוד|טבלה): /, '')
      .replace(/ \(.*\)$/, '')
      // "…" בשם הפקודה מסמן שנפתח חלון; ברצועה הוא נראה כמו תווית קטועה
      .replace(/…$/, '')
      .split(' ')
      .slice(0, 4)
      .join(' ')
  )
}

// השם בתוך תפריט: בלי מה שכבר כתוב על הכפתור שפתח אותו
const inMenu = name =>
  name.replace(/^(טבלה|עריכת ביאורים|סימן מים|מספרי שורות|כיוון העמוד|טורים לחיבור|מספר עמוד): /, '')

function menuButton(it, g) {
  const keys = shortcutMap()
  const b = el('button', {
    class: 'rb' + (it.big ? ' big' : ' lblb') + ' has-menu',
    title: it.menu,
    'data-menu-items': it.items
      .filter(id => id !== '-' && commands.has(id) && !userPrefs.prefs.ribbon.hidden.includes(id))
      .join(' '),
    'aria-label': it.menu,
    'aria-haspopup': 'menu'
  })
  // סמלי התפריטים המובנים הם HTML מכוון; סמל של תפריט אישי מקובץ מיובא מנוקה ב־importData (custom.js)
  const gl = s => (isLibIcon(s) ? iconHtml(s) : glyph(s))
  if (it.big)
    b.append(el('span', { class: 'ic', html: gl(it.icon) || '▾' }), el('span', { class: 'lbl' }, it.menu + ' ▾'))
  else {
    // מראה אופיס: תפריט בלי סמל משלו מקבל את האייקון של הפקודה הראשונה בו, בלי השם ("עוד" נשאר מילה)
    const first = !it.named && !it.icon && officeLook() && it.menu !== 'עוד' && commands.get(it.items?.[0])
    const ownIcon = first ? cmdIcon(first) : ''
    if (/^\s*<svg/.test(ownIcon)) {
      b.classList.add('icon-only')
      b.append(
        el('span', { class: 'ic-s', html: ownIcon }),
        el('span', { class: 'lbl' }, it.menu),
        el('span', { class: 'mchev' }, '▾')
      )
    } else {
      if (it.icon) b.append(el('span', { class: 'ic-s', html: gl(it.icon) }))
      b.append(el('span', { class: 'lbl' }, it.short ? '▾' : it.menu + ' ▾'))
    }
  }
  // תפריט אמיתי (לא קבוצה מקופלת) – לחיצה ימנית לעריכה
  if (it.mid)
    b.addEventListener('contextmenu', e => {
      e.preventDefault()
      menu({ x: e.clientX, y: e.clientY }, [
        { label: 'שם, סמל וגודל התפריט…', run: () => editMenuDlg(it.mid) },
        {
          label: 'פירוק התפריט לכפתורים',
          run: () => {
            const w = locate('m:' + it.mid)
            if (w) {
              explodeMenu(w.id, it.mid)
              saveCustom()
            }
          }
        },
        { label: 'העברה לקבוצה אחרת…', run: () => moveDlg('m:' + it.mid, it.menu) },
        { label: 'עריכת התוכן בהתאמת הסרגל…', run: () => services.ui.settings('ui') }
      ])
    })
  b.addEventListener('mousedown', e => e.preventDefault())
  b.addEventListener('click', () =>
    menu(
      b,
      it.items
        .map(id => {
          if (id === '-') return '-'
          if (userPrefs.prefs.ribbon.hidden.includes(id)) return null
          const c = commands.get(id)
          if (!c) return null
          const k = Object.entries(keys).find(([, v]) => v === id)
          const on = activeCommand(c, docState.view?.state)
          const lab = labelOf(id)
          if (officeRibbon(userPrefs.prefs))
            return commandMenuItem(id, {
              keys,
              label: lab.name || inMenu(c.name),
              icon: lab.icon ? iconHtml(lab.icon) : cmdIcon(c),
              note: it.notes ? c.desc : ''
            })
          return {
            commandId: id,
            html:
              '<span class="mi-ic">' +
              (on ? '✓' : lab.icon ? iconHtml(lab.icon) : cmdIcon(c)) +
              '</span> ' +
              (lab.name ? iconHtml(lab.name) : inMenu(c.name)),
            title: wordCommandLimit(id, docState) || c.desc || '',
            key: k ? keyName(k[0]) : '',
            run: () => runCommand(id)
          }
        })
        .filter(Boolean),
      { commandRows: officeRibbon(userPrefs.prefs) }
    )
  )
  return b
}

function renderItem(it, g) {
  if (typeof it === 'object') return menuButton(it, g)
  if (it === '|') return el('span', { class: 'rsep' })
  if (it.startsWith('@')) return special(it.slice(1), g)
  const [id, mode] = it.split(':')
  return cmdButton(id, mode, g.id)
}
