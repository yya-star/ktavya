import { innerTabs } from '../innertabs.js'

const GROUPS = [
  ['כללי', ['name', 'role', 'side', 'key', 'color']],
  ['מספור וסימנים', ['mark', 'label', 'reset', 'start', 'affix']],
  ['עיצוב הציון', ['placement', 'size', 'gap', 'markSide', 'font', 'markColor', 'bold']],
  ['אופן הכתיבה', ['edit', 'triggers']],
  ['פריסת הביאורים', ['indent', 'center', 'columns', 'colGap', 'runIn']],
  ['קו מפריד', ['separator', 'separatorText', 'ruleWidth', 'ruleThickness', 'ruleSpace', 'ruleColor']]
]

export function systemPages(form) {
  const nodes = [...form.children].filter(n => !n.matches('h4.frm-sec'))
  const used = new Set()
  const pages = GROUPS.map(([name, fields]) => [
    name,
    fields.flatMap(id => {
      const rows = nodes.filter(n => n.dataset.systemField === id)
      rows.forEach(n => used.add(n))
      return rows
    })
  ])
  // New fields must stay reachable even before they are assigned to a page.
  const rest = nodes.filter(n => !used.has(n))
  if (rest.length) pages.push(['מתקדם', rest])
  form.classList.remove('frm', 'frm2')
  form.classList.add('sys-form-tabbed')
  form.replaceChildren(innerTabs(pages, 'note-system-office'))
}
