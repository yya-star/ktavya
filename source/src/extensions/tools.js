// Declarative extensions. Files contain data only. They never run scripts.
// Each command is a normal editor transaction in the current document.
import { docState } from '../ctx/doc.js'
import { userPrefs } from '../ctx/prefs.js'
import { services } from '../ctx/services.js'
import { events } from '../ctx/events.js'
import { commands, setParaAttrs } from '../commands.js'
import { el } from '../util.js'
import { dialog } from '../ui/dom.js'
import { pickFileInput } from '../io/storage.js'
export const builtins = [
  {
    api: 1,
    id: 'opening',
    name: 'פתיחה בשלוש מילים',
    action: 'paragraph',
    style: { lead: 3, indent2: true, lastCenter: true }
  },
  { api: 1, id: 'reference', name: 'מקום להשלמת מקור', action: 'insert', text: '[להשלמת מראה מקום]' }
]
function valid(x) {
  if (!x || x.api !== 1 || !/^[a-z][a-z0-9_-]{0,39}$/.test(x.id) || typeof x.name !== 'string' || !x.name.trim())
    throw Error('מזהה, שם או גרסת API אינם תקינים')
  if (x.action === 'insert' && typeof x.text === 'string' && x.text.length <= 10000)
    return { api: 1, id: x.id, name: x.name.slice(0, 75), action: x.action, text: x.text }
  if (
    x.action === 'paragraph' &&
    x.style &&
    Object.keys(x.style).every(k => ['lead', 'indent2', 'lastCenter'].includes(k))
  ) {
    const s = x.style
    if (
      ('lead' in s && (!Number.isInteger(s.lead) || s.lead < 0 || s.lead > 12)) ||
      ['indent2', 'lastCenter'].some(k => k in s && typeof s[k] !== 'boolean')
    )
      throw Error('ערך טיפוגרפי אינו תקין')
    return { api: 1, id: x.id, name: x.name.slice(0, 75), action: x.action, style: { ...s } }
  }
  throw Error('פעולה לא נתמכת')
}
export function installTools() {
  const a = (userPrefs.prefs.tools ??= { recipes: [...builtins], enabled: [] })
  for (const x of a.recipes) {
    let spec
    try {
      spec = valid(x)
    } catch {
      continue
    }
    const id = 'extension_' + spec.id
    commands.delete(id)
    if (!a.enabled.includes(spec.id)) continue
    commands.set(id, {
      id,
      name: spec.name,
      group: 'תוספי כתיבה',
      icon: '◇',
      run: () => {
        if (spec.action === 'insert') {
          const v = docState.activeView()
          v.dispatch(v.state.tr.insertText(spec.text).scrollIntoView())
          v.focus()
          return true
        }
        return setParaAttrs(spec.style)
      }
    })
  }
}
export function toolsDialog() {
  const a = userPrefs.prefs.tools
  dialog({
    title: 'תוספי כתיבה',
    body: host => {
      function draw() {
        host.replaceChildren()
        for (const x of a.recipes) {
          const on = el('input', { type: 'checkbox', checked: a.enabled.includes(x.id) })
          on.onchange = () => {
            a.enabled = a.enabled.filter(id => id !== x.id)
            if (on.checked) a.enabled.push(x.id)
            installTools()
            userPrefs.savePrefs()
            events.emit('ribbon')
            draw()
          }
          const run = el(
            'button',
            {
              class: 'btn',
              disabled: !a.enabled.includes(x.id),
              onclick: () => {
                commands.get('extension_' + x.id)?.run()
              }
            },
            'החלה על הבחירה'
          )
          host.append(el('div', { class: 'query-row' }, el('label', {}, on, ' ' + x.name), run))
        }
        host.append(
          el(
            'button',
            {
              class: 'btn',
              onclick: async () => {
                const f = await pickFileInput('.json')
                if (!f) return
                try {
                  const x = valid(JSON.parse(await f.text()))
                  if (a.recipes.some(r => r.id === x.id)) throw Error('המזהה כבר קיים')
                  a.recipes.push(x)
                  userPrefs.savePrefs()
                  draw()
                } catch (e) {
                  services.toast('התוסף לא נטען: ' + e.message)
                }
              }
            },
            'טעינת תוסף מקובץ'
          )
        )
      }
      draw()
    },
    buttons: [{ label: 'סגירה' }]
  })
}
