import { el } from '../../../util.js'

// Each subpage owns its controls. Switching pages preserves the live form and its callbacks.
export function settingsPage(parent, id, title) {
  const page = el('section', {
    class: 'set-section-page',
    'data-settings-section': id,
    'data-section-title': title,
    'aria-label': title
  })
  page.append(el('h3', { class: 'set-page-heading' }, title))
  parent.append(page)
  return page
}
