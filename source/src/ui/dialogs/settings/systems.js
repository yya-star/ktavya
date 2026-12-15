// הגדרות › מערכות הערות
// (הוצא מתוך חלון ההגדרות; ctx = { meta, changed, setTab } מהחלון)
// רשימה וטופס (Master-Detail) – מימין רשימת המערכות (צבע, שם, תפקיד, סדר, הוספה), משמאל כל ההגדרות של המערכת הנבחרת (systemform.js)
import { el, clone } from '../../../util.js'
import { docState } from '../../../ctx/doc.js'
import { services } from '../../../ctx/services.js'
import { ROLES, ensureSystemsAssigned } from '../../../doc/model.js'
import { keyName } from '../../../editor/notes.js'
import { systemForm } from './systemform.js'

let selId = null // המערכת הנבחרת נשמרת בין ציורים של הלשונית

function notesIn(s) {
  let used = 0
  docState.view.state.doc.descendants(n => {
    if (n.type.name === 'note' && n.attrs.sys === s.id) used++
    return true
  })
  if (
    (docState.tab._keys.orphanKey.getState(docState.view.state)?.bin || []).some(b =>
      JSON.stringify(b.json).includes(JSON.stringify(s.id))
    )
  )
    used++
  return used
}

export function tSystems(c, redraw, ctx) {
  const { meta, changed } = ctx
  c.append(
    el(
      'div',
      { class: 'hint' },
      'כל מערכת ממוספרת בנפרד, ומשויכת למדור בעימוד. אותו קיצור פותח וסוגר את הביאור. עריכה: ״כמו כולם״ משתמש בצורה האחידה שבהגדרות › כתיבה; אפשר לבחור למערכת צורה משלה.'
    )
  )
  const list = meta.systems
  if (!list.some(s => s.id === selId)) selId = list[0]?.id || null
  const move = (i, d) => {
    const j = i + d
    if (j < 0 || j >= list.length) return
    list.splice(j, 0, list.splice(i, 1)[0])
    changed()
    redraw()
  }
  const side = el(
    'div',
    { class: 'sys-list', role: 'listbox', 'aria-label': 'מערכות ההערות' },
    ...list.map((s, i) =>
      el(
        'div',
        {
          class: 'sys-item' + (s.id === selId ? ' cur' : ''),
          role: 'option',
          'aria-selected': String(s.id === selId),
          onclick: () => {
            selId = s.id
            redraw()
          }
        },
        el('span', { class: 'sys-color', style: { background: s.color } }),
        el(
          'span',
          { class: 'sys-name' },
          el('b', {}, s.name || '(בלי שם)'),
          el('small', {}, (ROLES[s.role] || '') + (s.key ? ' · ' + keyName(s.key) : ''))
        ),
        el(
          'span',
          { class: 'sys-ord' },
          el(
            'button',
            {
              class: 'btn sm',
              title: 'הזזה למעלה',
              disabled: i ? null : true,
              onclick: e => {
                e.stopPropagation()
                move(i, -1)
              }
            },
            '▲'
          ),
          el(
            'button',
            {
              class: 'btn sm',
              title: 'הזזה למטה',
              disabled: i < list.length - 1 ? null : true,
              onclick: e => {
                e.stopPropagation()
                move(i, 1)
              }
            },
            '▼'
          )
        )
      )
    ),
    el(
      'button',
      {
        class: 'btn sys-add',
        onclick: () => {
          const id = 's' + Math.random().toString(36).slice(2, 6)
          const n = list.length + 1
          list.push({
            ...clone(list[0] || {}),
            id,
            name: 'מערכת ' + n,
            role: 'other',
            key: n <= 9 ? 'Mod-' + n : '',
            markFmt: 'num',
            labelFmt: 'num',
            color: '#555555',
            open: '',
            close: '',
            edit: 'default'
          })
          ensureSystemsAssigned(meta)
          selId = id
          changed()
          redraw()
        }
      },
      '+ מערכת חדשה'
    )
  )
  const s = list.find(x => x.id === selId)
  const detail = el('div', { class: 'sys-detail' })
  if (s)
    detail.append(
      systemForm(meta, s, changed, redraw),
      el(
        'div',
        { class: 'sys-del' },
        el(
          'button',
          {
            class: 'btn sm danger',
            title: 'רק אם אין בה הערות',
            onclick: () => {
              const used = notesIn(s)
              if (used) {
                services.toast(`במערכת זו ${used} הערות – אי אפשר למחוק. אפשר לשנות לה שם או להסתיר את המדור.`)
                return
              }
              const i = list.indexOf(s)
              list.splice(i, 1)
              for (const sec of meta.layout.sections) sec.systems = sec.systems.filter(x => x !== s.id)
              selId = list[Math.min(i, list.length - 1)]?.id || null
              changed()
              redraw()
            }
          },
          '✕ מחיקת המערכת'
        )
      )
    )
  c.append(el('div', { class: 'sys-md' }, side, detail))
}
