// החצים מעבירים מיקוד בלבד, ללא החלה של סגנון או שינוי הטיוטה.
export function styleListNavigation(list, search, selector, selected) {
  const rows = () => [...list.querySelectorAll(selector)]
  function focus(row, move = true) {
    rows().forEach(r => (r.tabIndex = r === row ? 0 : -1))
    if (move) row?.focus()
  }
  list.addEventListener('focusin', e => {
    const row = e.target.closest(selector)
    if (row) focus(row, false)
  })
  list.addEventListener('keydown', e => {
    const row = e.target.closest(selector)
    if (!row || e.target !== row) return
    const items = rows(),
      i = items.indexOf(row)
    const next =
      e.key === 'ArrowDown'
        ? Math.min(i + 1, items.length - 1)
        : e.key === 'ArrowUp'
          ? Math.max(i - 1, 0)
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? items.length - 1
              : -1
    if (next >= 0) {
      e.preventDefault()
      focus(items[next])
    } else if (!row.matches('button') && ['Enter', ' '].includes(e.key)) {
      e.preventDefault()
      row.click()
    }
  })
  search.addEventListener('keydown', e => {
    const items = rows()
    if (!items.length || !['ArrowDown', 'ArrowUp'].includes(e.key)) return
    e.preventDefault()
    focus(e.key === 'ArrowDown' ? items[0] : items.at(-1))
  })
  return key => {
    const items = rows()
    const restored = key && items.find(r => r.dataset.key === key)
    focus(restored || items.find(r => r.matches(selected)) || items[0], !!restored)
  }
}
