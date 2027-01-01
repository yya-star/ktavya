// שני סרגלי אייקונים צרים: מימין החלוניות של המסמך, משמאל העימוד והתוספים. לחיצה פותחת, לחיצה חוזרת סוגרת.
// הסרגל רק קורא לפתיחה ולסגירה הקיימות (outline.show, setLeftTab, togglePages), וההעדפות השמורות זהות.
import { debounce, el } from '../../util.js'
import { userPrefs } from '../../ctx/prefs.js'
import { docState } from '../../ctx/doc.js'
import { events } from '../../ctx/events.js'
import { services } from '../../ctx/services.js'
import { disk } from '../../io/disk.js'
import { orphanKey } from '../../editor/plugins.js'
import { installedPlugins, onPluginsChanged } from '../../plugins/store.js'
import { fluentIcon } from '../icons.js'
import { openComments } from './commentspane.js'
import { changesCount } from './changespane.js'
import { FEEDBACK_PANE } from './feedbackpane.js'
import { leftPlugins, pluginsOnLeft } from './plugindock.js'
import { VERY_NARROW } from './narrow.js'
import { sideBarsOn } from './visual-flags.js'

const orphans = () => (docState.view && orphanKey.getState(docState.view.state)?.bin.length) || 0

/** החלוניות של המסמך: [מזהה, שם, אייקון, מספר שמוצג, האם להציג] */
const DOCUMENT_PANES = [
  ['find', 'חיפוש והחלפה', 'search'],
  ['struct', 'מבנה', 'text_bullet_list_rtl'],
  ['thumbs', 'תמונות העמודים', 'document_multiple'],
  ['notes', 'ביאורים', 'note'],
  ['notebook', 'מחברות', 'notebook', null, () => disk.on], // התיקיות נקראות דרך המפעיל
  ['styles', 'סגנונות', 'paint_brush'],
  ['properties', 'מאפיינים', 'options'],
  ['comments', 'הערות מגיה', 'comment_multiple', openComments],
  ['orphans', 'ביאורים שהטקסט שלהם נמחק', 'link_dismiss', orphans, orphans],
  ['changes', 'שינויים', 'document_edit', changesCount, changesCount], // מעקב אחר שינויים: כשיש שינויים או כשהיא פתוחה
  ['clips', 'היסטוריית העתקות', 'clipboard_task_list', null, () => false], // מופיעה בסרגל רק כשהיא פתוחה
  ['objects', 'אובייקטים', 'image', null, () => false], // כמו ההיסטוריה
  ['sources', 'מראי מקומות', 'book_open', null, () => false],
  ['feedback', 'משוב', 'document_question_mark', null, () => FEEDBACK_PANE && userPrefs.prefs.paneExtras]
]

export class SideBars {
  /**
   * @param {import('./workspace.js').Workspace} ws
   * @param {ReturnType<typeof import('./outline.js').createOutline>} outline
   */
  constructor(ws, outline) {
    this.ws = ws
    this.outline = outline
    this.right = el('nav', { class: 'side-bar', 'aria-label': 'חלוניות המסמך' })
    this.left = el('nav', { class: 'side-bar side-bar-left', 'aria-label': 'עימוד ותוספים' })
    ws.el.prepend(this.right)
    ws.el.append(this.left)
    for (const name of ['ribbon', 'meta', 'orphans', 'tab', 'view-changed']) events.on(name, () => this.sync())
    onPluginsChanged(() => this.sync())
    // מספר השינויים שנרשמו במעקב מתעדכן גם תוך כדי כתיבה
    let changes = 0
    events.on(
      'doc',
      debounce(() => {
        if (changes === (changes = changesCount())) return
        this.sync()
      }, 800)
    )
    // בחלון צר החלונית פתוחה מעל הטקסט, ולחיצה על הטקסט סוגרת אותה
    ws.editorPane.addEventListener('pointerdown', () => {
      if (sideBarsOn() && innerWidth < VERY_NARROW && this.rightOpen()) ws.toggleOutline()
    })
    this.sync()
  }

  rightOpen() {
    return this.ws.outlinePane.classList.contains('hidden') ? null : this.outline.current()
  }

  leftOpen() {
    const { ws } = this
    if (!ws.pluginDock.classList.contains('hidden')) return ws.dock?.currentId() || null
    return ws.pagesPane.classList.contains('hidden') ? null : 'pages'
  }

  pressRight(id) {
    if (this.rightOpen() === id) this.ws.toggleOutline()
    else if (id === 'find') services.ui.find(true)
    else this.outline.show(id)
  }

  pressLeft(id) {
    const { ws } = this
    if (this.leftOpen() === id) return ws.setView('write')
    ws.setLeftTab(id)
    if (id === 'pages' && ws.pagesPane.classList.contains('hidden')) ws.setView('split')
  }

  button({ id, name, icon, count = 0, on, press }) {
    return el(
      'button',
      {
        type: 'button',
        class: 'side-ic',
        'data-pane': id,
        'aria-label': name + (count ? ' (' + count + ')' : ''),
        ...(on === undefined ? {} : { 'aria-pressed': String(on) }),
        onmousedown: e => e.preventDefault(),
        onclick: press
      },
      icon ? el('span', { class: 'side-svg', html: fluentIcon(icon) }) : el('span', { class: 'side-letter' }, name[0]),
      count ? el('span', { class: 'side-count' }, String(count)) : null,
      el('span', { class: 'side-tip', 'aria-hidden': 'true' }, name)
    )
  }

  sync() {
    const on = sideBarsOn()
    this.right.hidden = this.left.hidden = !on
    if (!on) return
    const rightOpen = this.rightOpen(),
      leftOpen = this.leftOpen()
    const right = DOCUMENT_PANES.filter(([id, , , , shown]) => !shown || shown() || rightOpen === id).map(
      ([id, name, icon, count]) => ({ id, name, icon, count: count?.() || 0 })
    )
    if (!pluginsOnLeft())
      for (const p of installedPlugins())
        if (p.enabled && p.manifest.pane) right.push({ id: 'plugin:' + p.manifest.id, name: p.manifest.pane.title })
    const paged = !docState.meta?.word && !docState.meta?.leaflet
    const left = paged
      ? [
          { id: 'pages', name: 'עימוד', icon: 'document_one_page_multiple' },
          ...leftPlugins().map(([id, name]) => ({ id, name }))
        ]
      : []
    this.fill(
      this.right,
      right.map(x => this.button({ ...x, on: x.id === rightOpen, press: () => this.pressRight(x.id) }))
    )
    this.fill(this.left, [
      ...left.map(x => this.button({ ...x, on: x.id === leftOpen, press: () => this.pressLeft(x.id) })),
      el('span', { class: 'side-space' }),
      this.button({
        id: 'plugins',
        name: 'ניהול תוספים',
        icon: 'puzzle_piece',
        press: () => services.ui.pluginsDialog()
      })
    ])
  }

  // הציור מתחדש גם אחרי לחיצה, ולכן המיקוד חוזר לאותו כפתור
  fill(bar, buttons) {
    const focused = bar.contains(document.activeElement) ? document.activeElement.getAttribute('data-pane') : null
    bar.replaceChildren(...buttons)
    if (focused) bar.querySelector('[data-pane="' + CSS.escape(focused) + '"]')?.focus()
  }
}

/** ראש של חלונית במקום הלשוניות: שם וסגירה */
export const paneHead = (name, close) => [
  el('span', { class: 'ol-name' }, name),
  el(
    'button',
    { type: 'button', class: 'ol-close', title: 'סגירת החלונית', 'aria-label': 'סגירה', onclick: close },
    '✕'
  )
]
