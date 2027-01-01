// @ts-check
// "פיצול הערות לסוגים": ההערות מתחלקות לקבוצות לפי סגנון, צבע, גופן או מילות פתיחה, ולכל קבוצה בוחרים סוג
import { docState } from '../../ctx/doc.js'
import { editDocument } from '../../commands/metaedit.js'
import { usableSystems } from '../../doc/notetypes.js'
import { allNotes, closeNote } from '../../editor/notes.js'
import { inlineChange } from '../../editor/track/marks.js'
import { el } from '../../util.js'
import { newSystem } from '../../word/foreignnotes.js'
import {
  byOpening,
  colorName,
  commonOpenings,
  groupNotes,
  markTraits,
  opening,
  wordTraits
} from '../../word/notetraits.js'
import { newKind } from '../../word/wordmode/notekinds.js'
import { dialog, toast } from '../dom.js'

/** @typedef {import('../../word/notetraits.js').NoteAt} NoteAt */
/** @typedef {{ notes: NoteAt[], to: string, name: string, color: string }} Move to – מזהה של סוג קיים, או 'new' */

const WAYS = [
  ['color', 'צבע'],
  ['font', 'גופן'],
  ['words', 'מילות פתיחה'],
  ['style', 'הסגנון או הסוג של עכשיו']
]

/** ההערות שאפשר לפצל: לא הערות סיום, כותרות צד, הערות פנימיות והערות שסומנו כמחוקות במעקב השינויים */
function notesHere() {
  const types = new Set(
    usableSystems(docState.meta)
      .filter(s => !['end', 'side', 'review'].includes(s.role))
      .map(s => s.id)
  )
  return allNotes(docState.view.state.doc).filter(n => types.has(n.sys) && !inlineChange(n.node, 'del'))
}

/** כל ההעברות, וסוגי ההערות החדשים, בצעד ביטול אחד @param {Move[]} moves @returns {number} כמה הערות עברו */
export function splitNotes(moves) {
  if (docState.activeInner) closeNote(docState.activeInner)
  let count = 0
  editDocument((meta, tr) => {
    for (const { notes, to, name, color } of moves) {
      const same = to === 'new' && usableSystems(meta).find(s => s.name === name.trim()),
        sys =
          to !== 'new'
            ? to
            : same
              ? same.id
              : meta.word
                ? newKind(meta, name, color).system?.id
                : newSystem(meta, name.trim(), color)
      if (!sys) continue
      for (const { pos } of notes) {
        const node = tr.doc.nodeAt(pos)
        if (node?.type.name !== 'note' || node.attrs.sys === sys) continue
        tr.setNodeMarkup(pos, null, { ...node.attrs, sys, look: null })
        count++
      }
    }
  })
  return count
}

export async function splitNotesDialog() {
  const { tab, meta } = docState,
    notes = notesHere()
  if (notes.length < 2) return toast('אין בחיבור כמה הערות שאפשר לפצל')
  const file = meta.word && tab.wordPkg ? await wordTraits(tab.wordPkg) : new Map()
  if (docState.tab !== tab) return
  const { doc } = docState.view.state,
    traits = new Map(notes.map(n => [n, file.get(n.node.attrs.id) || markTraits(n.node)])),
    nameOf = id => docState.sys(id).name,
    words = /** @type {HTMLInputElement} */ (
      el('input', {
        type: 'text',
        class: 'rsel',
        value: commonOpenings(notes).join(', '),
        'aria-label': 'מילות הפתיחה'
      })
    )
  const groupsBy = way =>
    groupNotes(
      notes,
      way === 'words'
        ? byOpening(words.value.split(','))
        : way === 'style'
          ? n => nameOf(n.node.attrs.sys)
          : n => traits.get(n)[way]
    )
  const way = /** @type {HTMLSelectElement} */ (
      el('select', { class: 'rsel', 'aria-label': 'לפי' }, ...WAYS.map(([v, name]) => el('option', { value: v }, name)))
    ),
    wordsRow = el('label', { class: 'br-row' }, el('span', { class: 'l' }, 'מתחילות ב'), words),
    rows = el('div', { class: 'split-rows' }),
    status = el('div', { class: 'hint', role: 'status' })
  // הדרך הראשונה שבה ההערות באמת נבדלות
  way.value = WAYS.map(([v]) => v).find(v => groupsBy(v).length > 1) || 'words'

  /** @type {(() => Move | null)[]} */
  let picks = []
  /** @type {any} */
  let go = null
  const moves = () => picks.map(p => p()).filter(m => m !== null)
  const refresh = () => {
    const n = moves().reduce((sum, m) => sum + m.notes.filter(x => x.node.attrs.sys !== m.to).length, 0)
    status.textContent = n ? `הערות שיעברו: ${n}` : 'לא נבחרו הערות להעברה.'
    if (go) go.disabled = !n
  }
  const labels = {
    color: key => (key ? colorName(key) : 'בלי צבע'),
    font: key => key || 'הגופן הרגיל',
    words: key => key || 'כל השאר',
    style: key => key
  }
  function row(kind, group, stays) {
    const { key } = group,
      label = labels[kind](key),
      fresh = kind === 'color' ? 'הערות בצבע ' + label : label,
      name = /** @type {HTMLInputElement} */ (
        el('input', { type: 'text', class: 'rsel', value: fresh, 'aria-label': 'שם הסוג החדש' })
      ),
      to = /** @type {HTMLSelectElement} */ (
        el(
          'select',
          { class: 'rsel', 'aria-label': label },
          el('option', { value: '' }, 'בלי שינוי'),
          el('option', { value: 'new' }, 'סוג הערות חדש'),
          ...usableSystems(meta)
            .filter(s => !['side', 'review'].includes(s.role))
            .map(s => el('option', { value: s.id }, s.name))
        )
      )
    to.value = stays ? '' : 'new'
    const show = () => {
      name.hidden = to.value !== 'new'
      refresh()
    }
    to.addEventListener('change', show)
    name.addEventListener('input', refresh)
    name.hidden = stays
    picks.push(() =>
      to.value && (to.value !== 'new' || name.value.trim())
        ? { notes: group.notes, to: to.value, name: name.value, color: kind === 'color' ? key : '' }
        : null
    )
    return el(
      'div',
      { class: 'br-row' },
      el(
        'span',
        { class: 'l', title: opening(group.notes[0].node).slice(0, 80) },
        kind === 'color' && key ? el('i', { class: 'split-color', style: { background: key } }) : null,
        `${label} (${group.notes.length})`
      ),
      to,
      name
    )
  }
  const draw = () => {
    wordsRow.hidden = way.value !== 'words'
    picks = []
    const groups = groupsBy(way.value),
      // הקבוצה שנשארת: ההערות בלי הסימן, ואם אין כאלה – הגדולה. בפיצול לפי הסוג של עכשיו הכול נשאר עד שבוחרים
      stays = groups.find(g => !g.key) || groups[0]
    rows.replaceChildren(...groups.map(g => row(way.value, g, g === stays || way.value === 'style')))
    refresh()
  }
  way.addEventListener('change', draw)
  words.addEventListener('input', draw)
  draw()
  dialog({
    title: 'פיצול הערות לסוגים',
    size: 'small',
    body: el(
      'div',
      { class: 'brackets-dlg split-dlg' },
      el('p', { class: 'hint' }, 'ההערות מתחלקות לקבוצות, ולכל קבוצה בוחרים סוג. הטקסט והמקום של ההערות לא משתנים.'),
      el('label', { class: 'br-row' }, el('span', { class: 'l' }, 'לפי'), way),
      wordsRow,
      rows,
      status
    ),
    buttons: [
      {
        label: 'פיצול',
        cls: 'pri',
        click: close => {
          const chosen = moves(),
            fresh = docState.tab === tab && docState.view.state.doc === doc,
            n = fresh ? splitNotes(chosen) : 0
          close()
          toast(fresh ? `הערות שעברו לסוג אחר: ${n} (Ctrl+Z מבטל)` : 'החיבור השתנה. צריך לפתוח את החלון שוב')
        }
      },
      { label: 'ביטול' }
    ]
  })
  go = document.querySelector('.dlg-back:last-of-type .dlg-foot .pri')
  refresh()
}
