import { el } from '../../../util.js'

// Filter sibling controls in place. Do not re-create fields, callbacks or drafts.
export function sections(content, body, headings, label, memory, topic, target) {
  const pages = [...body.children].filter(n => n.dataset.settingsSection)
  if (pages.length) return pageSections(content, pages, memory, topic, target)
  if (headings.length < 2) return
  const bar = el('div', { class: 'set-jumps settings-sections', role: 'group', 'aria-label': 'סעיפי ההגדרות' })
  const parent = headings[0].parentElement
  const canFilter = headings.every(h => h.parentElement === parent) && !parent.closest('.sys-form')
  if (!canFilter) {
    for (const h of headings)
      bar.append(el('button', { class: 'btn sm', onclick: () => h.scrollIntoView({ block: 'start' }) }, label(h)))
    content.append(bar)
    return
  }
  const members = []
  let index = -1
  for (const node of parent.children) {
    if (headings.includes(node)) index++
    if (index >= 0) members.push([node, index])
  }
  function show(i) {
    memory.set(topic, i)
    for (const [node, k] of members) node.classList.toggle('section-excluded', i >= 0 && k !== i)
    for (const b of bar.children) b.setAttribute('aria-pressed', String(+b.dataset.section === i))
    content.scrollTop = 0
  }
  for (const [j, text] of ['הכול', ...headings.map(label)].entries()) {
    bar.append(el('button', { class: 'btn sm', 'data-section': j - 1, onclick: () => show(j - 1) }, text))
  }
  content.append(bar)
  const last = memory.get(topic) ?? -1
  show(target || last >= headings.length ? -1 : last)
}

function pageSections(content, pages, memory, topic, target) {
  const bar = el('div', {
    class: 'set-jumps settings-sections organized-sections',
    role: 'group',
    'aria-label': 'סעיפי ההגדרות'
  })
  function show(id) {
    memory.set(topic, id)
    for (const page of pages) {
      const selected = id === 'all' || page.dataset.settingsSection === id
      page.classList.toggle('section-excluded', !selected)
      page.classList.toggle('section-alone', id !== 'all')
    }
    for (const btn of bar.children) btn.setAttribute('aria-pressed', String(btn.dataset.sectionId === id))
    content.scrollTop = 0
  }
  const entries = pages.map(p => [p.dataset.settingsSection, p.dataset.sectionTitle])
  for (const [id, title] of [...entries, ['all', 'הכול']]) {
    bar.append(el('button', { class: 'btn sm', 'data-section-id': id, onclick: () => show(id) }, title))
  }
  content.append(bar)
  const wanted = target?.sectionId || memory.get(topic)
  show(wanted === 'all' || entries.some(([id]) => id === wanted) ? wanted : entries[0][0])
}
