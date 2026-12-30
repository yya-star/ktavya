// חלון "תוספים": רשימת המותקנים (הפעלה, כיבוי, הסרה), התקנה מקובץ ‎.ktplugin, וטעינה מתיקייה למפתחים.
// בהתקנה ובעדכון שמבקש הרשאות חדשות – המשתמש רואה את ההרשאות ומאשר.
import { el } from '../util.js'
import { dialog, confirmDlg } from '../ui/dom.js'
import { services } from '../ctx/services.js'
import { pickFileInput } from '../io/storage.js'
import { PERMISSIONS } from './manifest.js'
import { declineFolderPlugin } from './folder.js'
import {
  installedPlugins,
  readPluginZip,
  readPluginFolder,
  installPlugin,
  newPermissions,
  removePlugin,
  setPluginEnabled
} from './store.js'

const permList = perms => el('ul', { class: 'plg-perms' }, ...perms.map(p => el('li', {}, PERMISSIONS[p] || p)))

/** אישור ההרשאות; מחזיר true אם המשתמש אישר */
export function confirmInstall(manifest, update) {
  const asked = newPermissions(manifest)
  if (update && !asked.length) return Promise.resolve(true)
  return new Promise(resolve => {
    dialog({
      title: (update ? 'עדכון התוסף ' : 'התקנת התוסף ') + manifest.name,
      body: el(
        'div',
        {},
        el('p', {}, manifest.name + ' ' + manifest.version + (manifest.author ? ' · ' + manifest.author : '')),
        manifest.description ? el('p', { class: 'plg-meta' }, manifest.description) : null,
        asked.length
          ? el('p', {}, update ? 'העדכון מבקש הרשאות חדשות:' : 'התוסף מבקש:')
          : el('p', {}, 'התוסף לא מבקש גישה לחיבור.'),
        asked.length ? permList(asked) : null
      ),
      buttons: [
        { label: update ? 'עדכון' : 'התקנה', cls: 'primary', value: true },
        { label: 'ביטול', value: false }
      ],
      onClose: v => resolve(v === true)
    })
  })
}

async function install(read, dev, redraw) {
  let pkg
  try {
    pkg = await read()
  } catch (e) {
    services.toast('התוסף לא הותקן: ' + (e?.message || e))
    return
  }
  if (!pkg) return
  const update = installedPlugins().some(p => p.manifest.id === pkg.manifest.id)
  if (!(await confirmInstall(pkg.manifest, update))) return
  const old = installedPlugins().find(p => p.manifest.id === pkg.manifest.id)
  installPlugin(
    pkg,
    [...new Set([...(old?.granted || []), ...pkg.manifest.permissions])].filter(p =>
      pkg.manifest.permissions.includes(p)
    ),
    dev
  )
  services.toast((update ? 'עודכן: ' : 'הותקן: ') + pkg.manifest.name)
  redraw()
}

function pickFolder() {
  return new Promise(resolve => {
    const inp = el('input', { type: 'file' })
    inp.webkitdirectory = true
    inp.oncancel = () => resolve(null)
    inp.onchange = () => resolve(inp.files?.length ? inp.files : null)
    inp.click()
  })
}

export function pluginsDialog() {
  dialog({
    title: 'תוספים',
    size: 'wide',
    body: host => {
      function draw() {
        const list = installedPlugins()
        host.replaceChildren(
          list.length
            ? el(
                'div',
                { class: 'plg-list' },
                ...list.map(p => {
                  const m = p.manifest
                  const on = el('input', {
                    type: 'checkbox',
                    checked: p.enabled,
                    'aria-label': 'הפעלת ' + m.name,
                    onchange: () => {
                      setPluginEnabled(m.id, on.checked)
                      draw()
                    }
                  })
                  return el(
                    'div',
                    { class: 'plg-row', 'data-plugin': m.id },
                    on,
                    el(
                      'div',
                      { class: 'plg-main' },
                      el('b', {}, m.name),
                      el(
                        'div',
                        { class: 'plg-meta' },
                        'גרסה ' +
                          m.version +
                          (m.author ? ' · ' + m.author : '') +
                          (p.dev ? ' · מתיקייה' : '') +
                          (p.folder ? ' · הותקן במתקין משלו' : '')
                      ),
                      m.description ? el('div', { class: 'plg-meta' }, m.description) : null,
                      p.granted.length ? permList(p.granted) : null
                    ),
                    el(
                      'button',
                      {
                        class: 'btn sm danger',
                        onclick: async () => {
                          if (!(await confirmDlg('הסרת תוסף', 'להסיר את התוסף "' + m.name + '"?', 'הסרה', true))) return
                          removePlugin(m.id)
                          if (p.folder) {
                            declineFolderPlugin(m.id, m.version)
                            services.toast('התוסף הוסר מרושם. להסרה מהמחשב – "הוספה או הסרה של תוכניות" ב־Windows')
                          }
                          draw()
                        }
                      },
                      'הסרה'
                    )
                  )
                })
              )
            : el('p', { class: 'plg-meta' }, 'אין תוספים מותקנים.'),
          el(
            'div',
            { class: 'plg-actions' },
            el(
              'button',
              {
                class: 'btn',
                onclick: () =>
                  install(
                    async () => {
                      const f = await pickFileInput('.ktplugin,.zip')
                      return f && readPluginZip(await f.arrayBuffer())
                    },
                    false,
                    draw
                  )
              },
              'התקנה מקובץ…'
            ),
            el(
              'button',
              {
                class: 'btn',
                title: 'למפתחים: טעינת תוסף מתיקייה. טעינה חוזרת של אותה תיקייה מעדכנת אותו',
                onclick: () =>
                  install(
                    async () => {
                      const files = await pickFolder()
                      return files && readPluginFolder(files)
                    },
                    true,
                    draw
                  )
              },
              'טעינה מתיקייה…'
            )
          )
        )
      }
      draw()
    },
    buttons: [{ label: 'סגירה' }]
  })
}
