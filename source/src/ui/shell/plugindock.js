// החלונית השמאלית של התוספים: מחליפה את חלונית העימוד, עם מעבר מהיר ביניהן.
// התוסף נשאר באותו דף (iframe) – הזזה בין החלוניות טוענת אותו מחדש, ולכן המקום נקבע לפי ההגדרה ולא לפי כל מעבר.
import { el } from '../../util.js'
import { menu } from '../dom.js'
import { userPrefs } from '../../ctx/prefs.js'
import { installedPlugins, onPluginsChanged } from '../../plugins/store.js'
import { paneHead } from './sidebars.js'
import { sideBarsOn } from './visual-flags.js'
import { showPluginPane, hidePluginPanes, pluginRoot } from '../../plugins/host.js'

/** חלוניות התוספים בצד שמאל (ברירת מחדל) או בלשוניות של חלונית הצד */
export const pluginsOnLeft = () => userPrefs.prefs.pluginLeft !== false

/** התוספים הפעילים שיש להם חלונית: [מזהה לשונית, כותרת] */
export const leftPlugins = () =>
  pluginsOnLeft()
    ? installedPlugins()
        .filter(p => p.enabled && p.manifest.pane)
        .map(p => /** @type {[string, string]} */ (['plugin:' + p.manifest.id, p.manifest.pane.title]))
    : []

export class PluginDock {
  /**
   * @param {import('./workspace.js').Workspace} ws
   * @param {HTMLElement} rightBody איפה התוספים יושבים כשהם בלשוניות של חלונית הצד
   */
  constructor(ws, rightBody) {
    this.ws = ws
    this.rightBody = rightBody
    this.toPlugin = el('button', {
      class: 'tb-btn to-plugin',
      type: 'button',
      hidden: true,
      onclick: () => this.open()
    })
    ws.pagesPane.querySelector('.pages-head')?.prepend(this.toPlugin)
    onPluginsChanged(() => ws.applyLayout())
  }

  /** הלשונית שנבחרה בצד שמאל, אם היא תוסף שעדיין פעיל */
  currentId() {
    const t = userPrefs.prefs.leftTab
    return typeof t === 'string' && leftPlugins().some(([k]) => k === t) ? t : null
  }

  /** מעבר מהעימוד לתוסף (ובין כמה תוספים בתפריט) */
  open() {
    const list = leftPlugins()
    if (list.length === 1) return this.ws.setLeftTab(list[0][0])
    menu(
      this.toPlugin,
      list.map(([k, n]) => ({ label: n, run: () => this.ws.setLeftTab(k) }))
    )
  }

  /** @param {string|null} shown התוסף שמוצג עכשיו בצד שמאל (או null – מוצג העימוד) */
  sync(shown) {
    const { ws } = this
    const list = leftPlugins()
    const want = pluginsOnLeft() ? ws.dockBody : this.rightBody
    if (pluginRoot.parentNode !== want) want.append(pluginRoot)
    pluginRoot.hidden = false
    ws.pluginDock.classList.toggle('hidden', !shown)
    ws.el.classList.toggle('dock-on', !!shown)
    this.toPlugin.hidden = !list.length
    if (list.length) {
      this.toPlugin.textContent = list.length === 1 ? list[0][1] : 'תוספים ▾'
      this.toPlugin.title = 'מעבר מהעימוד לחלונית התוסף (במקום העימוד)'
    }
    const label = shown ? list.find(([k]) => k === shown)?.[1] : null
    ws.pagesHandle.firstChild.textContent =
      (label || list.find(([k]) => k === this.currentId())?.[1]) ?? 'עימוד · עמודים'
    if (shown && sideBarsOn()) {
      ws.dockTabs.replaceChildren(...paneHead(label || '', () => ws.setView('write')))
      showPluginPane(shown.slice(7))
    } else if (shown) {
      ws.dockTabs.replaceChildren(
        el(
          'button',
          { type: 'button', class: 'ol-tab', title: 'חזרה לחלונית העימוד', onclick: () => ws.setLeftTab('pages') },
          'עימוד'
        ),
        ...list.map(([k, n]) =>
          el(
            'button',
            {
              type: 'button',
              class: 'ol-tab' + (k === shown ? ' active' : ''),
              'aria-pressed': String(k === shown),
              onclick: () => ws.setLeftTab(k)
            },
            n
          )
        )
      )
      showPluginPane(shown.slice(7))
    } else if (pluginsOnLeft()) hidePluginPanes()
  }
}
