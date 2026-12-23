import { el, newId } from '../../../util.js'
import { scope, txt } from '../controls.js'
export function productionProfiles(c, redraw, { meta, changed }) {
  const L = meta.layout
  // פרופילים
  c.append(el('h4', { style: { margin: '14px 0 6px' } }, 'פרופילי הפקה ', scope('doc')))
  c.append(el('div', { class: 'hint' }, 'פרופיל מסתיר מדורים בתצוגה ובהדפסה בלבד – התוכן נשאר בקובץ.'))
  for (const p of meta.profiles) {
    const chips = el('div', { class: 'chips' })
    for (const s of L.sections)
      chips.append(
        el(
          'span',
          {
            class: 'chip' + (p.hide.includes(s.id) ? '' : ' on'),
            title: 'לחיצה: הצגה/הסתרה',
            onclick: () => {
              p.hide = p.hide.includes(s.id) ? p.hide.filter(x => x !== s.id) : [...p.hide, s.id]
              changed()
              redraw()
            }
          },
          s.title
        )
      )
    c.append(
      el(
        'div',
        { class: 'sec-card' },
        el(
          'div',
          { class: 'sc-head' },
          el('input', {
            type: 'radio',
            name: 'prof',
            checked: meta.profile === p.id || null,
            onchange: () => {
              meta.profile = p.id
              changed()
            }
          }),
          txt(p.name, v => {
            p.name = v
            changed()
          })
        ),
        chips
      )
    )
  }
  c.append(
    el(
      'button',
      {
        class: 'btn sm',
        onclick: () => {
          meta.profiles.push({ id: 'p' + newId(), name: 'דף לשיעור', hide: [] })
          changed()
          redraw()
        }
      },
      '+ פרופיל'
    )
  )
}
