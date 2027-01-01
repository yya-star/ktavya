// "העברת הערות לסוג אחר" ו"סגנון ← כותרות צד": מראים כמה נמצאו, ורק אז משנים
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { shownSystems } from '../../doc/notetypes.js'
import { isSideHead } from '../../doc/notelook.js'
import { WORD_SYSTEMS } from '../../word/wordmode.js'
import { changeNoteType, notesOfType, sideSources, styleKey, styleToSide } from '../../editor/notes/convert.js'
import { dialog, toast } from '../dom.js'

const line = (label, ...items) => el('div', { class: 'br-row' }, el('span', { class: 'l' }, label), ...items)

function openDialog({ title, hint, lines, state, run }) {
  const { from, to, empty } = docState.view.state.selection,
    range = !empty && to - from > 2 ? { from, to } : null,
    only = el('input', { type: 'checkbox', checked: !!range || null, onchange: () => refresh() }),
    status = el('div', { class: 'hint', role: 'status' }),
    scope = () => (range && only.checked ? range : {})
  let go = null
  function refresh() {
    const [n, text, rest] = state(scope())
    status.replaceChildren(el('span', {}, text), ' ', el('span', {}, rest || ''))
    if (go) go.disabled = !n
  }
  dialog({
    title,
    size: 'small',
    body: el(
      'div',
      { class: 'brackets-dlg' },
      el('p', { class: 'hint' }, hint),
      ...lines(refresh),
      line(
        'היקף',
        range ? el('label', { class: 'chk' }, only, 'רק בטקסט המסומן') : el('span', { class: 'hint' }, 'בכל החיבור')
      ),
      status
    ),
    buttons: [
      {
        label: 'המרה',
        cls: 'pri',
        click: close => {
          const text = run(scope())
          close()
          toast(text)
        }
      },
      { label: 'ביטול' }
    ]
  })
  go = document.querySelector('.dlg-back:last-of-type .dlg-foot .pri')
  refresh()
}
const pick = (label, options, value) => {
  const s = el('select', { 'aria-label': label })
  for (const [v, name] of options) s.append(el('option', { value: v }, name))
  if (options.some(([v]) => v === value)) s.value = value
  return s
}

/** הסוגים שאפשר להעביר אליהם הערה */
export const noteTypes = () => shownSystems(docState.meta).filter(s => !docState.meta.word || WORD_SYSTEMS.has(s.id))

export function noteTypeDialog() {
  const types = noteTypes(),
    { doc } = docState.view.state,
    count = id => {
      let n = 0
      doc.descendants(node => {
        if (node.type.name === 'note' && node.attrs.sys === id) n++
        return node.type.name !== 'note'
      })
      return n
    },
    used = types.map(s => [s.id, s.name, count(s.id)]).filter(([, , n]) => n)
  if (!used.length) return toast('אין עדיין הערות בחיבור')
  const first = docState.tab?.lastNote
  const source = pick(
    'מהסוג',
    used.map(([id, name, n]) => [id, `${name} (${n})`]),
    first
  )
  const names = types.map(s => [s.id, s.name])
  const target = pick('לסוג', names, names.find(([id]) => id !== source.value)?.[0])
  openDialog({
    title: 'העברת הערות לסוג אחר',
    hint: 'כל ההערות מהסוג שנבחר עוברות לסוג השני, עם התוכן והמקום שלהן. המספור והעיצוב יהיו של הסוג החדש.',
    lines: refresh => {
      source.onchange = target.onchange = refresh
      return [line('מהסוג', source), line('לסוג', target)]
    },
    state: scope => {
      if (source.value === target.value) return [0, 'בחרו שני סוגים שונים']
      const { found, skipped } = notesOfType(docState.view.state.doc, source.value, target.value, scope)
      return [
        found.length,
        found.length ? `הערות שיעברו: ${found.length}` : 'לא נמצאו הערות להעברה.',
        skipped && `${skipped} יישארו, כי יש בתוכן הערה פנימית.`
      ]
    },
    run: scope => `הערות שעברו לסוג אחר: ${changeNoteType(source.value, target.value, scope)} (Ctrl+Z מבטל)`
  })
}

export function styleToSideDialog() {
  const { meta } = docState
  if (!meta.systems.some(isSideHead)) return toast('אין בחיבור מערכת בתפקיד "כותרת צד"')
  const keys = new Map()
  docState.view.state.doc.forEach(node => {
    const key = node.textContent.trim() && styleKey(node, meta)
    if (key) keys.set(key, (keys.get(key) || 0) + 1)
  })
  const name = key => (key[0] === 'h' ? 'כותרת ' + key.slice(2) : meta.styles.para[key.slice(2)]?.name || key.slice(2))
  // הסגנון שהסמן בו; בלי זה – הנדיר ביותר, כי הנפוץ הוא הטקסט עצמו
  const options = [...keys].sort((a, b) => a[1] - b[1]).map(([key, n]) => [key, `${name(key)} (${n})`])
  if (options.length < 2) return toast('כל החיבור באותו סגנון. נותנים קודם סגנון לפסקאות שיהיו כותרות צד')
  const style = pick('הסגנון', options, options[0][0])
  openDialog({
    title: 'סגנון ← כותרות צד',
    hint: 'כל פסקה בסגנון שנבחר תצא מהטקסט ותעמוד בשוליים, ליד הפסקה שאחריה. כותרת שהופכת לכותרת צד לא תופיע בתוכן העניינים.',
    lines: refresh => {
      style.onchange = refresh
      return [line('הסגנון', style)]
    },
    state: scope => {
      const { found, skipped } = sideSources(docState.view.state.doc, style.value, scope)
      return [
        found.length,
        found.length ? `פסקאות שיהפכו לכותרות צד: ${found.length}` : 'לא נמצאו פסקאות מתאימות.',
        skipped && `${skipped} יישארו: אין אחריהן פסקה, או שיש בהן הערה.`
      ]
    },
    run: scope => `פסקאות שהפכו לכותרות צד: ${styleToSide(style.value, scope)} (Ctrl+Z מבטל)`
  })
}
