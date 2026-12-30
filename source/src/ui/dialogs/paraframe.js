// חלק "מסגרת וטאבים" בחלון הפסקה (שתי לשוניות – "גבול ורקע" ו"טאבים") – הזחה מהסוף, גבול, צבע גבול, רקע, תחנות טאב עם מוליך (doc/paraframe.js).
// a = מאפייני הפסקה, f = השינויים שהחלון יחיל
import { el } from '../../util.js'
import { BORDERS, TAB_ALIGNS, LEADERS, parseTabs, formatTabs } from '../../doc/paraframe.js'
import { num, row, sel } from './controls.js'

/** צבע, או בלי: תיבה שמבטלת אותו @param {string | null} val @param {(v: string | null) => void} on @param {string} [none] */
export const colorField = (val, on, none = 'בלי') => {
  const box = el('span', { style: { display: 'inline-flex', gap: '4px', alignItems: 'center' } })
  const c = el('input', { type: 'color', value: val || '#444444' })
  const clear = el(
    'label',
    { class: 'hint' },
    el('input', { type: 'checkbox', checked: val ? null : true }),
    ' ' + none
  )
  c.addEventListener('input', () => {
    clear.firstChild.checked = false
    on(c.value)
  })
  clear.firstChild.addEventListener('change', () => on(clear.firstChild.checked ? null : c.value))
  box.append(c, clear)
  return box
}

function tabsEditor(cur, on) {
  let list = parseTabs(cur)
  const box = el('div', {})
  const draw = () => {
    box.replaceChildren()
    const grid = el(
      'div',
      { class: 'tabs-rows' },
      el('span', { class: 'hint' }, 'מיקום (מ״מ)'),
      el('span', { class: 'hint' }, 'יישור'),
      el('span', { class: 'hint' }, 'מוליך'),
      el('span')
    )
    list.forEach((t, i) =>
      grid.append(
        num(
          t.pos,
          v => {
            t.pos = v || 0
            on(formatTabs(list.filter(x => x.pos > 0)))
          },
          1,
          0,
          400
        ),
        sel(TAB_ALIGNS, t.align, v => {
          t.align = v
          t.fixed = v !== 'start' // תחנה שיישורה נבחר עומדת במקומה, ולא בסוף השורה
          on(formatTabs(list))
        }),
        sel(LEADERS, t.leader, v => {
          t.leader = v
          on(formatTabs(list))
        }),
        el(
          'button',
          {
            class: 'btn',
            onclick: () => {
              list.splice(i, 1)
              on(formatTabs(list))
              draw()
            }
          },
          'הסרה'
        )
      )
    )
    box.append(
      grid,
      el(
        'div',
        { style: { display: 'flex', gap: '6px', marginTop: '4px' } },
        el(
          'button',
          {
            class: 'btn',
            onclick: () => {
              list.push({ pos: (list.at(-1)?.pos || 0) + 20, align: 'start', leader: 'none', fixed: false })
              on(formatTabs(list))
              draw()
            }
          },
          '+ תחנה'
        ),
        el(
          'button',
          {
            class: 'btn',
            title: 'למשל: שם ...... עמוד',
            onclick: () => {
              list = list.filter(t => t.align !== 'end')
              list.push({ pos: 120, align: 'end', leader: 'dot', fixed: false })
              on(formatTabs(list))
              draw()
            }
          },
          '+ טאב לסוף השורה עם נקודות'
        )
      )
    )
  }
  draw()
  return box
}

// חלון הפסקה בלשוניות – הזחה מהסוף עוברת ללשונית "הזחה וריווח", גבול ורקע בלשונית משלהם, הטאבים בלשונית משלהם
export const indentEndRow = (a, f) =>
  row(
    'הזחה מהסוף (em)',
    num(a.indentEnd, x => {
      f.indentEnd = x
    })
  )

const CUSTOM = 'edges' // גבול לכל צד לחוד, מהחלון "גבולות והצללה"
export function frameSection(a, f) {
  const custom = !!a.edges && a.edges !== 'none'
  return [
    ...row(
      'גבול',
      sel(custom ? [...BORDERS, [CUSTOM, 'מותאם']] : BORDERS, custom ? CUSTOM : a.border || '', x => {
        f.edges = x === CUSTOM ? a.edges : null
        f.border = x === CUSTOM ? null : x || null
      })
    ),
    ...row(
      'צבע הגבול',
      colorField(a.borderColor, x => {
        f.borderColor = x
      })
    ),
    ...row(
      'רקע (הצללה)',
      colorField(a.shade, x => {
        f.shade = x
      })
    ),
    el('div', { class: 'hint', style: { gridColumn: '1 / -1' } }, 'נשמר ב־Word כגבולות והצללה אמיתיים.')
  ]
}

export function tabsSection(a, f) {
  return [
    ...row(
      'תחנות טאב',
      tabsEditor(a.tabs, x => {
        f.tabs = x
      })
    ),
    el(
      'div',
      { class: 'hint', style: { gridColumn: '1 / -1' } },
      'Tab בפסקה מקפיץ לתחנה הבאה. טאב לסוף השורה דוחף את מה שאחריו לסוף השורה עם מוליך (כמו בתוכן עניינים). נשמר ב־Word כתחנות טאב אמיתיות.'
    )
  ]
}
