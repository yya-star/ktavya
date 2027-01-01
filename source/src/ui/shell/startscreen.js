// מסך הפתיחה (prefs.startScreen): מסמך חדש, מה שנשאר מהפעם הקודמת וקבצים אחרונים. שום חיבור לא נפתח עד שבוחרים.
// נסגר מעצמו כשנפתח חיבור מכל דרך (תבנית, קובץ, לחיצה כפולה בסייר).
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { shapeTemplate } from '../../doc/model.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { commands } from '../../commands.js'
import { cmdIcon, uiIcon } from '../icons.js'
import { chk } from '../dialogs/controls.js'
import { folderOf, openRecent, when } from '../dialogs/recent.js'
import { forgetRecent, recentFiles, togglePin } from '../../io/fileops/recent.js'
import { forgetSession } from '../../io/fileops/session.js'
import { latestDraft } from '../../io/fileops/drafts.js'
import { restoreDraftTab } from '../../io/fileops/restore.js'
import { addTab, switchTab } from '../../io/fileops/tabs.js'
import { newFromTemplate, userTemplates } from '../../io/fileops/templates.js'
import { myLayouts } from '../../io/layoutstore.js'
import { familiarUi } from './visual-flags.js'
import { shapeCards } from './pageshapes.js'

let screen = null
export const startScreenOpen = () => !!screen?.isConnected
export function focusStartScreen() {
  if (!screen.contains(document.activeElement) && !document.querySelector('.dlg-back'))
    screen.querySelector('.ss-new').focus()
}

/** @param {import('../../io/fileops/lastsession.js').SessionRow[]} session */
export function openStartScreen(session) {
  if (startScreenOpen()) return
  let rows = session
  const lastActive = userPrefs.prefs.activeTab
  const body = el('div', { class: 'ss-lists' })

  const close = () => {
    off?.()
    document.removeEventListener('keydown', onKey, true)
    screen?.remove()
    screen = null
    events.emit('startscreen')
    docState.view?.focus()
  }
  const off = events.on('tab', () => {
    if (!docState.tab?.placeholder) close()
  })
  const onKey = e => {
    if (document.querySelector('.dlg-back, .menu')) return
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
    } else if (e.key === 'Tab') {
      const all = [...screen.querySelectorAll('button, input, [tabindex="0"]')].filter(x => x.getClientRects().length)
      const edge = e.shiftKey ? all[0] : all.at(-1)
      if (screen.contains(document.activeElement) && document.activeElement !== edge) return
      e.preventDefault()
      ;(e.shiftKey ? all.at(-1) : all[0]).focus()
    }
  }

  const openAll = async () => {
    const list = rows.filter(r => r.open)
    const tabs = []
    for (const r of list) {
      try {
        const tab = restoreDraftTab(r.id, await latestDraft(r.id))
        addTab(tab, false, false)
        tabs.push(tab)
      } catch (e) {
        console.warn('session open', r.id, e)
        services.toast('״' + r.title + '״ לא נפתח. הטיוטה נשארה ב"טיוטות ומסמכים שמורים".')
      }
    }
    const tab = tabs.find(t => t.docId === lastActive) || tabs[0]
    if (tab) switchTab(tab)
  }

  const tool = (label, text, run, cls = '') =>
    el(
      'button',
      {
        type: 'button',
        class: 'btn sm ' + cls,
        title: label,
        'aria-label': label,
        onclick: e => {
          e.stopPropagation()
          run()
          paint()
        }
      },
      text
    )
  const row = ({ name, detail, time, note, run, tools }) => {
    const r = el(
      'div',
      { class: 'rc-row', role: 'button', tabindex: '0', title: detail, onclick: run },
      el(
        'div',
        { class: 'rc-main' },
        el('div', { class: 'rc-name' }, name),
        el('div', { class: 'rc-path' }, ...detail.split(' · ').flatMap((s, i) => [i ? ' · ' : '', el('bdi', {}, s)]))
      ),
      note ? el('span', { class: 'ss-note' }, note) : null,
      el('div', { class: 'rc-time' }, when(time)),
      ...tools
    )
    r.addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.target === r) run()
    })
    return r
  }
  const place = (name, path) => (path ? name + ' · ' + folderOf(path) : name || 'טיוטה במחשב')

  const paint = () => {
    const shown = new Set(rows.map(r => String(r.filePath || '').toLowerCase()))
    // קובץ שמופיע למעלה לא חוזר למטה: מלמעלה הוא נפתח עם העריכות שלא נשמרו
    const recent = recentFiles().filter(f => !shown.has(f.path.toLowerCase()))
    const many = rows.filter(r => r.open).length > 1
    body.replaceChildren(
      ...(rows.length
        ? [
            el(
              'div',
              { class: 'ss-head' },
              el('h3', {}, 'מהפעם הקודמת'),
              many
                ? el('button', { type: 'button', class: 'btn sm ss-all', onclick: openAll }, 'פתיחת הכול כמו שהיה')
                : null
            ),
            el(
              'div',
              { class: 'ss-list ss-session' },
              ...rows.map(r =>
                row({
                  name: r.title,
                  detail: place(r.fileName, r.filePath),
                  time: r.modified,
                  note: r.unsaved ? 'לא נשמר לקובץ' : '',
                  run: () => services.file.openDraft(r.id),
                  tools: [
                    tool('הסרה מהרשימה (הטיוטה נשארת ב"טיוטות ומסמכים שמורים")', '✕', () => {
                      forgetSession(r.id)
                      rows = rows.filter(x => x !== r)
                    })
                  ]
                })
              )
            )
          ]
        : []),
      el('div', { class: 'ss-head' }, el('h3', {}, 'אחרונים')),
      recent.length
        ? el(
            'div',
            { class: 'ss-list ss-recent' },
            ...recent.map(f =>
              row({
                name: f.title || f.name,
                detail: place(f.name, f.path),
                time: f.time,
                run: () => openRecent(f.path, f.name),
                tools: [
                  tool(
                    f.pinned ? 'ביטול נעיצה' : 'נעיצה בראש הרשימה',
                    '📌',
                    () => togglePin(f.path),
                    'rc-pin' + (f.pinned ? ' on' : '')
                  ),
                  tool('הסרה מהרשימה (הקובץ עצמו לא נמחק)', '✕', () => forgetRecent(f.path))
                ]
              })
            )
          )
        : el('p', { class: 'hint' }, 'עדיין אין קבצים ברשימה. כל קובץ שתפתח או תשמור יופיע כאן.')
    )
  }

  const card = (icon, name, desc, run, cls = '') =>
    el(
      'button',
      { type: 'button', class: 'ss-card ' + cls, onclick: run },
      el('span', { class: 'ss-ic', html: icon }),
      el('strong', {}, name),
      el('span', {}, desc)
    )
  // הממשק המוכר: פתיחת קובץ למעלה, ואחריה צורות הדף והתבניות האישיות
  const shapes = () => [
    el(
      'div',
      { class: 'ss-top' },
      el('h2', {}, 'רושם'),
      el(
        'button',
        { type: 'button', class: 'btn ss-open', onclick: () => services.file.open() },
        el('span', { html: cmdIcon(commands.get('open')) }),
        'פתיחת קובץ Word או רושם…'
      )
    ),
    el('h3', {}, 'מסמך חדש: איך ייראה הדף?'),
    el(
      'div',
      { class: 'ss-shapes' },
      ...shapeCards(id => (id === 'plain' ? close() : services.file.newDoc(shapeTemplate(id))))
    ),
    el(
      'div',
      { class: 'ss-mine' },
      ...myLayouts().map(t => mineCard(t.name, () => services.file.newDoc({ myLayout: t.id }))),
      ...userTemplates().map(t => mineCard(t.name, () => newFromTemplate(t.id))),
      el(
        'button',
        { type: 'button', class: 'btn sm', 'data-new': 'leaflet', onclick: () => services.ui.newDoc('leaflet') },
        'עלון או מודעה…'
      ),
      el('button', { type: 'button', class: 'btn sm', onclick: () => services.ui.newDoc() }, 'עוד תבניות…')
    )
  ]
  const mineCard = (name, run) => el('button', { type: 'button', class: 'btn sm ss-tpl', onclick: run }, name)
  const plainCards = () => [
    el('h2', {}, 'רושם'),
    el(
      'div',
      { class: 'ss-cards' },
      card(cmdIcon(commands.get('new')), 'מסמך חדש', 'דף ריק', close, 'ss-new'),
      card(uiIcon('file'), 'מתבנית…', 'תבניות מוכנות והתבניות שלי', () => services.ui.newDoc()),
      card(cmdIcon(commands.get('open')), 'פתיחת קובץ…', 'רושם, Word או טקסט', () => services.file.open())
    )
  ]
  screen = el(
    'div',
    { class: 'start-screen', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'מסך הפתיחה' },
    el(
      'div',
      { class: 'ss-in' },
      ...(familiarUi() ? shapes() : plainCards()),
      body,
      el(
        'div',
        { class: 'ss-foot' },
        chk(
          userPrefs.prefs.startScreen === true,
          v => {
            userPrefs.prefs.startScreen = v
            userPrefs.savePrefs()
          },
          'להציג את המסך הזה בכל פתיחה'
        ),
        el('button', { type: 'button', class: 'btn sm', onclick: () => services.ui.library() }, 'כל הטיוטות…')
      )
    )
  )
  paint()
  document.body.append(screen)
  document.addEventListener('keydown', onKey, true)
  focusStartScreen()
}
