// סקירת הגהה – מדורים מוסתרים, ביאורים ריקים ובעיות לפני הדפסה
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { el } from '../../util.js'
import { dialog } from '../dom.js'
import { openNoteById } from '../../editor/notes.js'
import { downloadText } from '../../io/storage.js'
import { TextSelection } from 'prosemirror-state'

export function proofReview() {
  const { doc } = docState.view.state,
    meta = docState.meta
  const profile = meta.profiles.find(p => p.id === meta.profile)
  const hidden = meta.layout.sections.filter(s => s.position === 'hidden' || profile?.hide?.includes(s.id))
  const hiddenSystems = new Set(hidden.flatMap(s => s.systems))
  const rows = []
  let priorLevel = 0,
    excluded = 0
  doc.descendants((node, pos) => {
    if (node.type.name === 'heading') {
      const title = node.textContent.trim()
      let issue = ''
      if (!title) issue = 'כותרת ללא טקסט'
      else if (priorLevel && node.attrs.level > priorLevel + 1)
        issue = 'דילוג מרמת כותרת ' + priorLevel + ' לרמה ' + node.attrs.level
      priorLevel = node.attrs.level
      if (issue)
        rows.push({
          issue,
          detail: title,
          open: () => {
            const v = docState.view
            v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pos + 1)).scrollIntoView())
            v.focus()
          }
        })
    }
    if (node.type.name === 'note') {
      const sys = docState.sys(node.attrs.sys)
      if (hiddenSystems.has(node.attrs.sys)) {
        excluded++
        if (sys.role === 'review' && !node.attrs.done)
          rows.push({
            issue: 'בירור פתוח',
            detail: 'פרטי · ' + node.textContent.slice(0, 90),
            open: () => openNoteById(node.attrs.id)
          })
        return true
      }
      const issue =
        sys.role === 'review' && !node.attrs.done ? 'בירור פתוח' : !node.textContent.trim() ? 'ביאור ללא טקסט' : ''
      if (issue)
        rows.push({
          issue,
          detail: sys.name + ' · ' + node.textContent.slice(0, 90),
          open: () => openNoteById(node.attrs.id)
        })
    }
    return true
  })
  const detached = docState.tab._keys.orphanKey.getState(docState.view.state)?.bin.length || 0
  if (detached) rows.push({ issue: 'ביאורים מנותקים', detail: String(detached), open: () => services.ui.orphans() })
  const intro =
    'פרופיל הפקה · ' +
    (profile?.name || 'כללי') +
    ' · מדורים מוסתרים: ' +
    (hidden.map(s => s.title).join(', ') || 'אין') +
    ' · עוגנים שהוחרגו: ' +
    excluded
  const list = el('div', { class: 'proof-list' })
  const select = el('select', { 'aria-label': 'סוג ממצא' }, el('option', { value: '' }, 'כל הממצאים'))
  for (const issue of new Set(rows.map(r => r.issue))) select.append(el('option', { value: issue }, issue))
  function draw() {
    list.replaceChildren()
    for (const r of rows.filter(r => !select.value || r.issue === select.value)) {
      const jump = el(
        'button',
        {
          class: 'btn',
          onclick: () => {
            modal.close()
            if (['pages', 'notes'].includes(userPrefs.prefs.view)) services.ui.setView('write')
            r.open()
          }
        },
        'מעבר'
      )
      list.append(el('div', { class: 'bookmark-row' }, el('strong', {}, r.issue), el('span', {}, r.detail), jump))
    }
    if (!rows.length)
      list.textContent = 'לא נמצאו בירורים פתוחים, ביאורים ריקים או מנותקים, כותרות ריקות או דילוגים ברמות הכותרת.'
  }
  select.onchange = draw
  const modal = dialog({
    title: 'בדיקת חיבור לפני הפקה',
    body: el('div', {}, el('p', {}, intro), select, list),
    buttons: [
      {
        label: 'הורדת דוח מלא',
        close: false,
        click: () =>
          downloadText(
            'בדיקת חיבור.txt',
            [meta.title, intro, 'ממצאים: ' + rows.length, ...rows.map(r => r.issue + ' · ' + r.detail)].join('\n'),
            'text/plain'
          )
      },
      { label: 'סגירה' }
    ]
  })
  draw()
}
