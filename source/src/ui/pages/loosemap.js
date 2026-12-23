// מפת שורות מרווחות – סימון צבעוני בעמודים על שורות שהרווחים בהן רחבים מדי.
// צהוב = מעט מרווחת, כתום = מרווחת, אדום = מרווחת מאוד. רק על המסך; לא מודפס.
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { lineStats, looseLevel } from '../../layout/justify.js'

let last = { count: [0, 0, 0, 0], pages: [] }
export const looseSummary = () => last

export function clearLooseMap(root) {
  ;(root || document).querySelectorAll('.lm-mark').forEach(x => x.remove())
}

export function drawLooseMap(wrap, zoom = 1) {
  clearLooseMap(wrap)
  const count = [0, 0, 0, 0],
    pages = []
  wrap.querySelectorAll('.page').forEach((pg, i) => {
    const pr = pg.getBoundingClientRect()
    let worst = 0
    for (const p of pg.querySelectorAll('.flow-piece p, .flow-piece .flow-note')) {
      if (p.closest('.titlepage,.side-note,table')) continue
      const cs = getComputedStyle(p)
      if (!/justify/.test(cs.textAlign) && !/justify/.test(cs.textAlignLast)) continue
      for (const l of lineStats(p, zoom)) {
        const lv = looseLevel(l.ratio)
        if (!lv) continue
        count[lv]++
        worst = Math.max(worst, lv)
        const m = document.createElement('div')
        m.className = 'lm-mark lm-' + lv
        m.title = `רווחים פי ${l.ratio.toFixed(1)} מרווח רגיל`
        Object.assign(m.style, {
          top: (l.top - pr.top) / zoom + 'px',
          height: (l.bottom - l.top) / zoom + 'px',
          right: (pr.right - l.right) / zoom - 3 + 'px',
          width: (l.right - l.left) / zoom + 6 + 'px'
        })
        pg.append(m)
      }
    }
    if (worst) pages.push([i, worst])
  })
  last = { count, pages }
  return last
}

// מחובר לחלונית העמודים: מצייר אחרי כל עימוד כשהמפה פעילה
export function installLooseMap(pv) {
  const redraw = () => {
    if (userPrefs.prefs.looseMap && pv.state.result) drawLooseMap(pv.wrap, pv.state.zoom)
  }
  let timer
  // עמודים שצוירו בגלילה: מסמנים כשהיא נרגעת
  const drawn = () => {
    clearTimeout(timer)
    timer = setTimeout(redraw, 150)
  }
  events.on('layout', () => setTimeout(redraw, 30))
  return {
    toggle(on = !userPrefs.prefs.looseMap) {
      userPrefs.prefs.looseMap = on
      userPrefs.savePrefs?.()
      if (!on) {
        clearLooseMap(pv.wrap)
        return
      }
      const r = drawLooseMap(pv.wrap, pv.state.zoom)
      const n = r.count[1] + r.count[2] + r.count[3]
      services.toast(
        n
          ? `סומנו ${n} שורות מרווחות (${r.count[3]} מאוד). אפשר להפעיל "סולם יישור" בעימוד ספר › ספר לדפוס, או לתקן בליטוש עמוד.`
          : 'אין שורות מרווחות במיוחד. כל השורות תקינות.'
      )
    },
    redraw,
    drawn
  }
}
