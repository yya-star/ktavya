// הכפתורים הגדולים של "כלים תורניים" ב"בית", והערות השוליים של Word ב"הפניות"
import { el } from '../../../util.js'
import { docState } from '../../../ctx/doc.js'
import { commands, runCommand } from '../../../commands.js'
import { shownSystems } from '../../../doc/notetypes.js'
import { keyName } from '../../../editor/notes.js'
import { WORD_SYSTEMS } from '../../../word/wordmode.js'
import { cmdIcon } from '../../icons.js'
import { menu } from '../../dom.js'
import { noteTypeItems } from '../../notes/quicknotes.js'
import { activeCommand } from './selection.js'
import { applyAll, checkTool } from './checktools.js'
import { pageShape } from './shapetools.js'
import { splitButton } from './splitbutton.js'
import { TORANI_ICONS } from './toraniicons.js'

const keep = e => e.preventDefault()
const big = (attrs, html, label) =>
  el(
    'button',
    { type: 'button', class: 'rb big', onmousedown: keep, ...attrs },
    el('span', { class: 'ic', html }),
    el('span', { class: 'lbl' }, label)
  )

// ב"בית" הכלים קטנים, אייקון ושם לידו, כמו בקבוצת "עריכה"; בלשוניות שלהם – גדולים
const small = (attrs, html, label) =>
  el(
    'button',
    { type: 'button', class: 'rb lblb', onmousedown: keep, ...attrs },
    el('span', { class: 'ic-s', html }),
    el('span', { class: 'lbl' }, label)
  )
const sized = group => (group?.id === 'h_torah' ? small : big)

const noteTypes = () =>
  docState.meta ? shownSystems(docState.meta).filter(s => !docState.meta.word || WORD_SYSTEMS.has(s.id)) : []
// הסוג האחרון שנוסף בחיבור הזה; לפני ההערה הראשונה – הסוג הראשון
const noteType = () => {
  const types = noteTypes()
  return types.find(s => s.id === docState.tab?.lastNote) || types[0]
}
const withKey = s => s.name + (s.key ? ' (' + keyName(s.key) + ')' : '')

function addNote(group) {
  const main = sized(group)(
    {
      'data-tool': 'addnote',
      onclick: () => noteType() && runCommand('note:' + noteType().id)
    },
    TORANI_ICONS.note,
    'הוספת הערה'
  )
  // הסוג משתנה בלי שהסרגל נבנה מחדש
  const hint = () => (main.title = noteType() ? 'הוספת ' + withKey(noteType()) + ' במקום הסמן' : '')
  main.onpointerenter = main.onfocus = hint
  hint()
  return splitButton(main, 'בחירת סוג ההערה', () => [
    ...noteTypes().map(s => ({
      label: s.name,
      key: s.key ? keyName(s.key) : '',
      commandId: 'note:' + s.id,
      run: () => runCommand('note:' + s.id)
    })),
    ...(docState.meta?.word ? [] : ['-', { label: 'הוספת סוג הערות', cls: 'mhead' }, ...noteTypeItems()])
  ])
}

function addType() {
  if (docState.meta?.word) return null
  const button = el(
    'button',
    {
      type: 'button',
      class: 'rb lblb',
      'data-tool': 'notetype',
      title: 'הוספת סוג הערות בשם שלכם: בתחתית הדף, בצד ימין או בצד שמאל',
      'aria-haspopup': 'menu',
      onmousedown: keep,
      onclick: () => menu(button, noteTypeItems())
    },
    el('span', { class: 'lbl' }, '＋ סוג הערה ▾')
  )
  return button
}

const LEAD = ['lead_first', 'lead_more', 'lead_less', 'lead_until', '-', 'lead_off']
function leadWord(group) {
  const first = commands.get('lead_first')
  const main = sized(group)(
    { 'data-cmd': 'lead_first', title: first.desc, onclick: () => runCommand('lead_first') },
    TORANI_ICONS.lead,
    'מילה ראשונה'
  )
  return splitButton(main, 'כמה מילים, ביטול ועיצוב', () => [
    ...LEAD.map(id => {
      if (id === '-') return '-'
      const c = commands.get(id)
      return {
        html:
          '<span class="mi-ic">' + (activeCommand(c, docState.view?.state) ? '✓' : cmdIcon(c)) + '</span> ' + c.name,
        title: c.desc || '',
        commandId: id,
        run: () => runCommand(id)
      }
    }),
    '-',
    { label: 'עיצוב מילה ראשונה…', commandId: 'lead_design', run: () => runCommand('lead_design') },
    { label: 'לכל הפסקאות ולהערות…', commandId: 'body_notes', run: () => runCommand('body_notes') }
  ])
}

// הערת שוליים והערת סוף, בשם שלהן בחיבור
function wordNote(role, label) {
  const s = docState.meta?.systems.find(x => x.role === role)
  if (!s) return null
  const title = 'הוספת ' + withKey(s) + ' במקום הסמן'
  const run = () => runCommand('note:' + s.id)
  if (role === 'foot') return big({ 'data-tool': 'notefoot', title, onclick: run }, TORANI_ICONS.note, label)
  return el(
    'button',
    { type: 'button', class: 'rb lblb', 'data-tool': 'noteend', title, onmousedown: keep, onclick: run },
    el('span', { class: 'lbl' }, label)
  )
}

export const TORANI_TOOLS = {
  addnote: addNote,
  leadword: leadWord,
  applyall: applyAll,
  checklead: () => checkTool('lead'),
  checkdrop: () => checkTool('dropcap'),
  checkindent: () => checkTool('indent'),
  checklast: () => checkTool('last'),
  checkgoblet: () => checkTool('goblet'),
  pageshape: group => pageShape(sized(group)),
  notetype: addType,
  notefoot: () => wordNote('foot', 'הערת שוליים'),
  noteend: () => wordNote('end', 'הערת סוף')
}
