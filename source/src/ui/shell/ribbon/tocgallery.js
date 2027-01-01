// @ts-check
// הכפתור "תוכן עניינים": לחיצה מוסיפה, והחץ פותח גלריה של מראות מוכנים (doc/toclook.js) ואת שאר הפעולות.
import { applyTocLook } from '../../../commands/toc.js'
import { hasWordToc } from '../../../commands/wordtoc.js'
import { docState } from '../../../ctx/doc.js'
import { runCommand } from '../../../commands/keys.js'
import { lookAttrs, lookOfToc, TOC_LOOKS } from '../../../doc/toclook.js'
import { schema } from '../../../doc/schema.js'
import { findBlock } from '../../../editor/refblocks.js'
import { el } from '../../../util.js'
import { tocSample } from '../../dialogs/toc.js'
import { closePanel, openPanel } from './panel.js'
import { splitCommands } from './catalog.js'
import { commandMenuItem } from '../../commandmenu.js'

const keep = e => e.preventDefault()

function card(look, current) {
  const attrs = { ...schema.nodes.toc.create().attrs, depth: 3, ...lookAttrs(look.id) }
  return el(
    'button',
    {
      type: 'button',
      class: 'toc-card' + (look.id === current ? ' on' : ''),
      'data-toc-look': look.id,
      'aria-pressed': String(look.id === current),
      onmousedown: keep,
      onclick: () => {
        closePanel()
        applyTocLook(look.id)
      }
    },
    tocSample(attrs),
    el('span', {}, look.name)
  )
}

/** @param {HTMLElement} main הכפתור של הפקודה toc */
export function tocButton(main) {
  const more = el(
    'button',
    {
      type: 'button',
      class: 'rb split-more',
      title: 'מראות מוכנים ואפשרויות',
      'aria-label': 'מראות מוכנים של תוכן העניינים',
      'aria-expanded': 'false',
      onmousedown: keep
    },
    '▾'
  )
  more.onclick = () => {
    if (more.getAttribute('aria-expanded') === 'true') return closePanel()
    const word = docState.meta.word,
      now = word ? hasWordToc() : findBlock('toc', a => !a.of)
    openPanel(
      more,
      [
        // במסמך Word המראה הוא של הסגנונות שבקובץ
        ...(word
          ? []
          : [el('div', { class: 'toc-cards' }, ...TOC_LOOKS.map(l => card(l, now && lookOfToc(now.node.attrs))))]),
        el(
          'div',
          { class: 'shape-links' },
          ...splitCommands.toc.map(id => {
            const { label, disabled, title } = commandMenuItem(id) || {}
            return el(
              'button',
              {
                type: 'button',
                'data-cmd': id,
                disabled: disabled || (id !== 'toc_options' && !now) ? true : null,
                title,
                onmousedown: keep,
                onclick: () => {
                  closePanel()
                  runCommand(id)
                }
              },
              label
            )
          })
        )
      ],
      'תוכן עניינים'
    )
    document.querySelector('.ribbon-panel')?.classList.add('toc-panel')
  }
  return el('span', { class: 'rb-split' }, main, more)
}
