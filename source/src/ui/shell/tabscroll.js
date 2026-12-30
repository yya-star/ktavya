// חיצים בקצות שורת המסמכים. מופיעים רק כשהלשוניות לא נכנסות גם אחרי שהחיפוש והן עצמן הצטמצמו.
import { el } from '../../util.js'

const chevron = d =>
  `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`

/** @param {HTMLElement} strip השורה שנגללת (מימין לשמאל) */
export function tabArrows(strip) {
  const arrow = (name, path, direction) =>
    el('button', {
      type: 'button',
      class: 'tab-arrow',
      title: name,
      'aria-label': name,
      hidden: true,
      html: chevron(path),
      onmousedown: e => e.preventDefault(),
      onclick: () => strip.scrollBy({ left: direction * strip.clientWidth * 0.7, behavior: 'smooth' })
    })
  const back = arrow('למסמכים הקודמים', 'M6 3l5 5-5 5', 1)
  const forward = arrow('למסמכים הבאים', 'M10 3L5 8l5 5', -1)

  const ends = () => {
    const at = Math.abs(strip.scrollLeft)
    back.disabled = at < 2
    forward.disabled = at > strip.scrollWidth - strip.clientWidth - 2
  }
  // המדידה בלי החיצים: הם עצמם תופסים מקום, ואחרת היו נשארים גם כשכבר אין בהם צורך
  const fit = () => {
    const at = strip.scrollLeft
    back.hidden = forward.hidden = true
    if (strip.scrollWidth <= strip.clientWidth + 1) return
    back.hidden = forward.hidden = false
    strip.scrollLeft = at
    ends()
  }
  strip.addEventListener('scroll', ends, { passive: true })
  // בפריים הבא: החיצים משנים את רוחב השורה, ומדידה בתוך העדכון עצמו היא לולאה
  let frame = 0
  new ResizeObserver(() => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(fit)
  }).observe(strip)
  return { back, forward, fit }
}
