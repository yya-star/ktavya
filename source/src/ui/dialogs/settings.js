// חלון ההגדרות (כל הלשוניות) והקלטת קיצור מקלדת
import { el, clone, MARK_FORMATS, HEADING_FORMATS, newId } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { editorHooks } from '../../ctx/editor.js'
import { events } from '../../ctx/events.js'
import { dialog, promptDlg } from '../dom.js'
import { RULE_STYLES, ruleStyle, setRuleStyle, SIDE_PLACES, sideConf, setSideConf } from '../../doc/notelook.js'
import { sideHeadsDialog } from '../notes/sideheads.js'
import { makeSortable, moveItem } from '../sortable.js'
import {
  ROLES,
  HEADING_DECOS,
  TEMPLATES,
  pageSizes,
  templateLayout,
  ensureSystemsAssigned,
  BOOK_SPACING,
  bookSpacingOf,
  setBottomColumns
} from '../../doc/model.js'
import { MODULES, moduleOn, setModule } from '../../app/modules.js'
import { commands } from '../../commands.js'
import { keyName, NOTE_EDIT_MODES } from '../../editor/notes.js'
import { RIBBON } from '../shell/ribbon.js'
import { MARK_POSITIONS, MARK_GAPS } from '../../doc/docstyles.js'
import { BIDI_MODES } from '../../editor/bidi.js'
import { MARGIN_PRESETS, chk, fontOpts, fontOptsReq, num, row, scope, sel, txt } from './controls.js'
import { specialIndentCtl } from './paragraph.js'
import { tCommon } from './settings/common.js'
import { tWrite } from './settings/write.js'
import { tSystems } from './settings/systems.js'
import { tStyles } from './settings/styles.js'
import { tLayout } from './settings/layout.js'
import { tKeys } from './settings/keys.js'
import { tUI } from './settings/ui.js'
import { tLook } from './settings/look.js'

// ===================== הגדרות =====================
// נושאים בעמודה בצד (שם, שורת משנה ותיאור); בראש התוכן – קפיצה לסעיפים. החיפוש מוביל להגדרה עצמה, במקומה,
// ולא מציג עותק שלה: אותה בקרה, אותו ביטול.
const TOPICS = [
  ['common', 'נפוץ', 'גופן, עמוד, פתיחה ושמירה', 'השינויים הנפוצים ביותר בחיבור ובהעדפות האישיות.'],
  ['write', 'כתיבה', 'הקלדה, כיוון, פסקאות', 'התנהגות העורך: ביאורים, הדבקה, כיווניות וריווח פסקאות.'],
  ['systems', 'מערכות הערות', 'מספור, ציונים, עיצוב', 'בחרו מערכת ברשימה כדי לעצב את הציון, המספור ואופן העריכה שלה.'],
  ['styles', 'סגנונות וטיפוגרפיה', 'גופנים, כותרות ותווים', 'עיצוב אחיד לפסקאות, לכותרות ולתווים בחיבור.'],
  ['layout', 'עימוד ומדורים', 'תבניות, עמודים, טורים', 'מבנה הספר: מידות, שוליים, טורים, מדורי ביאורים ופרופילי הפקה.'],
  ['keys', 'קיצורי מקלדת', 'חיפוש והתאמת קיצורים', 'לחיצה על שדה קיצור – ואז צירוף המקשים החדש.'],
  ['ui', 'ממשק וסרגל', 'צבע, גישה מהירה, כלים', 'סביבת העבודה: ערכת צבעים, כפתורים, סרגלים, מודולים ושמירה.'],
  ['look', 'עיצוב הממשק', 'מראה רגיל או ניסיוני', 'מראה הממשק: הרגיל, או גרסת הניסיון של המראה החדש. אפשר תמיד לחזור.']
]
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
    n => !(n.matches('button') && (n.closest('.tbl, .set-jumps') || n.textContent.trim().length < 3))
  )
const nodeText = n => (n.matches('button') ? n.textContent.trim() : plainText(n))

export function settingsDialog(startTab = 'common') {
  const meta = docState.meta
  const backup = clone({
    systems: meta.systems,
    styles: meta.styles,
    layout: meta.layout,
    settings: meta.settings,
    profiles: meta.profiles,
    profile: meta.profile
  })
  const prefsBackup = clone(userPrefs.prefs)
  let tab = TOPICS.some(t => t[0] === startTab) ? startTab : 'common'
  const changed = () => editorHooks.metaChanged()
  let search = null
  const d = dialog({
    title: 'הגדרות',
    size: 'settings',
    focus: () => search,
    body: b => {
      const nav = el('div', { class: 'set-nav', role: 'tablist', 'aria-label': 'נושאי ההגדרות' })
      const content = el('div', { class: 'set-content' })
      let query = ''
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
      b.append(search, el('div', { class: 'set-grid' }, nav, content))
      const S = {
        meta,
        changed,
        setTab: k => {
          tab = k
        }
      }
      const builders = Object.fromEntries(
        Object.entries({
          common: tCommon,
          write: tWrite,
          systems: tSystems,
          styles: tStyles,
          layout: tLayout,
          keys: tKeys,
          ui: tUI,
          look: tLook
        }).map(([k, f]) => [k, (c, redraw) => f(c, redraw, S)])
      )
      // אינדקס החיפוש נבנה מהנושאים עצמם (בעותק מנותק), פעם אחת לכל חיפוש
      let index = null
      const getIndex = () => {
        if (index) return index
        index = []
        for (const [k] of TOPICS) {
          const tmp = el('div', {})
          try {
            builders[k](tmp, () => {})
          } catch (e) {
            services.logError?.(e, 'settings: search index ' + k)
            continue
          }
          const seen = new Set()
          for (const n of searchable(tmp)) {
            const text = nodeText(n)
            if (!text || text.length < 2 || seen.has(text)) continue
            seen.add(text)
            index.push({ k, text, tag: n.tagName, key: norm(text) })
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
      function drawNav() {
        nav.replaceChildren(
          ...TOPICS.map(([k, name, sub]) =>
            el(
              'button',
              {
                class: 'tab2' + (tab === k && !query ? ' active' : ''),
                role: 'tab',
                'aria-selected': tab === k && !query ? 'true' : 'false',
                'data-sub': sub,
                onclick: () => open(k)
              },
              name
            )
          )
        )
      }
      function draw(target = null) {
        drawNav()
        content.replaceChildren()
        content.scrollTop = 0
        if (query) return drawSearch()
        const [, name, , about] = TOPICS.find(t => t[0] === tab)
        const body = el('div', { class: 'set-topic' })
        content.append(el('h2', { class: 'set-title' }, name), el('p', { class: 'set-about' }, about))
        builders[tab](body, () => {
          const y = content.scrollTop
          draw()
          content.scrollTop = y
        })
        const secs = [...body.querySelectorAll('h4')].filter(h => plainText(h))
        if (secs.length > 1)
          content.append(
            el(
              'div',
              { class: 'set-jumps' },
              ...secs.map(h =>
                el('button', { class: 'btn sm', onclick: () => h.scrollIntoView({ block: 'start' }) }, plainText(h))
              )
            )
          )
        content.append(body)
        if (target) {
          const n = searchable(body).find(x => x.tagName === target.tag && nodeText(x) === target.text)
          if (n) {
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
        let total = 0
        const box = el('div', { class: 'set-results' })
        for (const [k, name, sub] of TOPICS) {
          const hits = all.filter(i => i.k === k && hit(i.key))
          if (!hits.length && !hit(norm(name + ' ' + sub))) continue
          total += hits.length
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
                  el('small', {}, name + ' · מעבר להגדרה')
                )
              )
          )
        }
        const cmds = [...commands.values()].filter(c => c.name && hit(norm(c.name))).slice(0, 12)
        if (cmds.length)
          box.append(
            el('h3', { class: 'set-h' }, 'פקודות'),
            el(
              'div',
              { class: 'set-cmds' },
              ...cmds.map(c =>
                el(
                  'button',
                  {
                    class: 'btn sm',
                    onclick: () => {
                      d.close?.()
                      setTimeout(() => c.run(), 0)
                    }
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
            total || cmds.length
              ? `${total} הגדרות · ${cmds.length} פקודות. לחיצה – מעבר להגדרה במקומה.`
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
          Object.assign(meta, clone(backup))
          for (const k of Object.keys(userPrefs.prefs)) if (!(k in prefsBackup)) delete userPrefs.prefs[k]
          userPrefs.prefs = Object.assign(userPrefs.prefs, clone(prefsBackup))
          userPrefs.savePrefs()
          changed()
          events.emit('ribbon')
          events.emit('qa')
        }
      }
    ]
  })

  return d
}
