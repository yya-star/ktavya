// שורת הכותרת: שם התוכנה, לשוניות החיבורים, כפתור "+" וסרגל הגישה המהירה עם מצב השמירה
import { app } from '../ctx.js'
import { el } from '../util.js'
import { runCommand } from '../commands.js'
import { store } from '../storage.js'
import { versionsDialog } from './dialogs.js'
import { dialog, promptDlg } from './dom.js'
import * as F from '../fileops.js'

export const APP_VERSION = '2.6'

export class TitleBar {
  constructor() {
    this.tabsEl = el('div', { class: 'doctabs' })
    this.saveEl = el('button', { class: 'savestate', onclick: () => this.showSaveInfo() })
    const brand = el('div', { class: 'brand', title: `כתביא ${APP_VERSION} – מעבד תמלילים תורני` }, 'כתביא')
    const newTabBtn = el('button', { class: 'newtab', title: 'חיבור חדש (Alt+N)', onclick: () => runCommand('new') }, '+')
    // סרגל גישה מהירה: תמיד גלוי ליד הלשוניות (כמו בגרסה הראשונה)
    const qbtn = (cmd, ic, title) => el('button', { class: 'tb-btn', title, onclick: () => runCommand(cmd) }, ic)
    const qa = el('div', { class: 'qa', role: 'toolbar', 'aria-label': 'גישה מהירה' },
      qbtn('open', '📂', 'פתיחה (Ctrl+O)'), qbtn('save', '💾', 'שמירה (Ctrl+S)'), el('span', { class: 'qa-sep' }),
      qbtn('undo', '↶', 'ביטול (Ctrl+Z)'), qbtn('redo', '↷', 'ביצוע מחדש (Ctrl+Y)'), el('span', { class: 'qa-sep' }),
      qbtn('styles_pane', '¶', 'חלונית סגנונות (Alt+Shift+S)'), qbtn('settings', '⚙', 'הגדרות – עם חיפוש בכל האפשרויות'), el('span', { class: 'qa-sep' }),
      this.saveEl, qbtn('help', '?', 'עזרה'),
      el('button', { class: 'tb-btn leave-focus', onclick: () => app.ui.focusMode(), title: 'חזרה מכתיבה ממוקדת' }, 'חזרה לסרגלים'))
    this.el = el('div', { class: 'titlebar' }, brand, this.tabsEl, newTabBtn, qa)
    app.on('tabs', () => this.renderTabs())
    app.on('saved', () => { this.renderTabs(); this.renderSave() })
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
    if (t === app.tab) { F.markChanged(); document.title = n + ' – כתביא' }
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
