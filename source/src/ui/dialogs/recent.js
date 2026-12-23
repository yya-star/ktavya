// חלון "קבצים אחרונים" – הקבצים שנפתחו או נשמרו לאחרונה (נעוצים למעלה), עם תיקייה וזמן.
// פתיחה: אם הקובץ כבר פתוח בלשונית – עוברים אליה; אחרת קוראים אותו מהדיסק דרך המפעיל.
// הנתונים: io/fileops/recent.js. טיוטות שלא נשמרו לקובץ – בחלון הטיוטות (library).
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { dialog, toast } from '../dom.js'
import { disk, DiskHandle } from '../../io/disk.js'
import { recentFiles, togglePin, forgetRecent } from '../../io/fileops/recent.js'
import { openFile, switchTab } from '../../io/fileops.js'

export const folderOf = p => p.replace(/[\\/][^\\/]*$/, '')
export const when = t => {
  const d = new Date(t),
    now = new Date()
  return d.toDateString() === now.toDateString()
    ? 'היום ' + d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('he-IL')
}

export async function openRecent(path, name) {
  const open = docState.tabs.find(t => t.handle?.disk && String(t.handle.path).toLowerCase() === path.toLowerCase())
  if (open) return switchTab(open)
  if (!disk.on) {
    toast('פתיחה מהרשימה זמינה רק בתוכנה המותקנת')
    return
  }
  try {
    const h = new DiskHandle(path, name)
    await openFile(await h.getFile(), h)
  } catch (e) {
    toast(
      'לא ניתן לפתוח את הקובץ: ' + name + '. ייתכן שהוא הועבר או נמחק.',
      [{ label: 'הסרה מהרשימה', run: () => forgetRecent(path) }],
      9000
    )
  }
}

export function recentDialog() {
  dialog({
    title: 'קבצים אחרונים',
    size: 'mid',
    body: (b, close) => {
      const paint = () => {
        b.replaceChildren()
        const list = recentFiles()
        if (!list.length) {
          b.append(el('div', { class: 'ol-empty' }, 'עדיין אין קבצים ברשימה. כל קובץ שתפתח או תשמור יופיע כאן.'))
        } else {
          const t = el('div', { class: 'rc-list' })
          for (const f of list) {
            const pin = el(
              'button',
              {
                class: 'btn sm rc-pin' + (f.pinned ? ' on' : ''),
                title: f.pinned ? 'ביטול נעיצה' : 'נעיצה בראש הרשימה',
                'aria-label': f.pinned ? 'ביטול נעיצה' : 'נעיצה',
                onclick: e => {
                  e.stopPropagation()
                  togglePin(f.path)
                  paint()
                }
              },
              '📌'
            )
            const del = el(
              'button',
              {
                class: 'btn sm',
                title: 'הסרה מהרשימה (הקובץ עצמו לא נמחק)',
                'aria-label': 'הסרה מהרשימה',
                onclick: e => {
                  e.stopPropagation()
                  forgetRecent(f.path)
                  paint()
                }
              },
              '✕'
            )
            const row = el(
              'div',
              { class: 'rc-row', role: 'button', tabindex: '0', title: f.path },
              el(
                'div',
                { class: 'rc-main' },
                el('div', { class: 'rc-name' }, f.title || f.name),
                el('div', { class: 'rc-path' }, f.name + ' · ' + folderOf(f.path))
              ),
              el('div', { class: 'rc-time' }, when(f.time)),
              pin,
              del
            )
            const go = () => {
              close()
              openRecent(f.path, f.name)
            }
            row.addEventListener('click', go)
            row.addEventListener('keydown', e => {
              if (e.key === 'Enter') go()
            })
            t.append(row)
          }
          b.append(t)
        }
        b.append(
          el(
            'div',
            { class: 'hint', style: { marginTop: '8px' } },
            'חיבורים שלא נשמרו לקובץ נמצאים ב',
            el(
              'a',
              {
                href: '#',
                onclick: e => {
                  e.preventDefault()
                  close()
                  services.ui.library()
                }
              },
              'טיוטות'
            ),
            '.'
          )
        )
      }
      paint()
    },
    buttons: [
      {
        label: 'פתיחת קובץ אחר…',
        click: () => {
          setTimeout(() => services.file.open(), 0)
        }
      },
      { label: 'סגירה' }
    ]
  })
}
