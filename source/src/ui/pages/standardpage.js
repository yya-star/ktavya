// הגדרת עמוד – מידות, שוליים וכריכה
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { dialog } from '../dom.js'
import { PAGE_SIZES } from '../../doc/model.js'

export function pageSetup() {
  const P = docState.meta.layout.page
  const inputs = {}
  const form = el('div', { class: 'page-setup' })
  const presets = el(
    'select',
    { 'aria-label': 'גודל נייר' },
    el('option', { value: '' }, 'מידה מותאמת'),
    ...Object.entries(PAGE_SIZES).map(([name, [w, h]]) =>
      el('option', { value: name, selected: P.w === w && P.h === h }, name)
    )
  )
  form.append(el('label', {}, 'גודל נייר', presets))
  for (const [key, name] of Object.entries({
    w: 'רוחב',
    h: 'גובה',
    top: 'שול עליון',
    bottom: 'שול תחתון',
    inner: 'שול פנימי',
    outer: 'שול חיצוני'
  })) {
    const input = el('input', {
      type: 'number',
      min: ['w', 'h'].includes(key) ? 45 : 0,
      max: 700,
      step: 'any',
      required: true,
      value: P[key]
    })
    inputs[key] = input
    if (key === 'w' || key === 'h')
      input.oninput = () => {
        presets.value = ''
      }
    form.append(el('label', {}, name + ' במ״מ', input))
  }
  presets.onchange = () => {
    if (presets.value) [inputs.w.value, inputs.h.value] = PAGE_SIZES[presets.value]
  }
  const header = el('input', { type: 'text', value: docState.meta.settings.standardHeader || '', maxLength: 160 })
  const numbers = el('input', { type: 'checkbox', checked: docState.meta.settings.standardNumbers !== false })
  form.append(
    el('label', {}, 'כותרת בדפי הכתיבה', header),
    el('label', { class: 'page-check' }, numbers, 'מספר בתחתית דף הכתיבה')
  )
  const error = el('div', { role: 'alert' })
  form.append(error)
  dialog({
    title: 'מידות העמוד והשוליים',
    body: form,
    buttons: [
      {
        label: 'החלת העיצוב',
        cls: 'pri',
        click: () => {
          const fields = Object.values(inputs)
          if (!fields.every(i => i.reportValidity())) return false
          const p = Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.valueAsNumber]))
          if (p.w - p.inner - p.outer < 30 || p.h - p.top - p.bottom < 35) {
            error.textContent = 'יש להשאיר לפחות 30×35 מ״מ לתוכן.'
            return false
          }
          if ((header.value.trim() && p.top < 8) || (numbers.checked && p.bottom < 6)) {
            error.textContent = 'כותרת דורשת שול עליון של 8 מ״מ ומספר עמוד דורש שול תחתון של 6 מ״מ.'
            return false
          }
          Object.assign(docState.meta.settings, {
            standardHeader: header.value.trim(),
            standardNumbers: numbers.checked
          })
          Object.assign(P, p, { size: presets.value || 'מותאם' })
          editorHooks.metaChanged()
        }
      },
      { label: 'ביטול' }
    ]
  })
}
