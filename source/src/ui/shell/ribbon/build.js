// בניית הסרגל: לשוניות, כפתורי פקודה ותפריטים
import { cmdIcon, glyph, officeLook, uiIcon } from '../../icons.js'
import { el } from '../../../util.js'
import { docState } from '../../../ctx/doc.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { services } from '../../../ctx/services.js'
import { events } from '../../../ctx/events.js'
import { commands, runCommand, shortcutMap } from '../../../commands.js'
import { menu } from '../../dom.js'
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
import { openBackstage } from '../backstage.js'
import { arrangeRows } from './rows.js'

// מראה אופיס: החץ הקטן בשם הקבוצה פותח את החלון שלה
const LAUNCHERS = {
  h_font: 'font_dialog',
  h_para: 'para_dialog',
  h_indent: 'para_dialog',
  h_style: 'styles_pane',
  i_img: 'image_props',
  l_cols: 'columns_dialog',
  l_more: 'layout_settings',
  n_cfg: 'systems_settings',
  r_cmt: 'comment_list'
}

export function buildRibbon(tabsEl, bodyEl) {
  const prefs = userPrefs.prefs
  if (MERGED_TABS[prefs.ribbonTab]) prefs.ribbonTab = MERGED_TABS[prefs.ribbonTab]
  function renderTabs() {
    tabsEl.innerHTML = ''
    // קיפול הסרגל נשמר בין הפעלות; חצים עוברים בין הלשוניות
    const shown = visibleTabs()
    shown.forEach((t, index) => {
      const active = prefs.ribbonTab === t.id
      const button = el(
        'button',
        {
          class: 'rtab' + (active ? ' active' : ''),
          'data-tab': t.id,
          'aria-expanded': String(active && !prefs.ribbonCollapsed),
          onclick: () => {
            if (t.id === 'file' && officeLook() && userPrefs.prefs.fileWindow)
              return openBackstage(t, () => selectTab('file'))
            const now = prefs.ribbonTab === t.id
            prefs.ribbonCollapsed = now && !prefs.ribbonCollapsed
            prefs.ribbonTab = t.id
            userPrefs.savePrefs()
            renderTabs()
            renderBody()
            tabsEl.querySelector('[data-tab="' + t.id + '"]')?.focus({ preventScroll: true })
          }
        },
        t.name
      )
      button.onkeydown = e => {
        const next = { ArrowLeft: index + 1, ArrowRight: index - 1, Home: 0, End: shown.length - 1 }[e.key]
        if (next === undefined) return
        e.preventDefault()
        tabsEl.querySelectorAll('[data-tab]')[(next + shown.length) % shown.length].focus()
      }
      tabsEl.append(button)
    })
    tabsEl.append(el('span', { class: 'rtab-spacer' }))
    // סרגל הביאורים יושב בשורת הלשוניות (במקום שורה נפרדת מתחת לרצועה)
    if (docState.noteStripTop) tabsEl.append(docState.noteStripTop)
    tabsEl.append(
      el(
        'button',
        {
          class: 'rtab rtab-ic',
          title: 'פלטת פקודות (F2)',
          'aria-label': 'פלטת פקודות',
          onclick: () => runCommand('palette')
        },
        '⌘'
      )
    )
    tabsEl.append(
      el(
        'button',
        { class: 'rtab rtab-ic', title: 'הגדרות', 'aria-label': 'הגדרות', onclick: () => runCommand('settings') },
        '⚙'
      )
    )
    requestAnimationFrame(fitNow) // חלון צר – "עוד ▾" במקום גלילה (ui/shell/narrow.js)
  }
  const selectTab = id => {
    prefs.ribbonTab = id
    prefs.ribbonCollapsed = false
    userPrefs.savePrefs()
    renderTabs()
    renderBody()
  }
  const fitNow = () => fitTabs(tabsEl, selectTab)
  let fitTimer = 0
  window.addEventListener('resize', () => {
    clearTimeout(fitTimer)
    fitTimer = setTimeout(fitNow, 150)
  })
  function renderBody() {
    document.body.classList.toggle('compact-ribbon', prefs.compactRibbon)
    bodyEl.classList.toggle('collapsed', !!prefs.ribbonCollapsed)
    bodyEl.innerHTML = ''
    const vt = visibleTabs(),
      t = vt.find(x => x.id === prefs.ribbonTab) || vt.find(x => x.id === 'home') || vt[0] || { id: 'home', groups: [] }
    let groups = t.groups
    if (t.id === 'all') {
      const byGroup = {}
      for (const c of commands.values()) (byGroup[c.group] = byGroup[c.group] || []).push(c.id)
      groups = Object.entries(byGroup).map(([g, ids]) => ({ id: 'all_' + g, name: g, items: ids.map(i => i + ':lbl') }))
    }
    const order = (prefs.ribbon.order && prefs.ribbon.order[t.id]) || []
    groups = [...groups].sort((a, b) => {
      const ia = order.indexOf(a.id),
        ib = order.indexOf(b.id)
      return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib)
    })
    // כפתורי הוספת ביאור בצד ימין של הסרגל (prefs.notesSide = 'right'); ברירת המחדל: במקומם הרגיל
    if (prefs.notesSide === 'right') groups = [...groups.filter(isNotesGroup), ...groups.filter(g => !isNotesGroup(g))]
    for (const g of groups) {
      if (prefs.ribbon.hidden.includes(g.id)) continue
      // כשסרגל הביאורים מוצג, קבוצת "ביאורים" בלשונית בית כפולה – מוסתרת
      if (g.id === 'h_notes' && prefs.noteStrip !== 'off') continue
      const body = el('div', { class: 'rgroup-body' })
      for (const it of g.items) {
        const node = renderItem(it, g)
        if (node) body.append(node)
      }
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
    arrangeRows(bodyEl)
    fitRibbon()
    updateActive()
  }
  // כשהרצועה רחבה מהחלון – קבוצות מתקפלות לכפתור אחד עם תפריט (כמו ב־Word), מהקבוצה השמאלית ימינה.
  // בלי פס גלילה אופקי. קבוצה עם בוררים (גופן, גודל, תבנית...) לא מתקפלת.
  function fitRibbon() {
    if (bodyEl.classList.contains('collapsed') || !bodyEl.clientWidth) return
    const over = () => bodyEl.scrollWidth > bodyEl.clientWidth + 1
    if (!over()) return
    const groups = [...bodyEl.querySelectorAll(':scope > .rgroup')].reverse()
    const folded = []
    for (const ge of groups) {
      if (!over()) break
      const g = ge._group
      if (!g || g.items.some(it => typeof it === 'string' && it.startsWith('@'))) continue
      const flat = []
      for (const it of g.items) {
        if (typeof it === 'object') {
          if (flat.length && flat.at(-1) !== '-') flat.push('-')
          flat.push(...it.items, '-')
        } else if (it !== '|') {
          const id = it.split(':')[0]
          if (!prefs.ribbon.hidden.includes(id)) flat.push(id)
        }
      }
      while (flat.at(-1) === '-') flat.pop()
      const ids = flat.filter(x => x !== '-')
      if (ids.length < 2) continue
      const first = commands.get(ids[0])
      const body = ge.querySelector('.rgroup-body')
      const open = [...body.childNodes]
      const fold = menuButton(
        {
          menu: g.name,
          icon: first ? cmdIcon(first, '▾') : '▾',
          items: [...new Set(flat.map((x, i) => (x === '-' ? '-' + i : x)))].map(x => (x.startsWith('-') ? '-' : x)),
          big: true
        },
        g
      )
      body.replaceChildren(fold)
      ge.classList.add('folded')
      folded.push({ ge, body, open, fold })
    }
    // אחרי הקיפול נשאר לפעמים מקום – פותחים חזרה (מהימנית שמאלה) כל קבוצה שנכנסת בלי לגלוש
    for (const f of folded.reverse()) {
      f.body.replaceChildren(...f.open)
      f.ge.classList.remove('folded')
      if (over()) {
        f.body.replaceChildren(f.fold)
        f.ge.classList.add('folded')
      }
    }
  }
  let fitT = 0
  window.addEventListener('resize', () => {
    clearTimeout(fitT)
    fitT = setTimeout(renderBody, 150)
  })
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

const isNotesGroup = g => g.items.some(it => it === '@notes' || it === '@notesbig')
export { setNotesSide, notesSideItem } from './notes-side.js'

function cmdButton(id, mode, groupId) {
  const c = commands.get(id)
  if (!c) return null
  if (userPrefs.prefs.ribbon.hidden.includes(id)) return null
  const keys = shortcutMap()
  const k = Object.entries(keys).find(([, v]) => v === id)
  const title =
    (labelOf(id).name ? labelOf(id).name + ' – ' : '') +
    c.name +
    (k ? '  (' + keyName(k[0]) + ')' : '') +
    (c.desc ? '\n' + c.desc : '')
  const b = el('button', { class: 'rb' + (mode === 'big' ? ' big' : ''), title, 'aria-label': c.name, 'data-cmd': id })
  // שם וסמל אישיים (עיצוב הממשק)
  const lab = labelOf(id),
    ic = lab.icon ? iconHtml(lab.icon) : null,
    nm = lab.name || c.short || shortName(c.name)
  if (mode === 'big')
    b.append(el('span', { class: 'ic', html: ic ?? cmdIcon(c, '•') }), el('span', { class: 'lbl' }, nm))
  else if (mode === 'lbl') {
    b.classList.add('lblb')
    const h = ic ?? cmdIcon(c)
    // מראה אופיס: כפתור עם אייקון מצויר – אייקון בלבד, השם בחלונית המעבר
    if (officeLook() && /^\s*<svg/.test(h)) b.classList.add('icon-only')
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
    menu({ x: e.clientX, y: e.clientY }, [
      { label: 'שינוי שם וסמל…', run: () => editCommandDlg(id, groupId) },
      { label: 'העברה לקבוצה או לתפריט אחר…', run: () => moveDlg(id, c.name) },
      {
        label: 'הסרה מהקבוצה',
        run: () => {
          const i = groupTokens(groupId).findIndex(t => keyOf(t) === id)
          if (i >= 0) {
            takeOut({ kind: 'group', id: groupId, index: i })
            saveCustom()
          }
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
function shortName(n) {
  return n
    .replace(/^(סגנון|תבנית עימוד|טבלה|דיבור המתחיל): /, '')
    .replace(/ \(.*\)$/, '')
    .split(' ')
    .slice(0, 4)
    .join(' ')
}

function menuButton(it, g) {
  const keys = shortcutMap()
  const b = el('button', { class: 'rb' + (it.big ? ' big' : ' lblb') + ' has-menu', title: it.menu })
  // סמלי התפריטים המובנים הם HTML מכוון; סמל של תפריט אישי מקובץ מיובא מנוקה ב־importData (custom.js)
  const gl = s => (isLibIcon(s) ? iconHtml(s) : glyph(s))
  if (it.big)
    b.append(el('span', { class: 'ic', html: gl(it.icon) || '▾' }), el('span', { class: 'lbl' }, it.menu + ' ▾'))
  else {
    // מראה אופיס: תפריט בלי סמל משלו מקבל את האייקון של הפקודה הראשונה בו, בלי השם ("עוד" נשאר מילה)
    const first = !it.icon && officeLook() && it.menu !== 'עוד' && commands.get(it.items?.[0])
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
      b.append(el('span', { class: 'lbl' }, it.menu + ' ▾'))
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
          const c = commands.get(id)
          if (!c) return null
          const k = Object.entries(keys).find(([, v]) => v === id)
          const on = c.active
            ? (() => {
                try {
                  return !!c.active(docState.view.state)
                } catch {
                  return false
                }
              })()
            : false
          const lab = labelOf(id)
          return {
            html:
              '<span class="mi-ic">' +
              (on ? '✓' : lab.icon ? iconHtml(lab.icon) : cmdIcon(c)) +
              '</span> ' +
              (lab.name ? iconHtml(lab.name) : c.name.replace(/^(טבלה|עריכת ביאורים): /, '')),
            title: c.desc || '',
            key: k ? keyName(k[0]) : '',
            run: () => runCommand(id)
          }
        })
        .filter(Boolean)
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
