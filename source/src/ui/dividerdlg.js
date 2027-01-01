// חלון מפריד: כיתוב, צבע, רוחב וגודל, גלריה של צורות (dividergallery.js) ותצוגה מקדימה.
// לחיצה כפולה על מפריד קיים פותחת אותו לעריכה (שינוי אחד = ביטול אחד).
import { NodeSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { el, newId } from '../util.js'
import { schema } from '../doc/schema.js'
import { LINED } from '../doc/dividers.js'
import { DIVIDER_INK, cleanDivider, dividerArt } from '../shared/ornaments/dividerart.js'
import { insertBlock } from '../commands/breaks.js'
import { chk, sel } from './dialogs/controls.js'
import { colorField } from './dialogs/colorfield.js'
import { dividerGallery, drawDivider } from './dividergallery.js'
import { dialog } from './dom.js'
import { textColors } from './textcolors.js'

export function dividerAt(state, pos) {
  const n = pos != null ? state.doc.nodeAt(pos) : null
  return n && n.type.name === 'divider' ? n : null
}
const COLORS = [[DIVIDER_INK, 'רגיל'], ...textColors.filter(([c]) => c !== '#666666')]
const WIDTHS = [20, 30, 40, 50, 60, 70, 80, 90, 100]
const SIZES = [
  ['0.7', 'קטן'],
  ['1', 'רגיל'],
  ['1.4', 'גדול'],
  ['1.8', 'גדול מאוד']
]
/** הערך שכבר במפריד מוצע גם כשהוא לא ברשימה */
const withOwn = (list, value, name) =>
  list.some(([k]) => k === String(value)) ? list : [...list, [String(value), name]]

// pos = מיקום מפריד קיים, או null להוספת מפריד חדש במקום הסמן
export function dividerDialog(pos = null, initKind) {
  const view = docState.view
  const cur = dividerAt(view.state, pos)
  if (pos != null && !cur) return
  const st = cur ? cleanDivider(cur.attrs) : cleanDivider({ kind: initKind || 'diamond' })
  const prev = el('div', { class: 'dv-prev ky-doc doc-font', dir: 'rtl', 'aria-hidden': 'true' })
  const draw = () => {
    const art = dividerArt(st.kind)
    prev.replaceChildren(drawDivider(st))
    // רק מה שמשפיע על הצורה שנבחרה
    width.disabled = art ? art.kind !== 'divider' || !art.stretch?.x : !LINED.has(st.kind)
    size.disabled = !art
    under.hidden = art?.kind !== 'divider'
  }
  const set = change => {
    Object.assign(st, change)
    draw()
  }
  const input = el('input', {
    type: 'text',
    value: st.caption,
    placeholder: 'למשל: סימן ראשון, סוף הפרק (ריק = עיטור בלבד)',
    'aria-label': 'כיתוב'
  })
  input.addEventListener('input', () => set({ caption: input.value.trim() }))
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault()
      accept()
    }
  })
  const width = sel(
      withOwn([['', 'אוטומטי'], ...WIDTHS.map(w => [String(w), w + '%'])], st.width || '', st.width + '%'),
      st.width || '',
      v => set({ width: +v || null })
    ),
    size = sel(withOwn(SIZES, st.scale, Math.round(st.scale * 100) + '%'), st.scale, v => set({ scale: +v })),
    under = chk(st.under, on => set({ under: on }), 'הכיתוב מתחת לעיטור')
  const gallery = dividerGallery({ value: st.kind, onPick: kind => set({ kind }), onAccept: () => accept() })
  const ok = () => {
    const v = docState.view
    if (cur) {
      const next = { ...cur.attrs, ...st }
      if (Object.keys(st).every(k => next[k] === cur.attrs[k])) return
      const tr = v.state.tr.setNodeMarkup(pos, null, next)
      tr.setSelection(NodeSelection.create(tr.doc, pos))
      v.dispatch(tr.scrollIntoView())
    } else insertBlock(schema.nodes.divider.create({ id: newId(), ...st }))
    v.focus()
  }
  const accept = () => {
    ok()
    d.close('ok')
  }
  const field = (name, control) => el('label', { class: 'dv-field' }, el('span', {}, name), control)
  const d = dialog({
    title: cur ? 'עריכת מפריד' : 'מפרידים ועיטורים',
    size: 'dv-dlg',
    body: el(
      'div',
      { class: 'dv-body' },
      el(
        'div',
        { class: 'dv-top' },
        field('כיתוב (לא חובה)', input),
        field('רוחב', width),
        field('גודל', size),
        el(
          'div',
          { class: 'dv-field', role: 'group', 'aria-label': 'צבע' },
          el('span', {}, 'צבע'),
          colorField(st.color || DIVIDER_INK, c => set({ color: c === DIVIDER_INK ? null : c }), COLORS)
        ),
        under
      ),
      prev,
      gallery.el,
      gallery.own
    ),
    buttons: [{ label: cur ? 'עדכון' : 'הוספה', cls: 'pri', click: ok }, { label: 'ביטול' }]
  })
  draw()
  gallery.reveal()
  setTimeout(() => {
    input.focus()
    input.select()
  }, 40)
  return d
}
