// "מסמך חדש" לפי קטגוריות: ספר תורני, עלון, מודעה/הזמנה – לכל אחת תבניות מוכנות
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { el } from '../../util.js'
import { dialog, confirmDlg } from '../dom.js'
import { CATEGORIES, TEMPLATES, PAGE_SIZES, newLeaflet } from '../../leaflet/model.js'
import { BOOK_PRESETS, OLD_TEMPLATES } from '../../doc/model.js'
import { newDocCategoryHidden } from '../../app/modules.js'
import { userTemplates, newFromTemplate, deleteTemplate } from '../../io/fileops/templates.js'
import { oldTemplatesOn } from '../dialogs/templatelist.js'
import { myLayouts } from '../../io/layoutstore.js'
import { TEMPLATES as LAYOUTS } from '../../doc/model.js'

export function newDocDialog(cat = 'book') {
  // סוגים של מודול כבוי לא מוצגים; כשנשאר רק ספר – בלי שורת הסוגים
  const CATS = CATEGORIES.filter(c => !newDocCategoryHidden(c.id))
  if (!CATS.some(c => c.id === cat)) cat = 'book'
  dialog({
    title: 'מסמך חדש',
    size: 'wide',
    body: (b, close) => {
      const cats = el('div', { class: 'newdoc-cats', role: 'tablist' })
      const grid = el('div', { class: 'newdoc-grid' })
      const hint = el('div', { class: 'hint', style: { margin: '0 0 8px' } })
      const draw = () => {
        cats.hidden = CATS.length < 2
        cats.replaceChildren(
          ...CATS.map(c =>
            el(
              'button',
              {
                class: 'btn' + (c.id === cat ? ' on' : ''),
                role: 'tab',
                'aria-selected': String(c.id === cat),
                onclick: () => {
                  cat = c.id
                  draw()
                }
              },
              c.name
            )
          )
        )
        hint.textContent = CATEGORIES.find(c => c.id === cat)?.desc || ''
        grid.replaceChildren()
        if (cat === 'book') {
          // תבניות ספר מוכנות (אפשר להחליף תבנית גם אחר כך)
          for (const pr of BOOK_PRESETS.filter(p => oldTemplatesOn() || !OLD_TEMPLATES.has(p.id)))
            grid.append(
              card(pr.name, pr.desc, pr.id === 'default' ? null : bookThumb(pr.id), () => {
                close()
                services.file.newDoc(pr.id)
              })
            )
          grid.append(
            card('חיבור לדוגמה', 'חיבור מוכן להתנסות בכל האפשרויות', null, () => {
              close()
              services.file.openSample()
            })
          )
          // תבניות העימוד שהמשתמש שמר (הגדרות העימוד › שמירת העימוד כתבנית): חיבור ריק בעימוד הזה
          const layouts = myLayouts()
          if (layouts.length) {
            grid.append(el('div', { class: 'newdoc-sub' }, 'תבניות העימוד שלי'))
            for (const r of layouts)
              grid.append(
                card(r.name, 'עימוד · ' + (LAYOUTS[r.base]?.name || ''), null, () => {
                  close()
                  services.file.newDoc({ myLayout: r.id })
                })
              )
          }
          // התבניות שהמשתמש שמר (קובץ › שמירה כתבנית)
          const mine = userTemplates()
          if (mine.length) {
            grid.append(el('div', { class: 'newdoc-sub' }, 'התבניות שלי'))
            for (const t of mine) {
              const c = card(
                t.name,
                (t.doc ? 'הגדרות ותוכן' : 'הגדרות') + ' · ' + new Date(t.date).toLocaleDateString('he-IL'),
                null,
                () => {
                  close()
                  newFromTemplate(t.id)
                }
              )
              c.classList.add('tpl-mine')
              c.append(
                el(
                  'span',
                  {
                    class: 'tpl-x',
                    title: 'מחיקת התבנית',
                    role: 'button',
                    onclick: e => {
                      e.stopPropagation()
                      confirmDlg('מחיקת תבנית', 'למחוק את התבנית "' + t.name + '"?', 'מחיקה', true).then(ok => {
                        if (ok) {
                          deleteTemplate(t.id)
                          draw()
                        }
                      })
                    }
                  },
                  '✕'
                )
              )
              grid.append(c)
            }
          }
          return
        }
        for (const [k, t] of Object.entries(TEMPLATES).filter(
          ([key, t]) => t.cat === cat || (cat === 'leaflet' && key === 'blank')
        ))
          grid.append(
            card(t.name, t.desc + ' · ' + t.size + (t.pages > 1 ? ' · ' + t.pages + ' עמודים' : ''), thumb(t), () => {
              close()
              openLeaflet(k)
            })
          )
      }
      b.append(cats, hint, grid)
      draw()
    }
  })
}

export function openLeaflet(key) {
  const { doc, meta } = newLeaflet(key)
  services.file.addTab(services.file.makeTab(doc, meta))
  userPrefs.prefs.ribbonTab = 'leaflet'
  userPrefs.savePrefs()
  events.emit('ribbon')
}

function card(name, desc, th, run) {
  return el('button', { class: 'newdoc-card', onclick: run }, th || '', el('strong', {}, name), el('span', {}, desc))
}

// תמונה ממוזערת של התבנית מתוך המסגרות שלה (העמוד הראשון)
function thumb(t) {
  const [w, h] = PAGE_SIZES[t.size] || PAGE_SIZES.A4
  const box = el('div', { class: 'newdoc-thumb', style: { width: Math.round((90 * w) / h) + 'px' } })
  const st = new Proxy({}, { get: (o, k) => k })
  for (const f of t.build(st).filter(f => f.page === 0)) {
    box.append(
      el('i', {
        class: f.type === 'text' ? 't' : f.type === 'image' ? 'img' : '',
        style: {
          right: (100 * (w - f.x - f.w)) / w + '%',
          top: (100 * f.y) / h + '%',
          width: (100 * f.w) / w + '%',
          height: Math.max(1, (100 * f.h) / h) + '%',
          ...(f.type === 'shape'
            ? { background: f.fill === 'transparent' ? 'transparent' : f.fill, border: `1px solid ${f.stroke}` }
            : {})
        }
      })
    )
  }
  return box
}

// תמונה זעירה של צורת העמוד בכל תבנית ספר
function bookThumb(id) {
  const box = el('div', { class: 'bk-thumb bk-' + id })
  const bar = (cls, n = 1) => {
    const d = el('div', { class: cls })
    for (let i = 0; i < n; i++) d.append(el('i'))
    return d
  }
  if (['sa', 'gemara', 'nehardea', 'friedman'].includes(id))
    box.append(
      el('div', { class: 'bk-row' }, bar('bk-side', 5), bar('bk-body', 5), bar('bk-side', 5)),
      bar('bk-notes c2', 2)
    )
  else if (id === 'mb') box.append(bar('bk-body', 3), bar('bk-notes c2', 6))
  else box.append(bar('bk-body', 7), bar('bk-notes' + (id === 'classic' ? ' c2' : ''), id === 'classic' ? 4 : 2))
  return box
}
