// חלון "קבצים אחרונים" – הקבצים שנפתחו או נשמרו לאחרונה (נעוצים למעלה), עם תיקייה וזמן.
// פתיחה: אם הקובץ כבר פתוח בלשונית – עוברים אליה; אחרת קוראים אותו מהדיסק דרך המפעיל.
// הנתונים: io/fileops/recent.js. טיוטות שלא נשמרו לקובץ – בחלון הטיוטות (library).
import { el, stripNikud } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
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

export function recentFileList({ onOpen, searchable = true }) {
  const list = el('div', { class: 'rc-list' })
  const search = el('input', {
    type: 'search',
    class: 'rc-search',
    placeholder: 'חיפוש בשם או בנתיב…',
    'aria-label': 'חיפוש קבצים אחרונים',
    oninput: () => paint()
  })
  const normalized = value => stripNikud(String(value || '')).toLocaleLowerCase()
  const paint = (focusPath, focusAction, previousIndex = 0) => {
    const files = recentFiles()
    const terms = normalized(search.value).trim().split(/\s+/).filter(Boolean)
    const shown = files.filter(f => terms.every(term => normalized([f.title, f.name, f.path].join(' ')).includes(term)))
    list.replaceChildren()
    if (!shown.length) {
      list.append(
        el(
          'div',
          { class: 'ol-empty rc-empty', role: 'status' },
          files.length ? 'לא נמצאו קבצים מתאימים.' : 'עדיין אין קבצים ברשימה. כל קובץ שתפתח או תשמור יופיע כאן.'
        )
      )
    }
    const controls = shown.map((f, index) => {
      const open = el(
        'button',
        { type: 'button', class: 'rc-open', title: f.path, onclick: () => onOpen(f) },
        el(
          'span',
          { class: 'rc-main' },
          el('span', { class: 'rc-name' }, f.title || f.name),
          el('span', { class: 'rc-path' }, f.name + ' · ' + folderOf(f.path))
        ),
        el('time', { class: 'rc-time' }, when(f.time))
      )
      const pin = el(
        'button',
        {
          type: 'button',
          class: 'btn sm rc-pin' + (f.pinned ? ' on' : ''),
          title: f.pinned ? 'ביטול נעיצה' : 'נעיצה בראש הרשימה',
          'aria-label': f.pinned ? 'ביטול נעיצה' : 'נעיצה',
          'aria-pressed': String(!!f.pinned),
          onclick: () => {
            togglePin(f.path)
            paint(f.path, 'pin', index)
          }
        },
        '📌'
      )
      const remove = el(
        'button',
        {
          type: 'button',
          class: 'btn sm rc-remove',
          title: 'הסרה מהרשימה (הקובץ עצמו לא נמחק)',
          'aria-label': 'הסרה מהרשימה',
          onclick: () => {
            forgetRecent(f.path)
            paint(f.path, 'remove', index)
          }
        },
        '✕'
      )
      list.append(el('div', { class: 'rc-row' }, open, el('div', { class: 'rc-tools' }, pin, remove)))
      return { path: f.path, open, pin, remove }
    })
    if (focusAction) {
      const same = controls.find(c => c.path === focusPath)
      const next = same?.[focusAction] || controls[Math.min(previousIndex, controls.length - 1)]?.open
      ;(next || (searchable ? search : null))?.focus({ preventScroll: true })
    }
  }
  paint()
  return el('div', { class: 'recent-files' }, searchable ? search : null, list)
}

export function recentDialog() {
  dialog({
    title: 'קבצים אחרונים',
    size: 'mid',
    body: (b, close) => {
      b.append(
        recentFileList({
          searchable: userPrefs.prefs.uxFiles !== false,
          onOpen: f => {
            close()
            openRecent(f.path, f.name)
          }
        }),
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
