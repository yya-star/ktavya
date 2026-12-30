// שינוי רישיות באותיות לועזיות (גם עם סימנים, כמו é): חמש הצורות של Word, ו־Shift+F3 שעובר ביניהן
import { stop } from '../ui/dialogs/actionForm.js'
import { V, def } from './registry.js'
import { spansOf, wordAt } from './textrange.js'
import { canWrite, commit } from './transaction.js'

const LETTER = /[\p{Lu}\p{Ll}\p{Lt}]/u
const WORD = /[\p{L}\p{M}\p{N}'’]/u
const upper = c => c.toUpperCase()
const lower = c => c.toLowerCase()

/** change לכל אות לועזית. אות שההמרה שלה ארוכה ממנה (ß) נשארת, כדי שהמקומות במסמך לא יזוזו */
const letters = (text, change) =>
  text
    .split('')
    .map((c, i) => {
      const to = LETTER.test(c) ? change(c, i) : c
      return to.length === 1 ? to : c
    })
    .join('')

// האות הראשונה בקטע, ואחרי נקודה, סימן שאלה או קריאה
function sentence(text) {
  const starts = new Set()
  for (const m of text.matchAll(/(?:^|[.!?…]["'”’)\]]*\s)[^\p{L}\p{N}]*/gu)) starts.add(m.index + m[0].length)
  return letters(text, (c, i) => (starts.has(i) ? upper(c) : lower(c)))
}
const MODES = {
  sentence,
  lower: text => letters(text, lower),
  upper: text => letters(text, upper),
  title: text => letters(text, (c, i) => (i && WORD.test(text[i - 1]) ? lower(c) : upper(c))),
  swap: text => letters(text, c => (c === lower(c) ? upper(c) : lower(c)))
}

/** הצורה הבאה: קטנות › גדולה בכל מילה › גדולות */
function nextMode(text) {
  if (text === MODES.lower(text)) return 'title'
  if (text === MODES.upper(text)) return 'lower'
  return text === MODES.title(text) || text === sentence(text) ? 'upper' : 'lower'
}

/** הטקסט שבטווח, פסקה אחר פסקה: מערך של קטעים { at, text, marks } לכל אחת. ביאורים שבתוכה לא משתנים */
function textIn(doc, spans) {
  const blocks = []
  const read = (block, start, from, to) => {
    const parts = []
    block.forEach((node, offset) => {
      const pos = start + offset,
        a = Math.max(from, pos),
        b = Math.min(to, pos + node.nodeSize)
      if (a >= b) return
      if (node.isText) parts.push({ at: a, text: node.text.slice(a - pos, b - pos), marks: node.marks })
      else if (node.type.name === 'hard_break') parts.push({ at: null, text: '\n' })
    })
    if (parts.length) blocks.push(parts)
  }
  for (const [from, to] of spans)
    if (doc.inlineContent) read(doc, 0, from, to)
    else
      doc.nodesBetween(from, to, (node, pos) => {
        if (node.isTextblock) read(node, pos + 1, from, to)
        return !node.isTextblock
      })
  return blocks
}
const joined = parts => parts.map(part => part.text).join('')

function changeCase(mode) {
  const view = V()
  if (!canWrite(view)) return false
  const { state } = view,
    { selection, tr } = state
  const word = wordAt(state, true)
  const blocks = textIn(state.doc, selection.empty ? (word ? [word] : []) : spansOf(selection))
  const all = blocks.map(joined).join('\n')
  if (!LETTER.test(all)) return stop('סמנו טקסט באנגלית.')
  const change = MODES[mode || nextMode(all)]
  for (const parts of blocks) {
    const changed = change(joined(parts))
    let done = 0
    for (const { at, text, marks } of parts) {
      const next = changed.slice(done, (done += text.length))
      if (next !== text) tr.replaceWith(at, at + text.length, state.schema.text(next, marks))
    }
  }
  if (!tr.docChanged) return stop('אין אותיות באנגלית שדורשות שינוי בבחירה.')
  // אורך הטקסט לא השתנה, ולכן אותה בחירה בדיוק
  tr.setSelection(selection.constructor.fromJSON(tr.doc, selection.toJSON()))
  return commit(view, tr)
}

for (const [mode, name, options] of [
  ['sentence', 'רישיות משפט באנגלית', { icon: '<span dir="ltr">Aa.</span>', desc: 'אות גדולה רק בתחילת משפט' }],
  ['lower', 'אותיות קטנות באנגלית', { icon: 'aa' }],
  ['upper', 'אותיות גדולות באנגלית', { icon: 'AA' }],
  ['title', 'אות ראשונה גדולה בכל מילה באנגלית', { icon: 'Aa' }],
  ['swap', 'היפוך רישיות באנגלית', { icon: 'aA' }]
])
  def('case_' + mode, name, 'גופן', () => changeCase(mode), options)
def('case_cycle', 'החלפת רישיות לפי הסדר באנגלית', 'גופן', () => changeCase(null), {
  key: 'Shift-F3',
  icon: 'Aa',
  desc: 'קטנות, אות ראשונה גדולה בכל מילה, גדולות'
})
