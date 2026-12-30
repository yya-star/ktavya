import { sections } from './settings/sections.js'
import { settingsPage } from './settings/pages.js'
import { officeRibbon } from '../shell/ribbon/places.js'
// חלון ההגדרות (כל הלשוניות) והקלטת קיצור מקלדת
import { el, clone } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { editorHooks } from '../../ctx/editor.js'
import { events } from '../../ctx/events.js'
import { dialog } from '../dom.js'
import { saveDocView } from '../shell/docview-state.js'
import { VISUAL_FLAGS } from '../shell/visual-flags.js'
import { commands, runCommand } from '../../commands.js'
import { tCommon } from './settings/common.js'
import { tWrite } from './settings/write.js'
import { tSystems } from './settings/systems.js'
import { tStyles } from './settings/styles.js'
import { tLayout } from './settings/layout.js'
import { tKeys } from './settings/keys.js'
import { tUI } from './settings/ui.js'
import { tDev } from './settings/dev.js'
import { groupScopes } from './settings/scopes.js'
import { formsTidy } from './controls.js'
import { setLanguage, shownText } from '../i18n/translate.js'

// ===================== הגדרות =====================
// נושאים בעמודה בצד (שם, שורת משנה ותיאור); בראש התוכן – קפיצה לסעיפים. החיפוש מוביל להגדרה עצמה, במקומה,
// ולא מציג עותק שלה: אותה בקרה, אותו ביטול.
const TOPICS = [
  ['common', 'הגדרות נפוצות', 'גופן, עמוד, פתיחה ושמירה', 'השינויים הנפוצים ביותר בחיבור ובהעדפות האישיות.'],
  ['write', 'כתיבה', 'הקלדה, כיוון, פסקאות', 'התנהגות העורך: ביאורים, הדבקה, כיווניות וריווח פסקאות.'],
  ['systems', 'מערכות הערות', 'מספור, ציונים, עיצוב', 'בחרו מערכת ברשימה כדי לעצב את הציון, המספור ואופן העריכה שלה.'],
  ['styles', 'סגנונות וטיפוגרפיה', 'גופנים, כותרות ותווים', 'עיצוב אחיד לפסקאות, לכותרות ולתווים בחיבור.'],
  ['layout', 'עימוד ומדורים', 'תבניות, עמודים, טורים', 'מבנה הספר: מידות, שוליים, טורים, מדורי ביאורים ופרופילי הפקה.'],
  ['keys', 'קיצורי מקלדת', 'חיפוש והתאמת קיצורים', 'לחיצה על שדה קיצור – ואז צירוף המקשים החדש.'],
  ['ui', 'סרגלים וכלים', 'צבע, גישה מהירה, כלים', 'סביבת העבודה: ערכת צבעים, כפתורים, סרגלים, מודולים ושמירה.'],
  ['dev', 'למפתחים', 'השוואה לגרסה הקודמת', 'חזרה לגרסה הקודמת של שינויים גדולים – כדי להשוות ולדווח על באגים.']
]
const ORGANIZED_TOPICS = [
  ['common', 'הגדרות נפוצות', 'גופן, יישור ומידות', ''],
  ['write', 'כתיבה ועריכה', 'הקלדה, כיווניות והדבקה', ''],
  TOPICS[2],
  TOPICS[3],
  TOPICS[4],
  ['files', 'פתיחה, שמירה והדפסה', 'מסמכי Word, שמירה ובדיקות', ''],
  ['display', 'מראה ותצוגה', 'שפה, חלוניות ותצוגת החלון', ''],
  ['ui', 'התאמת כלים', 'רצועת הכלים וגישה מהירה', ''],
  TOPICS[5],
  ['dev', 'מתקדם ולמפתחים', 'אפשרויות ניסיוניות והשוואה', TOPICS[7][3]]
]
const TOPIC_GROUPS = { write: 'החיבור והכתיבה', files: 'סביבת העבודה' }

// השוואה בחיפוש: בלי ניקוד, בלי גרשיים, בלי הבדל בין אותיות גדולות לקטנות
const norm = t =>
  String(t || '')
    .replace(/[֑-ׇ]/g, '')
    .replace(/[״׳"']/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
// הטקסט של שורת הגדרה בלי התגיות ("נשמר בחיבור" / "העדפה אישית") ובלי הבקרות
const plainText = node => {
  const c = node.cloneNode(true)
  c.querySelectorAll('.scope,button,input,select,textarea').forEach(x => x.remove())
  return c.textContent.replace(/\s+/g, ' ').trim()
}
// מה נכנס לחיפוש: שם של שורת הגדרה, כותרת סעיף, וכפתור עם שם (לא בתוך טבלה)
const searchable = root =>
  [...root.querySelectorAll('label.l, h4, .frm-sec, button')].filter(
    n => !(n.matches('button') && (n.closest('.tbl, .set-jumps, .style-pref-list') || n.textContent.trim().length < 3))
  )
const nodeText = n => n.dataset.templateName || (n.matches('button') ? n.textContent.trim() : plainText(n))

// שמות האפשרויות והתיאור של תיבת סימון עוזרים כשמחפשים את הערך ולא את כותרת השדה.
function fieldTerms(node) {
  if (!node.matches('label.l')) return ''
  const field = node.nextElementSibling
  if (!field) return ''
  if (field.matches('label')) return field.textContent
  if (field.matches('select[data-font-picker]')) return ''
  return [...field.querySelectorAll('option')].map(o => o.textContent).join(' ')
}

// החלפת תבנית כותבת גם לזיכרון התבניות. ביטול צריך לשחזר את שתיהן יחד.
export function settingsRollback(meta, ux) {
  const word = meta.word
  const resizePage = word?.resizePage
  const backup = clone({
    systems: meta.systems,
    styles: meta.styles,
    layout: meta.layout,
    ...(ux ? { layouts: meta.layouts } : {}),
    settings: meta.settings,
    profiles: meta.profiles,
    profile: meta.profile
  })
  return () => {
    Object.assign(meta, clone(backup))
    if (word && meta.word === word) {
      if (resizePage === undefined) delete word.resizePage
      else word.resizePage = resizePage
    }
    if (ux && !('layouts' in backup)) delete meta.layouts
  }
}

export function settingsCommands(query, ux, open, close) {
  const words = norm(query).split(' ').filter(Boolean)
  const prefix = ux && ['קיצור', 'קיצורי'].includes(words[0]) && words.length > 1
  const terms = prefix ? words.slice(1) : words
  return [...commands.values()]
    .filter(c => c.name && terms.every(w => norm(c.name).includes(w)))
    .slice(0, 12)
    .map(c => ({
      name: c.name,
      select: () => {
        if (ux) return open('keys', { shortcut: c.id })
        close()
        setTimeout(() => runCommand(c.id), 0)
      }
    }))
}

// מתגי המראה חלים מיד, גם כשהגדרות החיפוש והביטול פועלות במצב הישן.
export function restoreSettingsPrefs(backup, ux) {
  const prefs = userPrefs.prefs
  const visualChanged = VISUAL_FLAGS.some(([key]) => backup[key] !== prefs[key])
  const langChanged = backup.uiLang !== prefs.uiLang
  for (const key of Object.keys(prefs)) if (!(key in backup)) delete prefs[key]
  Object.assign(prefs, clone(backup))
  userPrefs.savePrefs()
  if (ux || visualChanged) services.applyTheme()
  // שפת הממשק חלה מיד – גם הביטול מחזיר אותה מיד
  if (langChanged) setLanguage(prefs.uiLang)
}

export function settingsDialog(startTab = 'common') {
  const ux = userPrefs.prefs.uxSettings !== false
  const organized = ux && userPrefs.prefs.visualSettings !== false && officeRibbon(userPrefs.prefs)
  const topics = organized ? ORGANIZED_TOPICS : TOPICS
  const meta = docState.meta
  const rollback = settingsRollback(meta, ux)
  const prefsBackup = clone(userPrefs.prefs)
  let tab = topics.some(t => t[0] === startTab) ? startTab : 'common'
  const changed = () => editorHooks.metaChanged()
  let search = null
  const liveInfo = el('span', { class: 'set-live-info' }, 'השינויים חלים מיד. סגירה משאירה אותם בתוקף.')
  const d = dialog({
    title: 'הגדרות',
    size: organized ? 'settings settings-organized' : 'settings',
    focus: () => search,
    body: (b, close) => {
      const nav = el('div', { class: 'set-nav', role: 'tablist', 'aria-label': 'נושאי ההגדרות' })
      const content = el('div', { class: 'set-content' })
      let query = ''
      const memory = new Map()
      search = el('input', {
        type: 'search',
        class: 'set-search',
        'aria-label': 'חיפוש בהגדרות',
        placeholder: '🔎 חיפוש בכל ההגדרות (למשל: שוליים, מספור, גופן, שמירה)…'
      })
      search.addEventListener('input', () => {
        query = search.value.trim()
        draw()
      })
      const topicSelect =
        organized &&
        el(
          'select',
          { class: 'set-topic-select', 'aria-label': 'נושאי ההגדרות' },
          ...topics.map(([k, name]) => el('option', { value: k }, name))
        )
      if (organized) {
        topicSelect.onchange = () => open(topicSelect.value)
        search.addEventListener('keydown', e => {
          if (e.key === 'Escape' && query) {
            e.preventDefault()
            e.stopPropagation()
            open(tab)
          } else if (query && (e.key === 'ArrowDown' || e.key === 'Enter')) {
            const first = content.querySelector('.set-hit, .set-cmds .btn')
            if (first) {
              e.preventDefault()
              if (e.key === 'Enter') first.click()
              else first.focus()
            }
          }
        })
      }
      b.append(search, el('div', { class: 'set-grid' }, ...(organized ? [topicSelect] : []), nav, content))
      const S = {
        ux,
        organized,
        meta,
        changed,
        openStyleManager: () => {
          close()
          runCommand('style_manager')
        },
        setTab: (k, section) => {
          tab = k
          if (organized && section) memory.set(k, section)
        }
      }
      const builders = Object.fromEntries(
        Object.entries({
          common: tCommon,
          write: (c, redraw, ctx) => {
            tWrite(c, redraw, ctx)
            if (ctx.organized) tUI(c, redraw, ctx)
          },
          systems: tSystems,
          styles: tStyles,
          layout: tLayout,
          keys: tKeys,
          files: (c, redraw, ctx) => {
            tUI(settingsPage(c, 'open-save', 'פתיחה ושמירה'), redraw, ctx)
            tWrite(settingsPage(c, 'print', 'הדפסה ובדיקה'), redraw, ctx)
          },
          display: (c, redraw, ctx) => {
            const window = settingsPage(c, 'window', 'מראה החלון')
            tUI(window, redraw, ctx)
            tCommon(window, redraw, ctx)
            const workspace = settingsPage(c, 'workspace', 'סביבת הכתיבה')
            tUI(workspace, redraw, { ...ctx, page: 'workspace' })
            tCommon(workspace, redraw, { ...ctx, page: 'workspace' })
          },
          ui: tUI,
          dev: tDev
        }).map(([k, f]) => [
          k,
          (c, redraw) => {
            f(c, redraw, { ...S, page: k })
            if (formsTidy()) {
              const pages = [...c.children].filter(x => x.dataset.settingsSection)
              if (organized && pages.length) pages.forEach(groupScopes)
              else groupScopes(c)
            }
          }
        ])
      )
      // אינדקס החיפוש נבנה מהנושאים עצמם (בעותק מנותק), פעם אחת לכל חיפוש
      let index = null
      const getIndex = () => {
        if (index) return index
        index = []
        for (const [k] of topics) {
          // שמות הפקודות מגיעים ישירות מהרישום, בלי לבנות את טבלת הקיצורים פעמיים.
          if (ux && k === 'keys') continue
          const tmp = el('div', {})
          try {
            builders[k](tmp, () => {})
          } catch (e) {
            services.logError?.(e, 'settings: search index ' + k)
            continue
          }
          const seen = new Set()
          let section = ''
          let lastPage
          for (const [position, n] of searchable(tmp).entries()) {
            const text = nodeText(n)
            const page = n.closest('[data-settings-section]')
            const sectionId = page?.dataset.settingsSection
            if (organized && page !== lastPage) {
              section = page?.dataset.sectionTitle || ''
              lastPage = page
            }
            if (ux && n.matches('h4'))
              section = page && text !== page.dataset.sectionTitle ? page.dataset.sectionTitle + ' › ' + text : text
            const scope = n.querySelector('.scope')?.textContent
            const panel = organized ? n.closest('.sys-form [role=tabpanel]') : null
            const panelName =
              panel &&
              [...tmp.querySelectorAll('.sys-form [role=tab]')].find(b => b.getAttribute('aria-controls') === panel.id)
                ?.textContent
            const card = organized ? n.closest('.sec-card[data-section-card]') : null
            const cardId = card?.dataset.sectionCard
            const cardName = card?.querySelector('.sec-summary-name')?.textContent
            const id = ux ? [section, cardId, n.tagName, text].join('|') : text
            if (!text || text.length < 2 || seen.has(id)) continue
            seen.add(id)
            const path = [section !== text && section, panelName, cardName, scope].filter(Boolean).join(' · ')
            // גם הכיתוב שמוצג וגם השם הקודם שלו מוצאים את ההגדרה
            const both = (t = '') => (t ? (shownText(t) === t ? t : t + ' ' + shownText(t)) : '')
            const terms = ux
              ? norm([both(text), both(section), both(panelName), both(cardName), fieldTerms(n)].join(' '))
              : ''
            index.push({ k, text, tag: n.tagName, key: norm(both(text)), position, path, terms, sectionId, cardId })
          }
        }
        return index
      }
      function open(k, target = null) {
        tab = k
        query = ''
        search.value = ''
        index = null
        draw(target)
      }
      nav.addEventListener('keydown', e => {
        const tabs = [...nav.querySelectorAll('[role=tab]')]
        const i = tabs.indexOf(e.target)
        const next = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: tabs.length - 1 }[e.key]
        if (i < 0 || next === undefined) return
        e.preventDefault()
        const k = (next + tabs.length) % tabs.length
        tabs[k].click()
        nav.querySelectorAll('[role=tab]')[k].focus()
      })
      function drawNav() {
        if (organized) {
          if (query) topicSelect.selectedIndex = -1
          else topicSelect.value = tab
        }
        nav.replaceChildren(
          ...topics.flatMap(([k, name, sub]) =>
            [
              organized && TOPIC_GROUPS[k]
                ? el('div', { class: 'set-nav-caption', role: 'presentation' }, TOPIC_GROUPS[k])
                : null,
              el(
                'button',
                {
                  class: 'tab2' + (tab === k && !query ? ' active' : ''),
                  role: 'tab',
                  'aria-selected': tab === k && !query ? 'true' : 'false',
                  'data-sub': sub,
                  'data-topic': k,
                  'data-area': organized
                    ? null
                    : {
                        common: 'גישה מהירה',
                        write: 'כתיבה ועיצוב',
                        layout: 'מבנה הספר',
                        keys: 'סביבת העבודה'
                      }[k],
                  onclick: () => open(k)
                },
                name
              )
            ].filter(Boolean)
          )
        )
      }
      function draw(target = null) {
        liveInfo.hidden = userPrefs.prefs.visualSettings === false
        drawNav()
        content.replaceChildren()
        content.scrollTop = 0
        if (query) return drawSearch()
        const [, name, , about] = topics.find(t => t[0] === tab)
        const body = el('div', { class: 'set-topic' })
        content.append(
          el('h2', { class: 'set-title' }, name),
          ...(about ? [el('p', { class: 'set-about' }, about)] : [])
        )
        builders[tab](body, () => {
          const y = content.scrollTop
          draw()
          content.scrollTop = y
        })
        const secs = [...body.querySelectorAll('h4')].filter(
          h => plainText(h) && !(organized && h.closest('.sys-organized'))
        )
        sections(content, body, secs, plainText, memory, tab, target)
        content.append(body)
        if (target) {
          if (ux && target.shortcut) {
            const input = [...body.querySelectorAll('input[data-shortcut]')].find(
              x => x.dataset.shortcut === target.shortcut
            )
            if (input) {
              input.classList.add('set-found')
              input.scrollIntoView({ block: 'center' })
              input.focus({ preventScroll: true })
            }
            return
          }
          const nodes = searchable(body)
          const matches = x =>
            x &&
            x.tagName === target.tag &&
            nodeText(x) === target.text &&
            (!target.sectionId || x.closest('[data-settings-section]')?.dataset.settingsSection === target.sectionId) &&
            (!target.cardId || x.closest('[data-section-card]')?.dataset.sectionCard === target.cardId)
          const n = ux && matches(nodes[target.position]) ? nodes[target.position] : nodes.find(matches)
          if (n) {
            n.closest('.style-pref-card')?.dispatchEvent(new Event('show-card'))
            const section = n.closest('.sys-form [role=tabpanel]')
            if (section?.hidden) document.getElementById(section.getAttribute('aria-labelledby'))?.click()
            if (n.matches('.sys-form [role=tab]')) n.click()
            for (let p = n.parentElement; p && p !== body; p = p.parentElement) {
              if (p.matches('details')) p.open = true
            }
            n.classList.add('set-found')
            n.scrollIntoView({ block: 'center' })
            const ctl = n.matches('label.l')
              ? n.nextElementSibling?.matches?.('input,select,textarea,button')
                ? n.nextElementSibling
                : n.nextElementSibling?.querySelector?.('input,select,textarea,button')
              : n.matches('button')
                ? n
                : null
            ctl?.focus?.({ preventScroll: true })
          }
        }
      }
      function drawSearch() {
        const words = norm(query).split(' ').filter(Boolean)
        const hit = t => words.every(w => t.includes(w))
        const all = getIndex()
        const includeValues = ux && !all.some(i => hit(i.key))
        let total = 0
        let topicHits = 0
        const box = el('div', { class: 'set-results' })
        for (const [k, name, sub] of topics) {
          const hits = all.filter(i => i.k === k && (hit(i.key) || (includeValues && hit(i.terms))))
          if (!hits.length && !hit(norm(name + ' ' + sub))) continue
          total += Math.min(40, hits.length)
          if (!hits.length) topicHits++
          box.append(el('h3', { class: 'set-h' }, name))
          if (!hits.length)
            box.append(el('button', { class: 'set-hit', onclick: () => open(k) }, el('b', {}, 'פתיחת ' + name)))
          box.append(
            ...hits
              .slice(0, 40)
              .map(t =>
                el(
                  'button',
                  { class: 'set-hit', onclick: () => open(k, t) },
                  el('b', {}, t.text),
                  el('small', {}, ux && t.path ? name + ' › ' + t.path : name + ' · מעבר להגדרה')
                )
              )
          )
        }
        const cmds = settingsCommands(query, ux, open, close)
        if (cmds.length)
          box.append(
            el('h3', { class: 'set-h' }, 'פקודות'),
            el(
              'p',
              { class: 'hint' },
              ux
                ? 'בחרו פקודה לעריכת קיצור המקלדת שלה. להפעלת פקודות השתמשו ב־F2.'
                : 'לחיצה תסגור את ההגדרות ותפעיל את הפקודה.'
            ),
            el(
              'div',
              { class: 'set-cmds' },
              ...cmds.map(c =>
                el(
                  'button',
                  {
                    class: 'btn sm',
                    'aria-label': (ux ? 'עריכת קיצור לפקודה ' : 'הפעלת הפקודה ') + c.name,
                    onclick: c.select
                  },
                  c.name
                )
              )
            )
          )
        content.append(
          el('h2', { class: 'set-title' }, 'תוצאות חיפוש'),
          el(
            'p',
            { class: 'set-about', role: 'status' },
            total || topicHits || cmds.length
              ? [total && `${total} הגדרות`, topicHits && `${topicHits} נושאים`, cmds.length && `${cmds.length} פקודות`]
                  .filter(Boolean)
                  .join(' · ')
              : 'לא נמצאה הגדרה או פקודה. אפשר לנסות מילה קצרה יותר, למשל: גופן, עמוד, ביאור.'
          ),
          box
        )
      }
      draw()
    },
    buttons: [
      { label: 'סגירה', cls: 'pri' },
      {
        label: 'ביטול כל השינויים מאז הפתיחה',
        click: () => {
          rollback()
          const restoreView = userPrefs.prefs.noteOpen !== prefsBackup.noteOpen
          restoreSettingsPrefs(prefsBackup, ux)
          if (ux) {
            if (restoreView) {
              saveDocView()
              editorHooks.refreshNodeViews?.()
            }
            events.emit('notestrip')
            events.emit('onpage-ui')
          }
          changed()
          events.emit('ribbon')
          events.emit('qa')
        }
      }
    ]
  })

  // ההסבר עובר עם המתג החזותי בזמן אמת, בלי ליצור מחדש את הטופס הפעיל.
  d.box.querySelector('.dlg-foot').append(liveInfo)
  if (ux) {
    const button = d.box.querySelector('.dlg-foot .pri')
    button.title = 'השינויים נכנסים לתוקף מיד ונשמרים בסגירה'
  }
  return d
}
