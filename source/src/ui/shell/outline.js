import { menu } from '../dom.js'
import { modernArrangement } from './ribbon/arrangement.js'
import { NoteList } from './notelist.js'
import { showProperties } from './properties.js'
// חלונית מבנה: כותרות, ביאורים, הערות יתומות
import { el, debounce, stripNikud } from '../../util.js'
import { familiarUi, sideBarsOn } from './visual-flags.js'
import { paneHead } from './sidebars.js'
import { tocLevel } from '../../doc/outlinelevel.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs, acceptPref } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { TextSelection } from 'prosemirror-state'
import { closeNote } from '../../editor/notes.js'
import { orphanKey } from '../../editor/plugins.js'
import { StylesPane } from '../styles/stylespane.js'
import { renderComments, openComments } from './commentspane.js'
import { renderFeedback, FEEDBACK_PANE } from './feedbackpane.js'
import { renderClips } from './clippane.js'
import { renderObjectList } from './objectlist.js'
import { installedPlugins, onPluginsChanged } from '../../plugins/store.js'
import { showPluginPane, hidePluginPanes, pluginRoot } from '../../plugins/host.js'
import { pluginsOnLeft } from './plugindock.js'

export function createOutline(pane, dockBody) {
  const tabs = el('div', { class: 'ol-tabs' })
  const tools = el('div', { class: 'ol-tools' })
  const body = el('div', { class: 'ol-body' })
  // דפי התוספים – מחוץ ל־body, שמתרוקן בכל ציור: iframe שמוצא מהדף נטען מחדש ומאבד את מצבו
  const pluginBody = el('div', { class: 'ol-plugin', hidden: true })
  pluginRoot.hidden = false
  // התוספים בצד שמאל (ברירת מחדל) יושבים בחלונית השמאלית; כך הדף שלהם לא נטען מחדש
  ;(pluginsOnLeft() ? dockBody : pluginBody).append(pluginRoot)
  // החיפוש וההחלפה (find.js) – גם הוא מחוץ ל־body, כדי שהשדות לא יימחקו בציור
  const findBody = el('div', { class: 'ol-find', hidden: true })
  pane.append(tabs, tools, body, pluginBody, findBody)
  /** @type {[string,string][]} */
  const T = [
    ['struct', 'מבנה'],
    ['properties', 'מאפיינים'],
    ['notes', 'ביאורים'],
    ['styles', 'סגנונות'],
    ['comments', familiarUi() ? 'הערות מגיה' : 'הערות'],
    ['orphans', 'יתומות'],
    ['clips', 'היסטוריית העתקות'],
    ['objects', 'אובייקטים']
  ] // + הערות מגיה
  if (FEEDBACK_PANE) T.push(['feedback', 'משוב'])
  /** הלשוניות הקבועות ואחריהן חלוניות התוספים הפעילים */
  // "הערות" ו"משוב" – רק לפי ההגדרה (prefs.paneExtras), או כשנפתחו מפקודה (הוספת הערת מגיה). "העתקות" ו"אובייקטים" – רק מפקודה
  const FROM_COMMAND = ['clips', 'objects']
  const allTabs = () => [
    ...T.filter(
      ([k]) =>
        tab === k ||
        (!FROM_COMMAND.includes(k) && (!['comments', 'feedback'].includes(k) || userPrefs.prefs.paneExtras))
    ),
    ...installedPlugins()
      .filter(p => p.enabled && p.manifest.pane && !pluginsOnLeft())
      .map(p => /** @type {[string,string]} */ (['plugin:' + p.manifest.id, p.manifest.pane.title]))
  ]
  const styles = new StylesPane()
  let tab = userPrefs.prefs.outlineTab || 'struct'
  const noteList = new NoteList()

  const headingSearch = el('input', {
    type: 'search',
    class: 'ol-search',
    placeholder: 'איתור כותרת…',
    'aria-label': 'איתור כותרת במבנה החיבור'
  })
  let headingDoc,
    headings = [],
    currentHeading = null
  headingSearch.oninput = drawHeadings
  headingSearch.onkeydown = e => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      const item = body.querySelector('.ol-item')
      if (item) {
        e.preventDefault()
        e.key === 'Enter' ? item.click() : item.focus()
      }
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      headingSearch.value = ''
      drawHeadings()
      docState.view.focus()
    }
  }
  function drawHeadings() {
    const doc = docState.view.state.doc
    if (doc !== headingDoc) {
      headings = []
      doc.forEach((node, pos) => {
        if (tocLevel(node)) headings.push({ node, pos })
      }) // גם פסקה עם רמת חלוקה
      headingDoc = doc
    }
    const words = stripNikud(headingSearch.value).trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
    const rows = document.createDocumentFragment()
    for (const { node, pos } of headings) {
      const pre = docState.labelsHeads?.get(node.attrs.id) || ''
      const label = (pre ? pre + ' ' : '') + (node.textContent || '(כותרת ריקה)')
      const normalized = stripNikud(label).toLocaleLowerCase()
      if (!words.every(word => normalized.includes(word))) continue
      const row = el(
        'button',
        {
          type: 'button',
          class: 'ol-item l' + tocLevel(node),
          'data-pos': pos,
          onclick: () => {
            if (userPrefs.prefs.view !== 'write' && userPrefs.prefs.view !== 'split') services.ui.setView('write')
            go(pos + 1)
          }
        },
        label
      )
      rows.append(row)
    }
    if (!rows.childElementCount)
      rows.append(
        el(
          'div',
          { class: 'ol-empty', role: 'status' },
          headings.length ? 'אין כותרת מתאימה' : 'אין עדיין כותרות. Alt+1 עד Alt+4 יוצרים כותרות.'
        )
      )
    body.replaceChildren(rows)
    currentHeading = null
    highlightHeading()
  }
  function highlightHeading() {
    if (tab !== 'struct' || pane.classList.contains('hidden')) return
    const at = docState.view.state.selection.from
    let lo = 0,
      hi = headings.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (headings[mid].pos <= at) lo = mid + 1
      else hi = mid
    }
    const pos = headings[lo - 1]?.pos ?? -1
    if (currentHeading === pos) return
    const old = body.querySelector('.cur')
    old?.classList.remove('cur')
    old?.removeAttribute('aria-current')
    const row = body.querySelector('[data-pos="' + pos + '"]')
    row?.classList.add('cur')
    row?.setAttribute('aria-current', 'location')
    currentHeading = pos
  }

  function renderTabs() {
    tabs.innerHTML = ''
    if (sideBarsOn()) {
      tabs.append(
        ...paneHead(
          { comments: 'הערות מגיה', find: 'חיפוש והחלפה' }[tab] || allTabs().find(([k]) => k === tab)?.[1] || '',
          () => services.ui.toggleOutline()
        )
      )
      return
    }
    const select = k => {
      tab = k
      userPrefs.prefs.outlineTab = k
      userPrefs.savePrefs()
      render()
    }
    const label = (k, n) => {
      const count =
        k === 'orphans'
          ? (orphanKey.getState(docState.view.state) || { bin: [] }).bin.length
          : k === 'comments'
            ? openComments()
            : 0
      return count ? n + ' (' + count + ')' : n
    }
    const button = ([k, n]) =>
      el(
        'button',
        {
          type: 'button',
          class: 'ol-tab' + (tab === k ? ' active' : ''),
          'aria-pressed': String(tab === k),
          title:
            k === 'comments'
              ? 'הערות מגיה'
              : k === 'feedback'
                ? 'משוב לבודקים'
                : k.startsWith('plugin:')
                  ? 'תוסף: ' + n
                  : n,
          onclick: () => select(k)
        },
        label(k, n)
      )
    tabs.setAttribute('role', 'group')
    tabs.setAttribute('aria-label', 'חלוניות עבודה')
    if (modernArrangement(userPrefs.prefs)) {
      const primary = ['struct', 'properties', 'styles']
      for (const k of primary) tabs.append(button(T.find(t => t[0] === k)))
      const extras = allTabs().filter(([k]) => !primary.includes(k))
      const current = extras.find(([k]) => k === tab)
      const more = el(
        'button',
        {
          class: 'ol-tab ol-extra' + (current ? ' active' : ''),
          type: 'button',
          'aria-haspopup': 'menu',
          title: 'חלוניות נוספות: ביאורים, הערות מגיה, ביאורים יתומים ומשוב'
        },
        current ? label(...current) : 'עוד ▾'
      )
      more.onclick = () =>
        menu(
          more,
          extras.map(([k, n]) => ({ label: label(k, n), run: () => select(k) }))
        )
      tabs.append(more)
    } else for (const entry of allTabs()) tabs.append(button(entry))
    tabs.append(
      el(
        'button',
        {
          class: 'ol-close',
          title: 'סגירת החלונית (Ctrl+\\). פתיחה מחדש: ☰ בשורת המצב או בלשונית תצוגה',
          onclick: () => services.ui.toggleOutline()
        },
        '✕'
      )
    )
  }

  function render() {
    if (pane.classList.contains('hidden') || !docState.view || !docState.meta) return // לפני שחיבור נטען (בפתיחה) – אין מה להציג; בעבר נפל כאן ועצר את כל הטעינה
    if (tab.startsWith('plugin:') && !allTabs().some(([k]) => k === tab)) tab = 'struct'
    if (tab === 'find' && !sideBarsOn()) tab = userPrefs.prefs.outlineTab || 'struct'
    renderTabs()
    tools.innerHTML = ''
    body.innerHTML = ''
    const plugin = tab.startsWith('plugin:')
    body.hidden = plugin || tab === 'find'
    findBody.hidden = tab !== 'find'
    pluginBody.hidden = !plugin
    if (plugin) {
      tools.style.display = 'none'
      showPluginPane(tab.slice(7))
      return
    }
    if (!pluginsOnLeft()) hidePluginPanes()
    if (tab === 'find') {
      tools.style.display = 'none'
      return
    }
    if (tab === 'struct') {
      tools.style.display = ''
      tools.append(headingSearch)
      drawHeadings()
    } else if (tab === 'properties') {
      tools.style.display = 'none'
      showProperties(body)
    } else if (tab === 'notes') {
      noteList.attach(tools, body)
    } else if (tab === 'styles') {
      styles.render(tools, body)
    } else if (tab === 'comments') {
      renderComments(tools, body)
    } else if (tab === 'clips') {
      renderClips(tools, body)
    } else if (tab === 'objects') {
      renderObjectList(tools, body)
    } else if (tab === 'feedback') {
      renderFeedback(tools, body)
    } else {
      tools.style.display = 'none'
      const bin = (orphanKey.getState(docState.view.state) || { bin: [] }).bin
      if (!bin.length)
        body.append(
          el(
            'div',
            { class: 'ol-empty' },
            'אין ביאורים שעוגנם נמחק. כאשר נמחק טקסט שהיו בו ביאורים, הם יישמרו כאן לטיפול.'
          )
        )
      for (const b of [...bin].reverse()) {
        const s = docState.sys(b.sys)
        body.append(
          el(
            'div',
            { class: 'ol-note', style: { '--nc': s.color } },
            el('span', { class: 'sysn' }, s.name + ' · ' + new Date(b.time).toLocaleString('he-IL')),
            el('div', {}, b.text || '(ריק)'),
            el(
              'div',
              { style: { display: 'flex', gap: '4px', marginTop: '4px' } },
              el('button', { class: 'btn sm', onclick: () => services.ui.restoreOrphan(b) }, 'הצמדה במקום הסמן'),
              el(
                'button',
                { class: 'btn sm', onclick: () => navigator.clipboard && navigator.clipboard.writeText(b.text) },
                'העתקת הטקסט'
              ),
              el('button', { class: 'btn sm danger', onclick: () => services.ui.dropOrphan(b) }, 'מחיקה סופית')
            )
          )
        )
      }
    }
  }

  function go(pos) {
    const v = docState.view
    if (docState.activeInner) closeNote(docState.activeInner)
    v.dispatch(v.state.tr.setSelection(TextSelection.near(v.state.doc.resolve(pos))).scrollIntoView())
    v.focus()
    const dom = v.domAtPos(pos)
    const node = dom.node.nodeType === 1 ? dom.node : dom.node.parentElement
    if (node && node.scrollIntoView) node.scrollIntoView({ block: 'center' })
  }

  const updateProperties = debounce(() => {
    if (tab === 'properties' && !pane.classList.contains('hidden') && !body.contains(document.activeElement))
      showProperties(body)
  }, 90)
  events.on('selection', updateProperties)
  body.addEventListener('focusout', updateProperties)
  const schedule = debounce(() => {
    if (tab === 'struct' && !pane.classList.contains('hidden')) {
      drawHeadings()
      return
    }
    if (tab === 'properties') return updateProperties()
    if (tab === 'notes' && !pane.classList.contains('hidden') && noteList.system?.isConnected) return noteList.refresh()
    if (['find', 'feedback', 'clips'].includes(tab) || tab.startsWith('plugin:')) return // לא תלוי בחיבור; רענון היה מוחק את מה שבתיבה
    if ((tab === 'styles' || tab === 'comments') && pane.contains(document.activeElement)) return
    render()
  }, 400)
  events.on('ribbon', () => {
    if (tab === 'find' && !sideBarsOn()) render()
    else if (!pane.classList.contains('hidden') && docState.view && docState.meta) renderTabs()
  })
  events.on('doc', schedule)
  events.on('orphans', schedule)
  events.on('meta', schedule) // הערות מגיה (נשמרות ב־meta)
  events.on('tab', () => {
    headingSearch.value = ''
    render()
  })
  events.on(
    'selection',
    debounce(() => {
      if (tab === 'struct') highlightHeading()
      else if (tab === 'styles' && !pane.contains(document.activeElement)) render()
      else if (tab === 'notes' && noteList.filters.here && !pane.classList.contains('hidden')) noteList.refresh()
    }, 700)
  )
  // פתיחת החלונית בלשונית מסוימת (למשל סגנונות)
  function show(t, focusFind) {
    if (t.startsWith('plugin:') && pluginsOnLeft()) return services.ui.openLeft(t)
    tab = t
    if (t !== 'find' && t !== 'clips') userPrefs.prefs.outlineTab = t // חיפוש והעתקות לא נזכרים כחלונית שנפתחת בפעם הבאה
    acceptPref(userPrefs.prefs, 'outline')
    userPrefs.prefs.outline = true
    if (docState.tab) delete docState.tab.quietSide
    userPrefs.savePrefs()
    services.ui.applyLayout()
    render()
    if (focusFind) setTimeout(() => pane.querySelector('.sty-q')?.focus(), 30)
  }
  onPluginsChanged(() => {
    if (!pane.classList.contains('hidden')) render()
  })
  events.on('show-system-notes', sys => {
    noteList.selectSystem(sys)
    show('notes')
  })
  return {
    render,
    show,
    pluginBody,
    findBody,
    current: () => tab,
    visible: () => (pane.classList.contains('hidden') ? null : tab)
  }
}
