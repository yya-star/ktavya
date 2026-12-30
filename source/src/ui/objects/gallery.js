// @ts-check
// גלריית הצורות: ציור קטן של כל צורה, לחלון ולכפתור "צורות" שברצועה.
import { el } from '../../util.js'
import { SHAPES, SHAPE_ORDER } from '../../objects/geometry.js'

/** ציור קטן של צורה, בצבע הטקסט @param {string} id @param {number} [size] */
export function shapeFigure(id, size = 24) {
  const shape = SHAPES[id],
    k = (size - 5) / Math.max(...shape.size),
    w = shape.size[0] * k,
    h = shape.ends != null ? 0 : shape.size[1] * k,
    head = (x, dir) => `<path d="M${x + dir * 4.5} ${h / 2 - 3}L${x} ${h / 2}L${x + dir * 4.5} ${h / 2 + 3}"/>`,
    ends = shape.ends || ''
  return (
    `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">` +
    `<g transform="translate(${(size - w) / 2} ${(size - h) / 2})"><path d="${shape.path(w, h)}"/>` +
    `${ends.includes('l') ? head(0, 1) : ''}${ends.includes('r') ? head(w, -1) : ''}</g></svg>`
  )
}

/** @param {(id: string) => void} pick @param {string} [current] */
export function shapeGrid(pick, current = '') {
  return el(
    'div',
    { class: 'shape-grid' },
    ...SHAPE_ORDER.map(([title, ids]) =>
      el(
        'div',
        { class: 'shape-set', role: 'group', 'aria-label': String(title) },
        el('div', { class: 'shape-title' }, String(title)),
        ...[...ids].map(id =>
          el('button', {
            type: 'button',
            class: 'shape-pick',
            'data-object': id,
            title: SHAPES[id].name,
            'aria-label': SHAPES[id].name,
            'aria-pressed': String(id === current),
            onmousedown: e => e.preventDefault(),
            onclick: () => pick(id),
            html: shapeFigure(id)
          })
        )
      )
    )
  )
}
