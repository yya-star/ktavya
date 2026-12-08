// שורת הכותרת: שם התוכנה, לשוניות החיבורים, כפתור "+" וסרגל הגישה המהירה עם מצב השמירה
import { app } from '../../ctx.js'
import { el } from '../../util.js'
import { runCommand, commands } from '../../commands.js'
import { makeSortable, moveItem } from '../sortable.js'
import { store } from '../../io/storage.js'
import { versionsDialog } from '../dialogs.js'
import { dialog, promptDlg } from '../dom.js'
import * as F from '../../io/fileops.js'

export const APP_VERSION = '3.3'

// 3.0: סרגל הגישה המהירה
export const QA_DEFAULT = ['open', 'save', '|', 'undo', 'redo', '|', 'styles_pane', 'settings']
const QA_ICONS = { open: '📂', save: '💾', undo: '↶', redo: '↷', styles_pane: '¶', settings: '⚙' }
const QA_TITLES = { open: 'פתיחה (Ctrl+O)', save: 'שמירה (Ctrl+S)', undo: 'ביטול (Ctrl+Z)', redo: 'ביצוע מחדש (Ctrl+Y)', styles_pane: 'חלונית סגנונות (Alt+Shift+S)', settings: 'הגדרות – עם חיפוש בכל האפשרויות' }
export const qaList = () => Array.isArray(app.prefs?.qa) ? app.prefs.qa : (app.prefs.qa = [...QA_DEFAULT])
const keyLabel = k => String(k).replace('Mod', 'Ctrl').replace(/-/g, '+')

export class TitleBar {
  constructor() {
    this.tabsEl = el('div', { class: 'doctabs' })
    this.saveEl = el('button', { class: 'savestate', onclick: () => this.showSaveInfo() })
    const brand = el('div', { class: 'brand', title: `כתביא ${APP_VERSION} – מעבד תמלילים תורני` }, 'כתביא')
    const newTabBtn = el('button', { class: 'newtab', title: 'חיבור חדש (עלון, מודעה ותבניות נוספות: Alt+N)', onclick: () => app.file.newDoc() }, '+')
    // סרגל גישה מהירה: תמיד גלוי ליד הלשוניות (כמו בגרסה הראשונה)
    // 3.0: הכפתורים לפי app.prefs.qa – אפשר לגרור לסידור, ולהוסיף/להסיר בהגדרות › ממשק
    this.qaCmds = el('div', { class: 'qa-cmds' })
    const qbtn = (cmd, ic, title) => el('button', { class: 'tb-btn', title, onclick: () => runCommand(cmd) }, ic)
    const qa = el('div', { class: 'qa', role: 'toolbar', 'aria-label': 'גישה מהירה' },
      this.qaCmds, el('span', { class: 'qa-sep' }),
      this.saveEl, qbtn('help', '?', 'עזרה'),
      el('button', { class: 'tb-btn leave-focus', onclick: () => app.ui.focusMode(), title: 'חזרה מכתיבה ממוקדת' }, 'חזרה לסרגלים'))
    this.el = el('div', { class: 'titlebar' }, brand, this.tabsEl, newTabBtn, qa)
    app.on('tabs', () => this.renderTabs())
    app.on('qa', () => this.renderQA())
    this.renderQA()
    makeSortable(this.qaCmds, { onMove: (a, b) => { app.prefs.qa = moveItem(qaList(), a, b); app.savePrefs(); this.renderQA() } })
    app.on('saved', () => { this.renderTabs(); this.renderSave() })
  }

  renderQA() {
    this.qaCmds.replaceChildren(...qaList().map(id => {
      if (id === '|') return el('span', { class: 'qa-sep' })
      const c = commands.get(id)
      if (!c) return el('span', { class: 'qa-sep', hidden: true })
      return el('button', { class: 'tb-btn qa-cmd', 'data-cmd': id, title: QA_TITLES[id] || (c.name + (c.key ? ' (' + keyLabel(c.key) + ')' : '')), onclick: () => runCommand(id) }, QA_ICONS[id] || c.icon || c.name.slice(0, 2))
    }))
  }

  renderTabs() {
    this.tabsEl.innerHTML = ''
    for (const t of app.tabs) this.tabsEl.append(this.tabElement(t))
  }

  tabElement(t) {
    const tab = el('div', { class: 'doctab' + (t === app.tab ? ' active' : ''), title: (t.fileName ? t.fileName : 'לא נשמר לקובץ') + ' – לחיצה כפולה לשינוי שם' },
      el('span', { class: 'dt-title' }, t.meta.title), t.dirty ? el('span', { class: 'dt-dirty', title: 'יש שינויים שלא נשמרו לקובץ' }, '●') : null,
      el('button', { class: 'dt-x', title: 'סגירת הלשונית', onclick: e => { e.stopPropagation(); F.closeTab(t) } }, '✕'))
    tab.addEventListener('click', () => { if (t !== app.tab) F.switchTab(t) })
    tab.addEventListener('dblclick', () => this.renameTab(t))
    return tab
  }

  async renameTab(t) {
    const n = await promptDlg('שם החיבור', 'שם החיבור:', t.meta.title)
    if (!n) return
    t.meta.title = n
    if (t === app.tab) { F.markChanged(); F.setDocTitle(n) }
    this.renderTabs()
  }

  renderSave() {
    const t = app.tab, saveEl = this.saveEl
    if (!t) return
    let cls = '', txt = ''
    if (!store.available) { cls = 'err'; txt = '⚠ אין שמירה בדפדפן – שמור לקובץ' }
    else if (t.draftDirty) { txt = 'שומר טיוטה…' }
    else if (t.dirty) { cls = 'warn'; txt = 'טיוטה נשמרה ' + (t.lastDraftSave ? t.lastDraftSave.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }) : '') + ' · לא נשמר לקובץ' }
    else { cls = 'ok'; txt = t.downloaded ? 'עותק נשלח להורדה ✓' : t.fileName ? 'נשמר ✓' : 'טיוטה מקומית ✓'; if (t.fileName) saveEl.dataset.file = t.fileName }
    saveEl.className = 'savestate ' + cls
    saveEl.textContent = txt
    saveEl.title = (t.fileName ? 'קובץ: ' + t.fileName + '\n' : '') + 'טיוטה נשמרת אוטומטית בדפדפן. Ctrl+S שומר לקובץ. לחיצה – פרטי שמירה.'
  }

  showSaveInfo() {
    const tab = app.tab
    const time = value => value ? new Date(value).toLocaleTimeString('he-IL') : 'אין רישום בהפעלה זו'
    dialog({
      title: 'שמירת החיבור · ' + tab.meta.title, size: 'small', body: el('div', {},
        el('p', {}, 'טיוטה בדפדפן · ' + time(tab.lastDraftSave)),
        el('p', {}, (tab.downloaded ? 'עותק נשלח להורדה · ' : 'שמירה מאומתת בהפעלה זו · ') + time(tab.lastFileSave)),
        el('p', {}, tab.dirty ? 'יש עריכה שטרם נשמרה לקובץ' : 'אין שינויים ממתינים לקובץ')),
      buttons: [{ label: 'שמירה בשם', cls: 'pri', click: close => { close(); return F.saveAs() } }, { label: 'היסטוריית החיבור', click: close => { close(); return versionsDialog() } }, { label: 'סגירה' }],
    })
  }
}
