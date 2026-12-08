// 2.15: עיצוב כותרות הצד ומפריד ההערות, עם תצוגה מקדימה חיה.
// השינויים חלים מיד על החיבור; "ביטול" מחזיר את מה שהיה.
import { app } from '../../ctx.js'
import { el } from '../../util.js'
import { dialog } from '../dom.js'
import { fontSelect } from '../../doc/fonts.js'
import { RULE_STYLES, ruleStyle, setRuleStyle, SIDE_PLACES, SIDE_LOOKS, SIDE_ALIGN, SIDE_COLORS, sideConf, setSideConf, sideIsLeft, styleSide } from '../../doc/notelook.js'

const PREVIEW_TEXT = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים בשעת העריכה. '

export function sideHeadsDialog(focus = 'side') {
  const meta = app.meta
  if (!meta) return
  const S = meta.settings || (meta.settings = {})
  const backup = { sideHead: S.sideHead ? { ...S.sideHead } : undefined, noteRule: S.noteRule, pwSep: S.pwSep }
  const ruleWidth0 = meta.layout.ruleWidth
  const sideSys = meta.systems.find(s => s.role === 'side')
  const changed = () => { app.metaChanged(); paint() }
  const setSide = patch => { setSideConf(meta, patch); changed() }

  const sel = (opts, val, on, label) => {
    const s = el('select', { 'aria-label': label })
    for (const [k, n] of opts) s.append(el('option', { value: k, selected: k === val ? true : null }, n))
    s.addEventListener('change', () => on(s.value))
    return s
  }
  const row = (label, ctrl) => [el('label', { class: 'l' }, label), ctrl]

  // תצוגה מקדימה: עמוד קטן עם כותרת צד בשוליים ומפריד מעל ההערות
  const prev = el('div', { class: 'shp-page adaptive-page' })
  function paint() {
    const c = sideConf(meta), k = ruleStyle(meta)
    const left = sideIsLeft(c.side, true)
    prev.dataset.rule = k
    prev.replaceChildren()
    const margin = el('div', { class: 'shp-margin', 'data-side': left ? 'l' : 'r' })
    const head = el('div', { class: 'flow-note' }, 'כותרת צד')
    styleSide(head, c, sideSys?.color || '#555')
    margin.append(head)
    const body = el('div', { class: 'shp-body' }, PREVIEW_TEXT.repeat(5))
    const notes = el('div', { class: 'flow-notesbox' }, el('div', { class: 'flow-band shp-notes' }, el('div', {}, el('b', {}, '(א) '), PREVIEW_TEXT)))
    prev.style.setProperty('--rw', (Math.max(.05, Math.min(1, meta.layout.ruleWidth || .33)) * 100) + '%')
    prev.append(margin, el('div', { class: 'shp-col' }, body, notes))
    prev.classList.toggle('shp-left', left)
  }

  const c0 = sideConf(meta)
  const form = el('div', { class: 'frm' },
    el('h4', { class: 'frm-sec' }, 'כותרות צד'),
    ...row('מיקום', sel(SIDE_PLACES, c0.side, v => setSide({ side: v }), 'מיקום כותרות הצד')),
    ...row('צורה', sel(SIDE_LOOKS, c0.look, v => setSide({ look: v }), 'צורת כותרות הצד')),
    ...row('יישור', sel(SIDE_ALIGN, c0.align, v => setSide({ align: v }), 'יישור כותרות הצד')),
    ...row('צבע', el('div', { style: { display: 'flex', gap: '6px', alignItems: 'center' } },
      sel(SIDE_COLORS.concat(SIDE_COLORS.some(x => x[0] === c0.color) ? [] : [[c0.color, 'מותאם']]), c0.color, v => setSide({ color: v }), 'צבע כותרות הצד'),
      el('input', { type: 'color', value: /^#/.test(c0.color) ? c0.color : '#7a3b16', title: 'צבע אחר', oninput: e => setSide({ color: e.target.value }) }))),
    ...row('גופן', fontSelect({ empty: '(כמו המערכת)', current: c0.font }, v => setSide({ font: v }))),
    ...row('גודל (נק׳)', el('input', { type: 'number', step: 0.5, min: 0, max: 30, value: c0.size || '', placeholder: 'רגיל', onchange: e => setSide({ size: Math.max(0, +e.target.value || 0) }) })),
    ...row('הדגשה', el('label', { style: { display: 'inline-flex', gap: '5px', alignItems: 'center' } }, el('input', { type: 'checkbox', checked: c0.bold ? true : null, onchange: e => setSide({ bold: e.target.checked }) }), 'אותיות מודגשות')),
    el('h4', { class: 'frm-sec' }, 'מפריד מעל ההערות'),
    ...row('סגנון', sel(RULE_STYLES, ruleStyle(meta), v => { setRuleStyle(meta, v); changed() }, 'סגנון מפריד ההערות')),
    ...row('אורך (חלק מהרוחב)', el('input', { type: 'number', step: 0.05, min: 0.05, max: 1, value: meta.layout.ruleWidth || 0.33, onchange: e => { meta.layout.ruleWidth = Math.max(0.05, Math.min(1, +e.target.value || 0.33)); changed() } })),
  )
  const hint = sideSys ? null : el('div', { class: 'hint' }, 'אין בחיבור מערכת בתפקיד "כותרת צד". אפשר להוסיף אותה בהגדרות › מערכות הערות.')
  dialog({
    title: 'עיצוב כותרות צד ומפריד ההערות',
    size: 'wide',
    body: b => {
      b.append(el('div', { class: 'shp-wrap' }, form, el('div', { class: 'shp-side' }, el('div', { class: 'hint' }, 'תצוגה מקדימה'), prev)))
      if (hint) b.append(hint)
      paint()
      setTimeout(() => form.querySelector(focus === 'rule' ? 'select[aria-label="סגנון מפריד ההערות"]' : 'select')?.focus(), 0)
    },
    buttons: [
      { label: 'אישור', cls: 'pri' },
      { label: 'ביטול', click: () => { for (const [k, v] of Object.entries(backup)) { if (v === undefined) delete S[k]; else S[k] = v } meta.layout.ruleWidth = ruleWidth0; app.metaChanged() } },
    ],
  })
}
