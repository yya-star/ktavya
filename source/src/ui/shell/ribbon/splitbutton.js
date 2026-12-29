// כפתור בשני חלקים, כמו ב־Word: האייקון מבצע את הפעולה, והחץ שלידו רק פותח אפשרויות.
// כפתור שהחץ בתוך הכיתוב שלו ("צורת הדף ▾") אינו כזה: כל לחיצה עליו פותחת תפריט.
import { el } from '../../../util.js'
import { menu } from '../../dom.js'

/** @param {HTMLElement} main @param {string} choice מה בוחרים בחץ @param {() => object[]} items */
export function splitButton(main, choice, items) {
  const more = el(
    'button',
    {
      type: 'button',
      class: 'rb split-more',
      title: choice,
      'aria-label': choice,
      'aria-haspopup': 'menu',
      onmousedown: e => e.preventDefault(),
      onclick: () => menu(more, items())
    },
    '▾'
  )
  return el('span', { class: 'rb-split' }, main, more)
}
