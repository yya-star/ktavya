// @ts-check
// הגלריות שבחץ של תבליטים, מספור ורשימה מרובת רמות (paragraph.js). לחיצה על התבנית הנוכחית מבטלת את הרשימה
import { el } from '../../../util.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { LIST_KINDS, MULTILEVEL, cleanLevels, kindLevel, kindOf, sameFormat } from '../../../doc/listformat.js'
import { applyFormat, commands, currentList, currentSpec, removeList, runCommand } from '../../../commands.js'
import { flips } from '../../../doc/listlabels.js'
import { listThumb } from '../../listpreview.js'
import { closePanel, openPanel } from './panel.js'

/** @typedef {import('../../../doc/listformat.js').ListLevel} ListLevel */

// החץ פונה אל הטקסט: ברשימה עברית הטקסט משמאל לתבליט
const LIBRARY = [
  ['•', 'עיגול מלא'],
  ['◦', 'עיגול ריק קטן'],
  ['○', 'עיגול ריק'],
  ['▪', 'ריבוע מלא'],
  ['□', 'ריבוע ריק'],
  ['◆', 'מעוין'],
  ['❖', 'ארבעה מעוינים'],
  ['★', 'כוכב'],
  ['✓', 'סימן וי'],
  ['➢', 'ראש חץ'],
  ['←', 'חץ'],
  ['–', 'קו']
]
const RECENT = 6
/** @param {string} text @returns {ListLevel} */
const bullet = text => ({ fmt: 'bullet', text })
const recent = () => cleanLevels(userPrefs.prefs.recentBullets) || []
/** @param {ListLevel} spec */
export function rememberBullet(spec) {
  userPrefs.prefs.recentBullets = [spec, ...recent().filter(old => !sameFormat(old, spec))].slice(0, RECENT)
  userPrefs.savePrefs?.()
}

const keep = e => e.preventDefault()
const hidden = id => userPrefs.prefs.ribbon?.hidden?.includes(id) || !commands.has(id)

/** @param {string} title @param {boolean} on @param {() => void} pick @param {any} content @param {string | null} [id] */
const cell = (title, on, pick, content, id = null) =>
  el(
    'button',
    {
      type: 'button',
      class: 'lg-cell' + (on ? ' on' : ''),
      title,
      'aria-label': title,
      'aria-pressed': String(on),
      'data-cmd': id,
      onmousedown: keep,
      onclick: () => {
        closePanel()
        pick()
      }
    },
    content
  )
/** @param {string} id @param {string} [label] */
const link = (id, label) =>
  hidden(id)
    ? null
    : el(
        'button',
        {
          type: 'button',
          class: 'lg-link',
          'data-cmd': id,
          onmousedown: keep,
          onclick: () => {
            closePanel()
            runCommand(id)
          }
        },
        label || commands.get(id).name
      )
/** @param {string} name @param {any[]} cells @param {string} [cls] */
const shelf = (name, cells, cls = '') =>
  cells.length
    ? [
        el('div', { class: 'lg-head' }, name),
        el('div', { class: 'lg-grid ' + cls, role: 'group', 'aria-label': name }, ...cells)
      ]
    : []
const none = on =>
  cell('ללא', on, () => currentList() && removeList(), el('span', { class: 'lg-none' }, 'ללא'), 'list_none')

/** פותח וסוגר. בפתיחה מהמקלדת המיקוד עובר לתבנית הנוכחית @param {HTMLElement} button @param {string} title
 * @param {() => any[]} content */
function toggle(button, title, content) {
  if (button.getAttribute('aria-expanded') === 'true') return closePanel()
  openPanel(button, content(), title)
  const panel = /** @type {HTMLElement} */ (document.querySelector('.ribbon-panel'))
  panel.classList.add('list-gallery')
  panel.addEventListener('keydown', move)
  if (button.parentElement.contains(document.activeElement)) focusFirst(panel)
}
/** @param {HTMLElement} panel */
const focusFirst = panel =>
  /** @type {HTMLElement | null} */ (panel.querySelector('.lg-cell.on') || panel.querySelector('.lg-cell'))?.focus()

/** חצים: אל התא הקרוב בכיוון החץ @param {KeyboardEvent} e */
function move(e) {
  const way = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key]
  if (!way || !(e.target instanceof HTMLElement)) return
  e.preventDefault()
  const box = /** @type {HTMLElement} */ (e.currentTarget),
    center = x => {
      const r = x.getBoundingClientRect()
      return [r.left + r.width / 2, r.top + r.height / 2]
    },
    from = center(e.target)
  let best = null,
    least = Infinity
  for (const other of box.querySelectorAll('button')) {
    const at = center(other),
      ahead = (at[0] - from[0]) * way[0] + (at[1] - from[1]) * way[1],
      aside = Math.abs((at[0] - from[0]) * way[1]) + Math.abs((at[1] - from[1]) * way[0])
    if (ahead < 2 || (way[0] && aside > 12)) continue
    if (ahead + 2 * aside < least) {
      least = ahead + 2 * aside
      best = other
    }
  }
  best?.focus()
}

/** @param {HTMLElement} button */
export const bulletGallery = button =>
  toggle(button, 'תבליטים', () => {
    const now = currentSpec(),
      glyph = (spec, name) =>
        cell(
          name,
          sameFormat(now, spec),
          () => {
            if (applyFormat({ spec })) rememberBullet(spec)
          },
          el(
            'span',
            {
              class: 'lg-glyph' + (flips(spec) ? ' flip' : ''),
              style: { color: spec.color || null, fontWeight: spec.bold ? '700' : null }
            },
            spec.text
          )
        )
    return [
      ...shelf(
        'תבליטים אחרונים',
        recent().map(spec => glyph(spec, LIBRARY.find(b => b[0] === spec.text)?.[1] || 'תבליט: ' + spec.text))
      ),
      ...shelf('ספריית תבליטים', [none(!now), ...LIBRARY.map(([text, name]) => glyph(bullet(text), name))]),
      el(
        'div',
        { class: 'lg-links' },
        link('list_bullet_new'),
        link('list_indents'),
        link('list_sink', 'הורדת הפריט רמה (Tab)'),
        link('list_lift', 'העלאת הפריט רמה (Shift+Tab)')
      )
    ]
  })

/** @type {Record<string, string>} */
const KIND_COMMANDS = {
  decimal: 'list_num',
  heb: 'list_heb',
  'heb-g': 'list_hebg',
  'heb-paren': 'list_heb_paren',
  alpha: 'list_alpha'
}
/** @type {Record<string, string>} */
const KIND_NAMES = {
  decimal: 'מספרים עם נקודה',
  'decimal-paren': 'מספרים עם סוגר',
  'decimal-parens': 'מספרים בסוגריים',
  'decimal-dash': 'מספרים עם קו',
  heb: 'אותיות עבריות עם נקודה',
  'heb-paren': 'אותיות עבריות עם סוגר',
  'heb-parens': 'אותיות עבריות בסוגריים',
  'heb-g': 'אותיות עבריות עם גרש',
  alpha: 'אותיות לטיניות קטנות עם נקודה',
  'alpha-paren': 'אותיות לטיניות קטנות עם סוגר',
  'upper-alpha': 'אותיות לטיניות גדולות עם נקודה',
  'upper-alpha-paren': 'אותיות לטיניות גדולות עם סוגר',
  roman: 'ספרות רומיות קטנות',
  'upper-roman': 'ספרות רומיות גדולות'
}
/** @param {HTMLElement} button */
export const numberGallery = button =>
  toggle(button, 'מספור', () => {
    const now = currentSpec(),
      kind = now && kindOf(now, 0)
    return [
      ...shelf(
        'ספריית מספור',
        [
          none(!now),
          ...LIST_KINDS.filter(k => !KIND_COMMANDS[k] || !hidden(KIND_COMMANDS[k])).map(k =>
            cell(
              KIND_NAMES[k],
              k === kind,
              () => applyFormat({ spec: kindLevel(k, 0) }),
              listThumb([kindLevel(k, 0)], [0, 0, 0]),
              KIND_COMMANDS[k]
            )
          )
        ],
        'thumbs'
      ),
      el(
        'div',
        { class: 'lg-links' },
        link('list_format_new'),
        link('list_value'),
        link('list_from_one'),
        link('list_continue'),
        link('list_indents')
      )
    ]
  })

/** @param {HTMLElement} button */
export const levelsGallery = button =>
  toggle(button, 'רשימה מרובת רמות', () => {
    const list = currentList(),
      now = list?.ruled ? list.levels : null
    return [
      ...shelf(
        'ספריית רשימות',
        [
          none(!list),
          ...MULTILEVEL.map(({ name, levels }) =>
            cell(
              name,
              !!now && levels.every((spec, l) => sameFormat(now[l], spec)),
              () => applyFormat({ levels }),
              listThumb(levels, [0, 1, 2])
            )
          )
        ],
        'thumbs levels'
      ),
      el(
        'div',
        { class: 'lg-links' },
        link('list_levels'),
        link('list_sink', 'הורדת הפריט רמה (Tab)'),
        link('list_lift', 'העלאת הפריט רמה (Shift+Tab)'),
        link('list_indents'),
        link('list_restart')
      )
    ]
  })
