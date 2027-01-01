import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { editorHooks } from '../../ctx/editor.js'
import { clone, el } from '../../util.js'
import { dialog, promptDlg, confirmDlg } from '../../ui/dom.js'
import { ensureSystemsAssigned, switchTemplate } from '../../doc/model.js'

// Keep existing system IDs and content. Presets apply properties to matching
// medorim in the selected template and can be used in other open documents.
const settingsFields = [
  ...['noteRule', 'pwSep', 'sideHead', 'sideHeadOdd', 'sideHeadEven', 'colsFollowBody', 'noteGapSync', 'noteColGap']
]
const prefs = () => (userPrefs.prefs.customBookLayouts ||= [])

function saveCurrent(name) {
  const meta = docState.meta,
    layout = clone(meta.layout)
  for (const section of layout.sections) delete section.systems
  const appearance = {}
  for (const key of settingsFields) if (Object.hasOwn(meta.settings, key)) appearance[key] = clone(meta.settings[key])
  prefs().push({ name, layout, appearance })
  userPrefs.savePrefs()
}

function applyPreset(preset) {
  const meta = docState.meta,
    saved = clone(preset.layout)
  if (meta.layout.template !== saved.template) switchTemplate(meta, saved.template)
  const old = meta.layout
  const sections = old.sections.map(section => {
    const replacement = saved.sections.find(s => s.id === section.id)
    return replacement ? { ...section, ...replacement, systems: section.systems } : section
  })
  meta.layout = { ...saved, sections }
  // פריסה שנשמרה לפני סנכרון הרווחים לא אומרת עליו דבר
  const silent = Object.hasOwn(preset.appearance, 'noteGapSync') ? [] : ['noteGapSync', 'noteColGap']
  for (const key of settingsFields.filter(k => !silent.includes(k))) {
    if (Object.hasOwn(preset.appearance, key)) meta.settings[key] = clone(preset.appearance[key])
    else delete meta.settings[key]
  }
  ensureSystemsAssigned(meta)
  editorHooks.metaChanged()
  services.toast('הוחל עימוד שמור · ' + preset.name)
}

export function openLayoutProfiles() {
  if (!docState.meta || docState.meta.word || docState.meta.leaflet) return
  const tab = docState.tab
  const body = el('div', { class: 'layout-profiles' })
  const render = () => {
    body.replaceChildren()
    for (const preset of prefs()) {
      const pg = preset.layout.page,
        b = preset.layout.body
      body.append(
        el(
          'div',
          {},
          el('strong', {}, preset.name),
          el('span', {}, (pg.size || 'מותאם') + ' · ' + (b.columns || 1) + ' טורי גוף'),
          el(
            'button',
            {
              class: 'btn pri',
              onclick: () => {
                if (docState.tab === tab) {
                  applyPreset(preset)
                  box.close()
                }
              }
            },
            'החלה'
          ),
          el(
            'button',
            {
              class: 'btn',
              onclick: async () => {
                if (
                  !(await confirmDlg(
                    'מחיקת פריסה שמורה',
                    'להסיר את הפריסה ״' + preset.name + '״ מרשימת הפריסות?',
                    'הסרה',
                    true
                  ))
                )
                  return
                userPrefs.prefs.customBookLayouts = prefs().filter(p => p !== preset)
                userPrefs.savePrefs()
                render()
              }
            },
            'הסרה'
          )
        )
      )
    }
    if (!prefs().length) body.append(el('p', {}, 'אפשר לשמור כאן את מידות הדף, הטורים והמדורים של החיבור הנוכחי.'))
  }
  const box = dialog({
    title: 'העימודים שלי',
    body,
    buttons: [
      {
        label: 'שמירת העימוד הנוכחי בשם',
        cls: 'pri',
        close: false,
        click: async () => {
          const name = (await promptDlg('שמירת עימוד', 'שם העימוד', ''))?.trim()
          if (!name || docState.tab !== tab) return
          if (prefs().some(p => p.name === name)) {
            services.toast('כבר קיים עימוד בשם הזה')
            return
          }
          saveCurrent(name)
          render()
        }
      },
      { label: 'סגירה' }
    ]
  })
  render()
}

export function layoutProfilesButton() {
  return el('button', { class: 'tb-btn', onclick: openLayoutProfiles }, 'העימודים שלי')
}
