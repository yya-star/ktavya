// חלון מפריד – כיתוב אופציונלי במרכז + בחירת מראה, עם תצוגה מקדימה.
// לחיצה כפולה על מפריד קיים פותחת אותו לעריכה (שינוי אחד = ביטול אחד).
import { DOMSerializer } from 'prosemirror-model'
import { NodeSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { el, newId } from '../util.js'
import { schema } from '../doc/schema.js'
import { DIVIDER_LOOKS } from '../doc/dividers.js'
import { dialog } from './dom.js'

export function dividerAt(state, pos) {
  const n = pos != null ? state.doc.nodeAt(pos) : null
  return n && n.type.name === 'divider' ? n : null
}

// pos = מיקום מפריד קיים, או null להוספת מפריד חדש במקום הסמן
export function dividerDialog(pos = null, initKind) {
  const view = docState.view
  const cur = dividerAt(view.state, pos)
  if (pos != null && !cur) return
  const st = { kind: cur?.attrs.kind || initKind || 'diamond', caption: cur?.attrs.caption || '' }
  const prev = el('div', { class: 'dv-prev ky-doc', dir: 'rtl' })
  const draw = () => {
    const node = schema.nodes.divider.create({ id: 'preview', kind: st.kind, caption: st.caption })
    prev.replaceChildren(DOMSerializer.fromSchema(schema).serializeNode(node))
    for (const b of looks.children) b.classList.toggle('on', b.dataset.k === st.kind)
  }
  const input = el('input', {
    type: 'text',
    value: st.caption,
    placeholder: 'למשל: סימן ראשון, סוף הפרק (ריק = עיטור בלבד)',
    style: { width: '100%' },
    'aria-label': 'כיתוב במרכז המפריד'
  })
  input.addEventListener('input', () => {
    st.caption = input.value
    draw()
  })
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault()
      ok()
      d.close('ok')
    }
  })
  const looks = el(
    'div',
    { class: 'dv-looks' },
    ...DIVIDER_LOOKS.map(([k, name]) =>
      el(
        'button',
        {
          class: 'btn',
          'data-k': k,
          onclick: () => {
            st.kind = k
            draw()
          }
        },
        name
      )
    )
  )
  const ok = () => {
    const v = docState.view,
      caption = st.caption.trim()
    if (cur) {
      if (caption === (cur.attrs.caption || '') && st.kind === cur.attrs.kind) return
      const tr = v.state.tr.setNodeMarkup(pos, null, { ...cur.attrs, kind: st.kind, caption })
      tr.setSelection(NodeSelection.create(tr.doc, pos))
      v.dispatch(tr.scrollIntoView())
    } else {
      const node = schema.nodes.divider.create({ id: newId(), kind: st.kind, caption })
      v.dispatch(v.state.tr.replaceSelectionWith(node).scrollIntoView())
    }
    v.focus()
  }
  const d = dialog({
    title: cur ? 'עריכת מפריד' : 'מפריד עם כיתוב',
    size: 'small dv-dlg',
    body: el(
      'div',
      {},
      el('label', { style: { display: 'block', marginBottom: '4px' } }, 'כיתוב (לא חובה)'),
      input,
      el('div', { style: { marginTop: '10px' } }, 'סגנון'),
      looks,
      prev
    ),
    buttons: [{ label: cur ? 'עדכון' : 'הוספה', cls: 'pri', click: ok }, { label: 'ביטול' }]
  })
  draw()
  setTimeout(() => {
    input.focus()
    input.select()
  }, 40)
  return d
}
