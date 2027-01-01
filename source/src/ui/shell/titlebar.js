// שורת הכותרת: שם התוכנה, לשוניות החיבורים, כפתור "+" וסרגל הגישה המהירה עם מצב השמירה
import { tabArrows } from './tabscroll.js'
import { autosaveSwitch } from './autosave.js'
import { cmdIcon, uiIcon } from '../icons.js'
import { labelOf, iconHtml, isLibIcon } from './ribbon/custom.js'
import { editCommandDlg } from '../dialogs/uicust.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { el } from '../../util.js'
import { runCommand, commands } from '../../commands.js'
import { undoMenu } from '../view/undomenu.js'
import { makeSortable, moveItem } from '../sortable.js'
import { store } from '../../io/storage.js'
import { versionsDialog } from '../dialogs.js'
import { dialog, menu, promptDlg, toast } from '../dom.js'
import * as F from '../../io/fileops.js'

export const APP_VERSION = '0.4.0'

import { qaList } from './quick-access.js'
export { qaList, qaDefault } from './quick-access.js'
import { familiarUi } from './visual-flags.js'
// אייקוני SVG אחידים (ui/icons.js) במקום אמוג'ים
const QA_TITLES = {
  open: 'פתיחה (Ctrl+O)',
  save: 'שמירה (Ctrl+S)',
  undo: 'ביטול (Ctrl+Z)',
  redo: 'ביצוע מחדש (Ctrl+Y)',
  styles_pane: 'חלונית סגנונות (Alt+Shift+S)',
  settings: 'הגדרות – עם חיפוש בכל האפשרויות'
}
const keyLabel = k => String(k).replace('Mod', 'Ctrl').replace(/-/g, '+')

/** כמו ב־Word: ליד הביטול חץ שפותח את רשימת הפעולות האחרונות @param {HTMLElement} button */
function withUndoList(button) {
  const more = el(
    'button',
    {
      type: 'button',
      class: 'tb-btn qa-more',
      title: 'ביטול כמה פעולות יחד',
      'aria-label': 'ביטול כמה פעולות יחד',
      'aria-haspopup': 'menu',
      onmousedown: e => e.preventDefault(),
      onclick: () => undoMenu(more)
    },
    '▾'
  )
  return el('span', { class: 'qa-split' }, button, more)
}

export class TitleBar {
  constructor() {
    this.tabsEl = el('div', { class: 'doctabs' })
    // גלגלת העכבר גוללת את הלשוניות כשאין להן מקום (פס הגלילה מוסתר)
    this.tabsEl.addEventListener(
      'wheel',
      e => {
        if (this.tabsEl.scrollWidth > this.tabsEl.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          this.tabsEl.scrollLeft -= e.deltaY
          e.preventDefault()
        }
      },
      { passive: false }
    )
    this.arrows = tabArrows(this.tabsEl)
    this.saveEl = el('button', { class: 'savestate', onclick: () => this.showSaveInfo() })
    const brand = el('div', { class: 'brand', title: `רושם ${APP_VERSION} – כתיבה שעושה רושם` }, 'רושם')
    const newTabBtn = el(
      'button',
      { class: 'newtab', title: 'חיבור חדש (תבניות נוספות: Alt+N)', onclick: () => services.file.newDoc() },
      '+'
    )
    // סרגל גישה מהירה: תמיד גלוי ליד הלשוניות
    // הכפתורים לפי userPrefs.prefs.qa – אפשר לגרור לסידור, ולהוסיף/להסיר בהגדרות › ממשק
    this.qaCmds = el('div', { class: 'qa-cmds' })
    const qbtn = (cmd, ic, title) => el('button', { class: 'tb-btn', title, onclick: () => runCommand(cmd) }, ic)
    this.brand = brand
    this.autosave = autosaveSwitch()
    this.tabsRow = [this.arrows.back, this.tabsEl, this.arrows.forward, newTabBtn]
    this.docbar = el('div', { class: 'docbar', role: 'group', 'aria-label': 'המסמכים הפתוחים' })
    this.gear = el('button', {
      class: 'tb-btn qa-gear',
      title: QA_TITLES.settings,
      'aria-label': 'הגדרות',
      html: cmdIcon(commands.get('settings')),
      onclick: () => runCommand('settings')
    })
    this.qa = el(
      'div',
      { class: 'qa', role: 'toolbar', 'aria-label': 'גישה מהירה' },
      this.qaCmds,
      el('span', { class: 'qa-sep' }),
      this.saveEl,
      qbtn('help', '?', 'עזרה'),
      el(
        'button',
        { class: 'tb-btn leave-focus', onclick: () => services.ui.focusMode(), title: 'חזרה מכתיבה ממוקדת' },
        'חזרה לסרגלים'
      )
    )
    // מראה אופיס: חיפוש פקודה באמצע שורת הכותרת (במראה הקלאסי – מוסתר; F2 עובד בשניהם)
    const search = el(
      'button',
      {
        type: 'button',
        class: 'tb-search',
        title: 'חיפוש פקודה (F2)',
        onmousedown: e => e.preventDefault(),
        onclick: () => runCommand('palette')
      },
      el('span', { class: 'tb-search-ic', html: uiIcon('search') }),
      el('span', {}, 'חיפוש פקודה'),
      el('kbd', {}, 'F2')
    )
    this.search = search
    this.el = el('div', { class: 'titlebar' }, brand, ...this.tabsRow, search, this.qa)
    events.on('tabs', () => this.renderTabs())
    events.on('qa', () => this.renderQA())
    events.on('ribbon', () => this.renderQA())
    this.renderQA()
    makeSortable(this.qaCmds, {
      onMove: (a, b) => {
        userPrefs.prefs.qa = moveItem(qaList(), a, b)
        userPrefs.savePrefs()
        this.renderQA()
      }
    })
    events.on('saved', () => {
      this.renderTabs()
      this.renderSave()
    })
  }

  // המסמכים הפתוחים בשורה העליונה; בממשק המוכר אפשר גם בשורה משלהם, מתחת לסרגל
  placeTabs() {
    const below = familiarUi() && userPrefs.prefs.docTabs === 'below'
    this.docbar.hidden = !below
    if (below === this.docbar.contains(this.tabsEl)) return
    if (below) this.docbar.append(...this.tabsRow)
    else this.search.before(...this.tabsRow)
  }

  renderQA() {
    this.placeTabs()
    // גלגל השיניים שליד הלשוניות מיותר רק כשהגדרות נמצאות כאן (styles/40-visual-top.css)
    const known = familiarUi(),
      settings = qaList().includes('settings')
    document.body.classList.toggle('qa-has-settings', known || settings)
    if (known && !settings) this.saveEl.after(this.gear)
    else this.gear.remove()
    // בממשק המוכר שמירה וביטול בתחילת השורה, במקום שלהם ב־Word
    if (known) this.brand.after(this.autosave, this.qaCmds)
    else {
      this.qa.prepend(this.qaCmds)
      this.saveEl.before(this.autosave)
    }
    this.qaCmds.replaceChildren(
      ...qaList().map(id => {
        if (id === '|') return el('span', { class: 'qa-sep' })
        const c = commands.get(id)
        if (!c) return el('span', { class: 'qa-sep', hidden: true })
        // סמל בצורת HTML/SVG (למשל סמלי היישור) מוצג כסמל ולא כטקסט
        const lab = labelOf(id),
          ic = lab.icon
            ? isLibIcon(lab.icon)
              ? iconHtml(lab.icon)
              : lab.icon
            : cmdIcon(c) || (lab.name || c.name).slice(0, 2) // סמל אישי
        // HTML רק לסמל SVG שלנו; סמל או שם אישיים – תמיד כטקסט
        const isHtml = lab.icon ? isLibIcon(lab.icon) : !!cmdIcon(c) && /^</.test(ic)
        const button = el(
          'button',
          {
            class: 'tb-btn qa-cmd',
            'data-cmd': id,
            oncontextmenu: e => {
              e.preventDefault()
              menu({ x: e.clientX, y: e.clientY }, [
                { label: 'שינוי שם וסמל…', run: () => editCommandDlg(id) },
                {
                  label: 'הסרה מסרגל הגישה המהירה',
                  run: () => {
                    userPrefs.prefs.qa = qaList().filter(x => x !== id)
                    userPrefs.savePrefs()
                    this.renderQA()
                  }
                },
                { label: 'התאמת הממשק…', run: () => services.ui.settings('ui') }
              ])
            },
            title: lab.name || QA_TITLES[id] || c.name + (c.key ? ' (' + keyLabel(c.key) + ')' : ''),
            onclick: () => runCommand(id),
            ...(isHtml ? { html: ic } : {})
          },
          ...(isHtml ? [] : [ic])
        )
        return known && id === 'undo' ? withUndoList(button) : button
      })
    )
  }

  renderTabs() {
    const at = this.tabsEl.scrollLeft
    this.tabsEl.replaceChildren(...docState.tabs.map(t => this.tabElement(t)))
    this.arrows.fit()
    // הלשונית הפעילה נגללת לתצוגה כשעוברים אליה; ציור חוזר (שמירה, שינוי) לא מזיז את מי שגלל למסמך אחר
    if (this.shownTab === docState.tab) this.tabsEl.scrollLeft = at
    else this.tabsEl.querySelector('.doctab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    this.shownTab = docState.tab
  }

  tabElement(t) {
    const tab = el(
      'div',
      {
        class: 'doctab' + (t === docState.tab ? ' active' : ''),
        title: (t.fileName ? t.fileName : 'לא נשמר לקובץ') + ' – לחיצה כפולה לשינוי שם'
      },
      el('span', { class: 'dt-title' }, t.meta.title),
      t.dirty ? el('span', { class: 'dt-dirty', title: 'יש שינויים שלא נשמרו לקובץ' }, '●') : null,
      el(
        'button',
        {
          class: 'dt-x',
          title: 'סגירת הלשונית',
          onclick: e => {
            e.stopPropagation()
            F.closeTab(t)
          }
        },
        '✕'
      )
    )
    tab.addEventListener('click', () => {
      if (t !== docState.tab) F.switchTab(t)
    })
    tab.addEventListener('dblclick', () => this.renameTab(t))
    // לחיצה ימנית על לשונית
    tab.addEventListener('contextmenu', e => {
      e.preventDefault()
      menu({ x: e.clientX, y: e.clientY }, [
        { label: 'מעבר לחיבור', run: () => F.switchTab(t) },
        { label: 'שינוי שם החיבור', run: () => this.renameTab(t) },
        { label: 'סגירת החיבור', run: () => F.closeTab(t) }
      ])
    })
    return tab
  }

  async renameTab(t) {
    const n = await promptDlg('שם החיבור', 'שם החיבור:', t.meta.title)
    if (!n) return
    if (!docState.tabs.includes(t)) return
    t.meta.title = n
    F.markChanged(t)
    if (t === docState.tab) {
      F.setDocTitle(n)
    }
    const r = await F.renameTabFile(t, n)
    if (r.ok && r.name) toast('שם הקובץ: ' + r.name)
    else if (r.reason === 'exists') toast('יש כבר קובץ בשם הזה בתיקייה – שם הקובץ לא שונה, רק שם החיבור')
    else if (r.reason === 'locked') toast('הקובץ פתוח בתוכנה אחרת – שם הקובץ לא שונה, רק שם החיבור')
    else if (r.reason === 'error') toast('לא הצלחנו לשנות את שם הקובץ – רק שם החיבור שונה')
    this.renderTabs()
    this.renderSave()
  }

  renderSave() {
    const t = docState.tab,
      saveEl = this.saveEl
    if (!t) return
    let cls = '',
      txt = ''
    delete saveEl.dataset.file
    if (t.draftError || !store.available) {
      cls = 'err'
      txt = '⚠ אין שמירת טיוטות – שמור לקובץ'
    } else if (t.dirty || t.draftDirty) {
      cls = 'warn'
      txt =
        (t.lastDraftSave
          ? 'טיוטה נשמרה ' + t.lastDraftSave.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }) + ' · '
          : '') + 'לא נשמר לקובץ'
    } else {
      cls = 'ok'
      txt = t.downloaded ? 'עותק נשלח להורדה ✓' : t.fileName ? 'נשמר ✓' : 'טיוטה מקומית ✓'
      if (t.fileName) saveEl.dataset.file = t.fileName
    }
    saveEl.className = 'savestate ' + cls
    saveEl.textContent = txt
    saveEl.title =
      (t.fileName ? 'קובץ: ' + t.fileName + '\n' : '') +
      (t.draftError || !store.available ? 'שמירת הטיוטה אינה זמינה. ' : 'טיוטה נשמרת אוטומטית במחשב. ') +
      'Ctrl+S שומר לקובץ. לחיצה – פרטי שמירה.'
  }

  showSaveInfo() {
    const tab = docState.tab
    const time = value => (value ? new Date(value).toLocaleTimeString('he-IL') : 'אין רישום בהפעלה זו')
    dialog({
      title: 'שמירת החיבור · ' + tab.meta.title,
      size: 'small',
      body: el(
        'div',
        {},
        tab.draftError ? el('p', {}, 'שמירת הטיוטה האחרונה נכשלה') : null,
        el('p', {}, 'טיוטה במחשב · ' + time(tab.lastDraftSave)),
        el('p', {}, (tab.downloaded ? 'עותק נשלח להורדה · ' : 'שמירה מאומתת בהפעלה זו · ') + time(tab.lastFileSave)),
        el('p', {}, tab.dirty ? 'יש עריכה שטרם נשמרה לקובץ' : 'אין שינויים ממתינים לקובץ')
      ),
      buttons: [
        {
          label: 'שמירה בשם',
          cls: 'pri',
          click: close => {
            close()
            return F.saveAs()
          }
        },
        {
          label: 'היסטוריית החיבור',
          click: close => {
            close()
            return versionsDialog()
          }
        },
        { label: 'סגירה' }
      ]
    })
  }
}
