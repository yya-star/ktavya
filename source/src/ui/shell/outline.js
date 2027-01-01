import { menu } from '../dom.js'
import { modernArrangement } from './ribbon/arrangement.js'
import { NoteList } from './notelist.js'
import { showProperties } from './properties.js'
// חלונית מבנה: כותרות, ביאורים, הערות יתומות
import { el, debounce } from '../../util.js'
import { familiarUi, sideBarsOn } from './visual-flags.js'
import { paneHead } from './sidebars.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs, acceptPref } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { orphanKey } from '../../editor/plugins.js'
import { StylesPane } from '../styles/stylespane.js'
import { renderComments, openComments } from './commentspane.js'
import { renderChanges } from './changespane.js'
import { renderFeedback, FEEDBACK_PANE } from './feedbackpane.js'
import { renderClips } from './clippane.js'
import { renderObjectList } from './objectlist.js'
import { renderSourceList } from './sourcelist.js'
import { installedPlugins, onPluginsChanged } from '../../plugins/store.js'
import { showPluginPane, hidePluginPanes, pluginRoot } from '../../plugins/host.js'
import { pluginsOnLeft } from './plugindock.js'
import { headingList } from './outline/headings.js'
import { pageList } from './outline/pages.js'
import { disk } from '../../io/disk.js'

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
  // תמונות העמודים – מחוץ ל־body, כדי שהגיליונות שנבנו יישארו
  const pagesBody = el('div', { class: 'ol-pages', hidden: true })
  // המחברות – מחוץ ל־body, כדי שהרשימה ומקום הגלילה יישארו כשעוברים מדף לדף
  const notebookBody = el('div', { class: 'ol-notebook', hidden: true })
  pane.append(tabs, tools, body, pluginBody, findBody, pagesBody, notebookBody)
  /** @type {[string,string][]} */
  const T = [
    ['struct', 'מבנה'],
    ['thumbs', 'תמונות העמודים'],
    ['properties', 'מאפיינים'],
    ['notes', 'ביאורים'],
    ['styles', 'סגנונות'],
    ['comments', familiarUi() ? 'הערות מגיה' : 'הערות'],
    ['orphans', 'יתומות'],
    ['changes', 'שינויים'],
    ['clips', 'היסטוריית העתקות'],
    ['objects', 'אובייקטים'],
    ['sources', 'מראי מקומות'],
    ['notebook', 'מחברות']
  ] // + הערות מגיה
  if (FEEDBACK_PANE) T.push(['feedback', 'משוב'])
  /** הלשוניות הקבועות ואחריהן חלוניות התוספים הפעילים */
  // "הערות" ו"משוב" – רק לפי ההגדרה (prefs.paneExtras), או כשנפתחו מפקודה (הוספת הערת מגיה). "שינויים", "העתקות", "אובייקטים" ו"מראי
  // מקומות" – רק מפקודה, ותמונות העמודים – רק מסרגל הצד
  const FROM_COMMAND = ['changes', 'clips', 'objects', 'sources', 'thumbs', 'notebook']
  const allTabs = () => [
    ...T.filter(
      ([k]) =>
        tab === k ||
        (k === 'notebook' && disk.on) ||
        (!FROM_COMMAND.includes(k) && (!['comments', 'feedback'].includes(k) || userPrefs.prefs.paneExtras))
    ),
    ...installedPlugins()
      .filter(p => p.enabled && p.manifest.pane && !pluginsOnLeft())
      .map(p => /** @type {[string,string]} */ (['plugin:' + p.manifest.id, p.manifest.pane.title]))
  ]
  const styles = new StylesPane()
  let tab = userPrefs.prefs.outlineTab || 'struct'
  const noteList = new NoteList()

  const visible = () => !pane.classList.contains('hidden')
  const headings = headingList(body, () => tab === 'struct' && visible())
  /** @type {Promise<import('../notebooks/pane.js').NotebookPane> | null} */
  let notebook = null
  // הקוד של המחברות נטען רק כשפותחים אותן
  const showNotebook = () => {
    notebook ??= import('../notebooks/pane.js').then(
      m => new m.NotebookPane(notebookBody, () => tab === 'notebook' && visible())
    )
    notebook.then(n => n.shown()).catch(e => services.logError?.(e, 'notebooks'))
  }
  const pages = pageList(pagesBody, () => tab === 'thumbs' && visible())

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
    if (tab === 'notebook' && !disk.on) tab = 'struct'
    renderTabs()
    tools.innerHTML = ''
    body.innerHTML = ''
    const plugin = tab.startsWith('plugin:')
    body.hidden = plugin || ['find', 'thumbs', 'notebook'].includes(tab)
    notebookBody.hidden = tab !== 'notebook'
    pagesBody.hidden = tab !== 'thumbs'
    findBody.hidden = tab !== 'find'
    pluginBody.hidden = !plugin
    if (plugin) {
      tools.style.display = 'none'
      showPluginPane(tab.slice(7))
      return
    }
    if (!pluginsOnLeft()) hidePluginPanes()
    if (body.hidden) {
      tools.style.display = 'none'
      if (tab === 'thumbs') pages.draw()
      if (tab === 'notebook') showNotebook()
      return
    }
    if (tab === 'struct') {
      tools.style.display = ''
      tools.append(...headings.tools)
      headings.draw()
    } else if (tab === 'properties') {
      tools.style.display = 'none'
      showProperties(body)
    } else if (tab === 'notes') {
      noteList.attach(tools, body)
    } else if (tab === 'styles') {
      styles.render(tools, body)
    } else if (tab === 'comments') {
      renderComments(tools, body)
    } else if (tab === 'changes') {
      renderChanges(tools, body)
    } else if (tab === 'clips') {
      renderClips(tools, body)
    } else if (tab === 'objects') {
      renderObjectList(tools, body)
    } else if (tab === 'sources') {
      renderSourceList(tools, body)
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

  const updateProperties = debounce(() => {
    if (tab === 'properties' && !pane.classList.contains('hidden') && !body.contains(document.activeElement))
      showProperties(body)
  }, 90)
  events.on('selection', updateProperties)
  body.addEventListener('focusout', updateProperties)
  const schedule = debounce(() => {
    if (tab === 'struct' && !pane.classList.contains('hidden')) {
      headings.draw()
      return
    }
    if (tab === 'properties') return updateProperties()
    if (tab === 'notes' && !pane.classList.contains('hidden') && noteList.system?.isConnected) return noteList.refresh()
    if (['find', 'feedback', 'clips', 'thumbs', 'notebook'].includes(tab) || tab.startsWith('plugin:')) return // לא תלוי בחיבור; רענון היה מוחק את מה שבתיבה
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
    headings.clearSearch()
    render()
  })
  events.on(
    'selection',
    debounce(() => {
      if (tab === 'struct') headings.highlight()
      else if (tab === 'styles' && !pane.contains(document.activeElement)) render()
      else if (tab === 'notes' && noteList.filters.here && !pane.classList.contains('hidden')) noteList.refresh()
    }, 700)
  )
  // פתיחת החלונית בלשונית מסוימת (למשל סגנונות)
  function show(t, focusFind) {
    if (t.startsWith('plugin:') && pluginsOnLeft()) return services.ui.openLeft(t)
    tab = t
    if (!['find', 'clips', 'changes'].includes(t)) userPrefs.prefs.outlineTab = t // חיפוש, העתקות ושינויים לא נזכרים כחלונית שנפתחת בפעם הבאה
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
