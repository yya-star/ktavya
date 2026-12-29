// מיקום תפריטים וחלוניות צפים עם Floating UI (MIT): מתהפכים ונדחפים כך שלא ייחתכו בקצה המסך,
// והגובה מוגבל למקום הפנוי (עם גלילה פנימית).
import { computePosition, flip, shift, offset, size } from 'floating-ui'

const virtual = p => ({
  getBoundingClientRect: () => ({ x: p.x, y: p.y, left: p.x, right: p.x, top: p.y, bottom: p.y, width: 0, height: 0 })
})

export function placeFloating(
  anchor,
  floating,
  { placement = 'bottom-end', gap = 2, maxH = true, crossAxis = false } = {}
) {
  const ref = anchor && anchor.getBoundingClientRect ? anchor : virtual(anchor || { x: 0, y: 0 })
  return computePosition(ref, floating, {
    strategy: 'fixed',
    placement,
    middleware: [
      offset(gap),
      flip({ padding: 6 }),
      shift({ padding: 6, crossAxis }),
      ...(maxH
        ? [
            size({
              padding: 6,
              apply({ availableHeight }) {
                floating.style.maxHeight = Math.max(120, Math.floor(availableHeight)) + 'px'
              }
            })
          ]
        : [])
    ]
  })
    .then(({ x, y }) => {
      if (!floating.isConnected) return
      Object.assign(floating.style, { left: Math.round(x) + 'px', top: Math.round(y) + 'px', right: 'auto' })
    })
    .catch(() => {})
}
