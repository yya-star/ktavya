// 3.0: "מסמך חדש" לפי קטגוריות: ספר תורני, עלון, מודעה/הזמנה – לכל אחת תבניות מוכנות
import { app } from '../../ctx.js'
import { el } from '../../util.js'
import { dialog } from '../dom.js'
import { CATEGORIES, TEMPLATES, PAGE_SIZES, newLeaflet } from '../../leaflet/model.js'

export function newDocDialog(cat = 'book') {
  dialog({
    title: 'מסמך חדש',
    size: 'wide',
    body: (b, close) => {
      const cats = el('div', { class: 'newdoc-cats', role: 'tablist' })
      const grid = el('div', { class: 'newdoc-grid' })
      const hint = el('div', { class: 'hint', style: { margin: '0 0 8px' } })
      const draw = () => {
        cats.replaceChildren(...CATEGORIES.map(c => el('button', { class: 'btn' + (c.id === cat ? ' on' : ''), role: 'tab', 'aria-selected': String(c.id === cat), onclick: () => { cat = c.id; draw() } }, c.name)))
        hint.textContent = CATEGORIES.find(c => c.id === cat)?.desc || ''
        grid.replaceChildren()
        if (cat === 'book') {
          grid.append(card('חיבור תורני חדש', 'כתיבה רציפה עם ביאורים, והעמודים נבנים לבד בתבנית שתבחרו', null, () => { close(); app.file.newDoc() }),
            card('חיבור לדוגמה', 'חיבור מוכן להתנסות בכל האפשרויות', null, () => { close(); app.file.openSample() }))
          return
        }
        for (const [k, t] of Object.entries(TEMPLATES).filter(([key, t]) => t.cat === cat || (cat === 'leaflet' && key === 'blank')))
          grid.append(card(t.name, t.desc + ' · ' + t.size + (t.pages > 1 ? ' · ' + t.pages + ' עמודים' : ''), thumb(t), () => { close(); openLeaflet(k) }))
      }
      b.append(cats, hint, grid); draw()
    },
  })
}

export function openLeaflet(key) {
  const { doc, meta } = newLeaflet(key)
  app.file.addTab(app.file.makeTab(doc, meta))
  app.prefs.ribbonTab = 'leaflet'; app.savePrefs(); app.emit('ribbon')
}

function card(name, desc, th, run) {
  return el('button', { class: 'newdoc-card', onclick: run }, th || '', el('strong', {}, name), el('span', {}, desc))
}

// תמונה ממוזערת של התבנית מתוך המסגרות שלה (העמוד הראשון)
function thumb(t) {
  const [w, h] = PAGE_SIZES[t.size] || PAGE_SIZES.A4
  const box = el('div', { class: 'newdoc-thumb', style: { width: Math.round(90 * w / h) + 'px' } })
  const st = new Proxy({}, { get: (o, k) => k })
  for (const f of t.build(st).filter(f => f.page === 0)) {
    box.append(el('i', { class: f.type === 'text' ? 't' : f.type === 'image' ? 'img' : '', style: {
      right: (100 * (w - f.x - f.w) / w) + '%', top: (100 * f.y / h) + '%', width: (100 * f.w / w) + '%', height: Math.max(1, 100 * f.h / h) + '%',
      ...(f.type === 'shape' ? { background: f.fill === 'transparent' ? 'transparent' : f.fill, border: `1px solid ${f.stroke}` } : {}),
    } }))
  }
  return box
}
