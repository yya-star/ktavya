// ניסיון עימוד – שינוי הגדרות על עותק והשוואה לפני אישור
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { editorHooks } from '../../ctx/editor.js'
import { clone, el } from '../../util.js'
import { shownTemplates } from '../dialogs/templatelist.js'
import { pageSizes, switchTemplate } from '../../doc/model.js'
import { layoutDocument } from '../../layout/layout.js'
import { dialog } from '../dom.js'

export function layoutTrial() {
  const tab = docState.tab,
    doc = docState.view.state.doc,
    revision = tab.revision
  const draft = clone(tab.meta)
  const anchor = docState.view.state.selection.$from.parent.attrs.id
  const systems = new Map()
  doc.descendants(n => {
    if (n.type.name === 'note') systems.set(n.attrs.id, n.attrs.sys)
  })
  let generation = 0,
    rendered = -1,
    page = 0,
    pages = [],
    closed = false,
    timer
  const controls = el('div', { class: 'trial-controls' })
  const status = el('p', { role: 'status' })
  const sheet = el('div', { class: 'trial-sheet' })
  const frame = el('div', { class: 'trial-frame' }, sheet)
  const measure = el('div', { class: 'trial-measure', 'aria-hidden': 'true' })
  const nav = el('span', {})
  function select(label, pairs, run) {
    const input = el('select', { 'aria-label': label })
    for (const [value, text] of pairs) input.append(el('option', { value }, text))
    input.onchange = () => run(input.value)
    controls.append(el('label', {}, label, input))
    return input
  }
  const template = select(
    'תבנית',
    shownTemplates(draft).map(([k, v]) => [k, v.name]),
    k => {
      switchTemplate(draft, k)
      sync()
      schedule()
    }
  )
  const sizeOptions = { ...pageSizes(draft.layout.page) }
  const size = select(
    'גודל עמוד',
    Object.keys(sizeOptions).map(k => [k, k]),
    k => {
      const [w, h] = sizeOptions[k]
      Object.assign(draft.layout.page, { size: k, w, h })
      schedule()
    }
  )
  const section = select('מדור', [], () => {
    syncSection()
    schedule()
  })
  const fontSize = el('input', { type: 'number', min: 6, max: 40, step: 0.5, 'aria-label': 'גודל כתב המדור' })
  controls.append(el('label', {}, 'גודל כתב המדור', fontSize))
  const sectionRecord = () => draft.layout.sections.find(s => s.id === section.value)
  fontSize.oninput = () => {
    if (sectionRecord() && fontSize.value && fontSize.checkValidity()) sectionRecord().fontSize = fontSize.valueAsNumber
    schedule()
  }
  const cols = select(
    'טורי גוף',
    [1, 2, 3].map(n => [n, n]),
    v => {
      draft.layout.body.columns = Number(v)
      schedule()
    }
  )
  const ratio = select(
    'חלק המדור הימני',
    [30, 40, 50, 60, 70].map(n => [n, n + '%']),
    v => {
      draft.layout.body.pairRatio = Number(v) / 100
      schedule()
    }
  )
  const expand = select(
    'המשך מדור ארוך',
    [
      ['yes', 'ניצול הרוחב הפנוי'],
      ['no', 'המשך בטור קבוע']
    ],
    v => {
      draft.layout.body.expand = v === 'yes'
      schedule()
    }
  )
  function syncSection() {
    fontSize.value = sectionRecord()?.fontSize || 10.5
  }
  function sync() {
    template.value = draft.layout.template
    const page = draft.layout.page
    if (!Object.hasOwn(sizeOptions, page.size)) {
      sizeOptions[page.size] = [page.w, page.h]
      size.append(el('option', { value: page.size }, page.size))
    }
    size.value = page.size
    section.replaceChildren(...draft.layout.sections.map(s => el('option', { value: s.id }, s.title || s.id)))
    syncSection()
    cols.value = draft.layout.body.columns || 1
    cols.disabled = template.value !== 'regular'
    const percent = Math.round((draft.layout.body.pairRatio || 0.5) * 100)
    if (![...ratio.options].some(o => o.value === String(percent)))
      ratio.append(el('option', { value: percent }, percent + '%'))
    ratio.value = percent
    expand.value = draft.layout.body.expand === false ? 'no' : 'yes'
    ratio.disabled = expand.disabled = template.value !== 'mb' || draft.layout.body.engine === 'classic'
  }
  function show(i) {
    if (!pages.length) return
    page = Math.max(0, Math.min(pages.length - 1, i))
    sheet.replaceChildren(pages[page])
    const w = parseFloat(pages[page].style.width),
      h = parseFloat(pages[page].style.height)
    const scale = Math.min(0.85, (frame.clientWidth - 12) / w)
    sheet.style.width = w + 'px'
    sheet.style.height = h + 'px'
    sheet.style.transform = 'scale(' + scale + ')'
    frame.style.height = Math.ceil(h * scale) + 8 + 'px'
    nav.textContent = 'עמוד ' + (page + 1) + ' מתוך ' + pages.length
    prev.disabled = page === 0
    next.disabled = page === pages.length - 1
  }
  const prev = el('button', { class: 'btn', onclick: () => show(page - 1) }, 'הקודם')
  const next = el('button', { class: 'btn', onclick: () => show(page + 1) }, 'הבא')
  const buttons = el('div', { class: 'trial-nav' }, prev, nav, next)
  const modal = dialog({
    title: 'ניסיון עימוד · ' + tab.meta.title,
    size: 'layout-trial',
    body: el('div', {}, controls, status, buttons, frame, measure),
    buttons: [
      {
        label: 'החל עימוד על החיבור',
        cls: 'pri',
        click: () => {
          if (rendered !== generation) return false
          if (docState.tab !== tab || tab.revision !== revision || docState.view.state.doc !== doc) {
            services.toast('החיבור השתנה. פתחו ניסיון עימוד חדש.')
            return
          }
          tab.meta.layout = draft.layout
          tab.meta.layouts = draft.layouts
          editorHooks.metaChanged()
          if (userPrefs.prefs.view === 'write') services.ui.setView('split')
        }
      },
      { label: 'ביטול' }
    ],
    onClose: () => {
      closed = true
      clearTimeout(timer)
      window.removeEventListener('resize', resize)
    }
  })
  const apply = modal.box.querySelector('.dlg-foot .pri')
  function resize() {
    show(page)
  }
  window.addEventListener('resize', resize)
  sheet.onclick = e => {
    const note = e.target.closest('[data-nid]')
    const sec = note && draft.layout.sections.find(s => s.systems.includes(systems.get(note.dataset.nid)))
    if (sec) {
      section.value = sec.id
      syncSection()
      if (rendered !== generation) schedule()
      fontSize.focus()
    }
  }
  function schedule() {
    clearTimeout(timer)
    const seq = ++generation
    apply.disabled = true
    if (!fontSize.value || !fontSize.checkValidity()) {
      status.textContent = 'בחרו גודל כתב בין 6 ל־40 נקודות, במדרגות של חצי נקודה.'
      return
    }
    status.textContent = 'מחשב עימוד…'
    timer = setTimeout(async () => {
      const local = el('div', {}),
        output = el('div', {})
      measure.append(local)
      try {
        const result = await layoutDocument(doc, clone(draft), local, output)
        if (closed || seq !== generation) return
        const style = output.querySelector('style')
        frame.querySelector('style')?.remove()
        if (style) frame.append(style)
        const hold = pages.length ? sheet.querySelector('[data-flow-id],[data-bid]') : null
        const location = hold?.dataset.flowId || hold?.dataset.bid || anchor
        pages = result.els
        const target =
          location &&
          pages.findIndex(p =>
            Array.from(p.querySelectorAll('[data-bid],[data-flow-id]')).some(
              n => n.dataset.bid === location || n.dataset.flowId === location
            )
          )
        show(Number.isInteger(target) && target >= 0 ? target : page)
        status.textContent = result.issues.length
          ? result.issues.map(i => 'עמוד ' + (i.page + 1) + ' · ' + i.msg).join(' | ')
          : 'התצוגה מוכנה'
        rendered = seq
        apply.disabled = false
      } catch (e) {
        if (!closed && seq === generation) status.textContent = 'לא ניתן לעמד: ' + e.message
      } finally {
        local.remove()
      }
    }, 100)
  }
  sync()
  schedule()
}
