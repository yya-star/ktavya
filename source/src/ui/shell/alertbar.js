// פס התראה קבוע מעל המסמך (כמו סרגל "מסמך Word") – להתראות שדורשות תשומת לב ולא צריכות להיעלם אחרי כמה שניות:
// שמירה שנכשלה / קובץ נעול, שינויים מההפעלה הקודמת שלא נשמרו לקובץ, סגירה לא תקינה. התראה שייכת ללשונית (או לכל התוכנה),
// ונסגרת ב־✕ או כשהבעיה נפתרה (למשל שמירה מוצלחת – services.clearAlert).
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { events } from '../../ctx/events.js'
import { el } from '../../util.js'

export class AlertBar {
  constructor() {
    this.items = new Map() // key → { msg, actions, tab, kind }
    this.el = el('div', { class: 'alert-bar hidden', role: 'alert', dir: 'rtl' })
    this.expanded = false
    events.on('tab', () => {
      this.expanded = false
      this.draw()
    })
    events.on('tabs', () => {
      for (const [k, it] of this.items) if (it.tab && !docState.tabs.includes(it.tab)) this.items.delete(k)
      this.draw()
    })
  }
  // kind: 'warn' (ברירת מחדל) או 'info'; tab: null = לכל התוכנה
  show(key, msg, actions = [], { tab = docState.tab, kind = 'warn' } = {}) {
    this.items.set(key, { msg, actions, tab, kind })
    this.draw()
  }
  clear(key) {
    if (this.items.delete(key)) this.draw()
  }
  draw() {
    const all = [...this.items].filter(([, it]) => !it.tab || it.tab === docState.tab)
    const guided = userPrefs.prefs.uxFiles !== false
    const more = guided && all.length > 2
    if (!more) this.expanded = false
    // כשלי שמירה של החיבור הפעיל נשארים בראש גם כשהתקבלו אחריהם התראות כלליות.
    const priority = ([key, it]) => (/^(save|draft):/.test(key) ? 0 : it.kind === 'warn' ? 1 : 2)
    if (more) all.sort((a, b) => priority(a) - priority(b))
    const vis = guided ? all.slice(0, this.expanded ? all.length : 2) : all.slice(-2)
    this.el.style.maxHeight = this.expanded ? '35vh' : ''
    this.el.style.overflowY = this.expanded ? 'auto' : ''
    this.el.classList.toggle('hidden', !vis.length)
    this.el.replaceChildren(
      ...vis.map(([key, it]) =>
        el(
          'div',
          { class: 'ab-row ' + it.kind },
          el('span', { class: 'ab-ic', 'aria-hidden': 'true' }, it.kind === 'info' ? 'ℹ' : '⚠'),
          el('span', { class: 'ab-msg' }, it.msg),
          ...it.actions.map(a =>
            el(
              'button',
              {
                class: 'btn sm',
                onclick: () => {
                  if (a.close !== false) this.clear(key)
                  a.run()
                }
              },
              a.label
            )
          ),
          el(
            'button',
            { class: 'ab-x', title: 'סגירה', 'aria-label': 'סגירת ההתראה', onclick: () => this.clear(key) },
            '✕'
          )
        )
      )
    )
    if (more) {
      const toggle = el(
        'button',
        {
          class: 'btn sm ab-more',
          'aria-expanded': String(this.expanded),
          onclick: () => {
            this.expanded = !this.expanded
            this.draw()
            this.el.querySelector('.ab-more')?.focus()
          }
        },
        this.expanded ? 'פחות התראות' : 'עוד התראות (' + (all.length - 2) + ')'
      )
      this.el.children[1].after(toggle)
    }
  }
}
