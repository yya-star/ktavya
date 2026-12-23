// היכן נשמרת כל הגדרה: כותרת אחת לקבוצת שורות ("בחיבור הזה" / "אצלי תמיד") במקום תגית בכל שורה.
// השורות והפקדים עצמם רק עוברים מקום – אותם אירועים ואותו ביטול.
import { el } from '../../../util.js'

const NAMES = { doc: 'בחיבור הזה', me: 'אצלי תמיד' }
const pill = kind => el('span', { class: 'scope ' + kind }, NAMES[kind])
const caption = kind => el('div', { class: 'scope-head' }, pill(kind))
const titleOf = node =>
  node.matches('label.l') ? node : node.matches('.chk-row') ? node.querySelector('label.l') : null
const nameOf = title => [...title.childNodes].some(n => n.nodeType === 3 && n.data.trim())
const kindOf = title => {
  const tag = title.querySelector('.scope')
  return tag ? (tag.classList.contains('doc') ? 'doc' : 'me') : null
}

// שורות ברצף עד הכותרת הבאה; פקד או הסבר שאחרי כותרת השורה שייכים אליה
function segments(form) {
  const list = [{ head: null, lead: [], rows: [] }]
  for (const node of [...form.children]) {
    const title = titleOf(node)
    if (node.matches('h4')) list.push({ head: node, lead: [], rows: [] })
    // שורה בלי שם ממשיכה את השורה שלפניה ונשארת צמודה אליה, עם התגית שלה
    else if (title && (nameOf(title) || !list.at(-1).rows.length))
      list.at(-1).rows.push({ kind: kindOf(title), title, nodes: [node] })
    else (list.at(-1).rows.at(-1)?.nodes || list.at(-1).lead).push(node)
  }
  return list.filter(s => s.rows.length)
}

export function groupScopes(root) {
  for (const tag of root.querySelectorAll('h4 > .scope'))
    tag.textContent = NAMES[tag.classList.contains('doc') ? 'doc' : 'me']
  const forms = [...root.querySelectorAll('.frm')].filter(f => !f.closest('.sys-form'))
  const all = forms.flatMap(segments)
  const rows = all.flatMap(s => s.rows)
  if (!rows.length) return
  const hideTag = r => r.title.classList.add('scope-grouped')
  // כל הנושא נשמר באותו מקום – הסבר אחד בראשו
  if (rows.every(r => r.kind && r.kind === rows[0].kind)) {
    rows.forEach(hideTag)
    root.prepend(caption(rows[0].kind))
    return
  }
  for (const s of all) {
    // שורה בלי תגית: אין מה לקבץ, והתגיות של האחרות נשארות
    if (s.rows.some(r => !r.kind)) continue
    s.rows.forEach(hideTag)
    const kinds = ['doc', 'me'].filter(k => s.rows.some(r => r.kind === k))
    // הקבוצה הראשונה מסומנת בכותרת הסעיף עצמה, ורק השנייה מקבלת שורה משלה
    if (s.head) s.head.append(' ', pill(kinds[0]))
    if (kinds.length === 1 && s.head) continue
    const end = document.createComment('')
    s.rows.at(-1).nodes.at(-1).after(end)
    for (const k of kinds) {
      if (k !== kinds[0] || !s.head) end.before(caption(k))
      end.before(...s.rows.filter(r => r.kind === k).flatMap(r => r.nodes))
    }
    end.remove()
  }
}
