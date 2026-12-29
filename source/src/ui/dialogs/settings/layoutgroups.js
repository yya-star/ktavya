import { el } from '../../../util.js'

// Other templates remain editable; they're separated from the settings for the current page shape.
export function appendLayoutRows(body, rows, template, organized) {
  const form = rows => el('div', { class: 'frm' }, ...rows.flatMap(r => r.nodes))
  if (!organized) {
    body.append(form(rows))
    return
  }
  const current = rows.filter(r => !r.only || r.only.includes(template))
  const others = rows.filter(r => r.only && !r.only.includes(template))
  if (current.length) body.append(form(current))
  if (others.length)
    body.append(el('details', { class: 'ly-more' }, el('summary', {}, 'הגדרות של צורות דף אחרות'), form(others)))
}
