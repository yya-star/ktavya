import { docState } from '../../../ctx/doc.js'
import { el } from '../../../util.js'
import { shownText } from '../../i18n/translate.js'
import { dialog } from '../../dom.js'
import { commands, runCommand } from '../../../commands.js'
import { labelOf } from './custom.js'
import { visibleGroups, itemCommands, isNotesGroup } from './groups.js'
import { groupHint } from './selection.js'
import { modernArrangement } from './arrangement.js'
import { searchAliases, searchText, taskPhrases, taskLabel, systemPhrases } from './catalog.js'
const terms = {
  l_orientation: 'פריסה לרוחב לאורך גודל דף',
  ref_sources: 'ציטוט מקורות ביבליוגרפיה',
  ref_notes: 'הערות שוליים הערת סיום',
  l_page: 'גודל עמוד שוליים ריווח דף',
  l_header: 'מספר עמוד כותרת רצה',
  hd_gal: 'כותרת סגנון',
  l_tpl: 'תבנית פריסה',
  h_cols: 'עמודות טורי פסקאות',
  l_cols: 'עמודות טורי פסקאות',
  l_sections: 'פריסה מסמך עמודות',
  n_add: 'הערה הערות שוליים',
  h_para: 'פיסקה יישור מרווח שורות',
  h_font: 'פונט גודל צבע',
  h_style: 'סגנון',
  i_tbl: 'טבלאות',
  i_tlay: 'טבלאות',
  i_img: 'תמונות'
}
/** המפה עצמה, לחלון "מפת הכלים" ולמרכז הפקודות. query – תיבת החיפוש; run/show – מה שלחיצה על פקודה או על קבוצה עושה */
export function atlasView({ tabs, current, prefs, query, run, show, allCommands = true, empty }) {
  const navigation = prefs.uxNavigation !== false
  const label = c => labelOf(c.id).name || (navigation && taskLabel(c.id)) || c.name
  const nav = el('div', { class: 'va-nav' }),
    grid = el('div', { class: 'va-grid' })
  let selected = current
  const all = [...tabs].filter(t => t.groups.length)
  if (!all.some(t => t.id === selected)) selected = all[0]?.id
  for (const t of all)
    nav.append(
      el(
        'button',
        {
          'data-section': t.id,
          onclick: () => {
            selected = t.id
            query.value = ''
            draw()
          }
        },
        t.name
      )
    )
  if (allCommands)
    nav.append(
      el(
        'button',
        {
          'data-section': 'all-commands',
          onclick: () => {
            selected = 'all-commands'
            query.value = ''
            draw()
          }
        },
        'כל הפקודות'
      )
    )
  function draw() {
    const q = searchText(query.value).split(/\s+/)
    const filtering = !!q[0]
    for (const b of nav.children) b.setAttribute('aria-pressed', String(!filtering && b.dataset.section === selected))
    grid.replaceChildren()
    const match = s => q.every(word => searchText(s).includes(word))
    const shown = new Set()
    const commandText = id => {
      const c = commands.get(id)
      return [
        c.name,
        shownText(c.name),
        label(c),
        c.desc,
        c.group,
        searchAliases(id),
        ...(navigation ? taskPhrases(id) : [])
      ].join(' ')
    }
    for (const t of all) {
      if ((!filtering && t.id !== selected) || (!filtering && selected === 'all-commands')) continue
      for (const g of visibleGroups(t.id, t.groups, prefs)) {
        const entries = [...new Set(g.items.flatMap(itemCommands))].filter(
          id => commands.has(id) && !prefs.ribbon.hidden.includes(id)
        )
        const systems =
          navigation && isNotesGroup(g)
            ? docState.meta.systems.filter(s => !s.nestedOnly).flatMap(s => [s.name, ...systemPhrases(s.role)])
            : []
        const base = [t.name, g.name, terms[g.id], ...g.items.map(i => i.menu)].join(' ')
        const pickerMatch = systems.length && match([base, ...systems].join(' '))
        const found = entries.filter(id => match(base + ' ' + commandText(id)))
        if (!match(base) && !pickerMatch && !found.length) continue
        if (!entries.length && !g.items.some(i => typeof i === 'string' && i.startsWith('@'))) continue
        const hint = navigation && !modernArrangement(prefs) ? groupHint(g.id) : ''
        const section = el(
          'section',
          {},
          el(
            'button',
            {
              class: 'va-reveal',
              disabled: !!hint,
              title: hint || 'הצגה בסרגל',
              onclick: () => show(t.id, g.id)
            },
            (filtering ? t.name + ' › ' : '') + g.name + (hint ? '' : '  ↖')
          )
        )
        if (hint) section.append(el('small', { class: 'ux-context' }, hint))
        for (const id of found) {
          shown.add(id)
          const cmd = commands.get(id)
          section.append(
            el('button', { 'data-action': id, title: cmd.desc || cmd.name, onclick: () => run(id) }, label(cmd))
          )
        }
        if (!hint && (!found.length || g.items.some(i => typeof i === 'string' && i.startsWith('@'))))
          section.append(
            el(
              'button',
              { class: 'va-link', onclick: () => show(t.id, g.id) },
              pickerMatch ? 'בחירת מערכת ביאור בסרגל' : 'פתיחת הבוררים בסרגל'
            )
          )
        grid.append(section)
      }
    }
    if (selected === 'all-commands' || filtering) {
      const categories = new Map()
      for (const c of commands.values()) {
        if (shown.has(c.id) || !match(commandText(c.id))) continue
        const key = c.group || 'כללי'
        if (!categories.has(key)) categories.set(key, [])
        categories.get(key).push(c)
      }
      for (const [name, list] of categories) {
        const section = el('section', {}, el('div', { class: 'va-category' }, name))
        for (const c of list)
          section.append(
            el(
              'button',
              {
                'data-action': c.id,
                title: c.desc || c.name,
                onclick: () => run(c.id)
              },
              label(c)
            )
          )
        grid.append(section)
      }
    }
    if (!grid.children.length) grid.append(el('p', {}, empty))
    grid.scrollTop = 0
  }
  return { nav, grid, draw }
}
export function atlas(tabs, current, prefs, reveal) {
  const search = el('input', {
    type: 'search',
    placeholder: 'חיפוש כלי, קבוצה או לשונית…',
    'aria-label': 'חיפוש במפת הכלים'
  })
  dialog({
    title: 'מפת הכלים',
    size: 'va-dialog',
    focus: search,
    body: (body, close) => {
      const exit = fn => {
        close()
        setTimeout(fn, 0)
      }
      const map = atlasView({
        tabs,
        current,
        prefs,
        query: search,
        run: id => exit(() => runCommand(id)),
        show: (tab, group) => exit(() => reveal(tab, group)),
        empty: 'אין התאמה. אפשר לנסות מילה קצרה יותר או לחפש ב־F2.'
      })
      body.append(
        el(
          'div',
          { class: 'va-tools' },
          search,
          el('button', { onclick: () => exit(() => runCommand('palette')) }, 'חיפוש פקודות  F2')
        ),
        map.nav,
        map.grid
      )
      search.oninput = map.draw
      map.draw()
    }
  })
}
