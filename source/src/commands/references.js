// רשימת איורים ורשימת מקורות כטקסט רגיל, שנכתבות פעם אחת. הרשימות שמתעדכנות לבד – captions.js ו־citations.js
import { TextSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { el } from '../util.js'
import { row, stop, hint, box } from '../ui/dialogs/actionForm.js'
import { V, def } from './registry.js'
import { canWrite, stillSelected, commit } from './transaction.js'

// Both lists deliberately insert ordinary editable paragraphs. No hidden document metadata.
function references(figures) {
  const v = V()
  if (!canWrite(v) || v !== docState.view || v.state.selection.$from.depth !== 1 || !v.state.selection.empty)
    return stop('הציבו סמן ללא בחירה בפסקה בגוף החיבור.')
  const state = v.state,
    lines = []
  if (figures)
    state.doc.descendants(n => {
      if (n.type.name === 'image' && n.attrs.caption?.trim()) lines.push(n.attrs.caption.trim())
    })
  if (figures && !lines.length) return stop('הוסיפו כיתוב לתמונה באמצעות הפניות › כיתוב לתמונה.')
  const title = figures ? 'רשימת איורים' : 'רשימת מקורות'
  const input = el('textarea', {
    rows: 6,
    'aria-label': title,
    placeholder: 'מקור אחד בכל שורה, למשל מחבר, שם הספר, מקום ושנת הוצאה'
  })
  input.value = lines.join('\n')
  const heading = el('input', { type: 'text', value: title })
  const sort = el('input', { type: 'checkbox', checked: !figures })
  const number = el('input', { type: 'checkbox', checked: figures })
  const preview = el('div', { class: 'action-preview' })
  function values() {
    const a = input.value
      .split(/\r?\n/)
      .map(x => x.trim())
      .filter(Boolean)
    if (sort.checked) a.sort(new Intl.Collator('he', { numeric: true }).compare)
    return a.map((x, i) => (number.checked ? i + 1 + '. ' + x : x))
  }
  function draw() {
    preview.textContent = values().slice(0, 3).join('\n')
  }
  input.oninput = sort.onchange = number.onchange = draw
  draw()
  box(
    title,
    el(
      'div',
      {},
      hint('הוספה אחרי הפסקה הנוכחית כטקסט רגיל. הרשימה אינה שדה אוטומטי של Word.'),
      el('div', { class: 'frm' }, ...row('כותרת', heading)),
      input,
      el('label', {}, sort, ' מיון לפי א״ב  '),
      el('label', {}, number, ' מספור'),
      preview
    ),
    'הוספת רשימה',
    () => {
      if (!stillSelected(v, state)) return false
      const rows = values()
      if (!rows.length) return stop('יש להזין לפחות שורה אחת.')
      if (heading.value.trim()) rows.unshift(heading.value.trim())
      const pos = state.selection.$from.after(1)
      const blocks = rows.map(x => state.schema.nodes.paragraph.create(null, state.schema.text(x)))
      const tr = state.tr.insert(pos, blocks)
      tr.setSelection(TextSelection.create(tr.doc, pos + blocks.reduce((n, b) => n + b.nodeSize, 0) - 1))
      return commit(v, tr)
    }
  )
}
def('figures_list', 'רשימת איורים…', 'הפניות', () => references(true), {
  icon: '☷',
  desc: 'רשימה קבועה מכיתובי התמונות, ללא מספרי עמודים'
})
def('sources_list', 'רשימת מקורות…', 'הפניות', () => references(false), {
  icon: '≡',
  desc: 'ביבליוגרפיה מטקסט שהוזן ידנית, עם מיון ומספור לבחירה'
})
def('source_refs', 'מראי המקומות שבחיבור', 'הפניות', () => services.ui.sidePane('sources'), {
  icon: '≡',
  short: 'מראי מקומות',
  desc: 'הפסוקים, הדפים והסימנים שכתובים בחיבור ובהערות, לפי סדר הספרים. לחיצה עוברת למקום'
})
