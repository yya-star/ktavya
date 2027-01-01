// "עיצוב הפסקה" בלשונית התורנית: תיבה שמראה אם העיצוב פועל בפסקה ומפעילה או מבטלת אותו, וחץ שקובע איך.
// הסימון מחיל את מה שנבחר אחרון; הבחירה נזכרת עד סגירת התוכנה.
import { el } from '../../../util.js'
import { docState } from '../../../ctx/doc.js'
import { commands, runCommand, setParaAttrs, effective, curBlock } from '../../../commands.js'
import { hangOf } from '../../../doc/hangindent.js'
import { cmdIcon } from '../../icons.js'
import { splitButton } from './splitbutton.js'

/** @typedef {{ value: string, label: string }} Choice */
/** @typedef {{ cmd: string, label: string, choices?: Choice[], start?: string, read: (block: any) => string,
 *   apply?: (value: string) => void, more?: string[] }} Tool */

const leadOf = b => {
  const own = b.attrs.lead != null || b.attrs.leadEnd != null
  if (b.attrs.leadEnd || (!own && effective(b, 'leadEnd'))) return 'until'
  return String(effective(b, 'lead') || '')
}
const LEADS = [
  { value: '1', label: 'מילה ראשונה' },
  { value: '2', label: 'שתי מילים' },
  { value: '3', label: 'שלוש מילים' },
  { value: 'until', label: 'עד הנקודה' }
]
const INDENTS = [
  { value: 'first', label: 'הזחת שורה ראשונה' },
  { value: 'indent2', label: 'הזחת שורה שנייה' },
  { value: 'hang', label: 'הזחה תלויה' }
]
const indentOf = b => {
  const second = effective(b, 'indent2')
  if (second) return hangOf(second) ? 'hang' : 'indent2'
  const first = effective(b, 'firstIndent') || 0
  return first > 0 ? 'first' : first < 0 ? 'hang' : ''
}
function applyIndent(value) {
  const block = curBlock()
  // הזחה תלויה מזיזה גם את הפסקה כולה, ולכן היציאה ממנה מחזירה את שתיהן
  const back = block?.attrs.firstIndent < 0 ? { indent: null } : {}
  if (value === 'hang')
    return setParaAttrs({ firstIndent: -1.5, indent2: false, indent: Math.max(1.5, block?.attrs.indent || 0) })
  if (value === 'indent2') return setParaAttrs({ ...back, firstIndent: 0, indent2: true })
  return setParaAttrs({ ...back, firstIndent: value === 'first' ? 1.5 : 0, indent2: false })
}

/** @type {Record<string, Tool>} */
const TOOLS = {
  lead: {
    cmd: 'lead_first',
    label: 'מילה ראשונה',
    choices: LEADS,
    start: '1',
    read: leadOf,
    apply: v => setParaAttrs(v === 'until' ? { lead: 0, leadEnd: '.' } : { lead: +v || 0, leadEnd: null }),
    more: ['lead_design', 'body_notes']
  },
  dropcap: {
    cmd: 'dropcap',
    label: 'אות פתיחה גדולה',
    choices: [2, 3, 4].map(n => ({ value: String(n), label: 'בגובה ' + n + ' שורות' })),
    start: '3',
    read: b => (b.attrs.dropcap ? String(b.attrs.dropcap === true ? 3 : b.attrs.dropcap) : ''),
    apply: v => setParaAttrs({ dropcap: v === '3' ? true : +v || false }),
    more: ['dropcap_look']
  },
  indent: {
    cmd: 'first_indent',
    label: 'הזחת שורה ראשונה',
    choices: INDENTS,
    start: 'first',
    read: indentOf,
    apply: applyIndent
  },
  last: {
    cmd: 'last_center',
    label: 'שורה אחרונה במרכז',
    read: b => (effective(b, 'lastCenter') ? '1' : '')
  },
  goblet: {
    cmd: 'ending_goblet',
    label: 'סיום בצורת כוס',
    read: b => (b.attrs.ending === 'goblet' ? '1' : '')
  }
}

const chosen = new Map()
const valueNow = tool => {
  const block = docState.view && curBlock()
  return block ? tool.read(block) : ''
}
// בתפריטים שבהם הבחירה היא סוג ("שתי מילים") השם שליד התיבה הוא הבחירה עצמה
const nameOf = (kind, value) => {
  const tool = TOOLS[kind]
  if (kind === 'dropcap' || !tool.choices) return tool.label
  const shown = value || chosen.get(kind) || tool.start
  return tool.choices.find(c => c.value === shown)?.label || (kind === 'lead' ? shown + ' מילים' : tool.label)
}
/** @param {string} kind */
function toggle(kind) {
  const tool = TOOLS[kind]
  if (!tool.apply) return runCommand(tool.cmd)
  const value = valueNow(tool)
  if (value) chosen.set(kind, value)
  tool.apply(value ? '' : chosen.get(kind) || tool.start)
  docState.view?.focus()
}

/** @param {string} kind */
export function checkTool(kind) {
  const tool = TOOLS[kind]
  const command = commands.get(tool.cmd)
  const main = el(
    'button',
    {
      type: 'button',
      class: 'rb lblb rb-check',
      role: 'checkbox',
      'aria-checked': 'false',
      'data-check': kind,
      'data-cmd': tool.cmd,
      title: command?.desc || command?.name || tool.label,
      onmousedown: e => e.preventDefault(),
      onclick: () => toggle(kind)
    },
    el('span', { class: 'cbx', 'aria-hidden': 'true' }),
    el('span', { class: 'lbl' }, nameOf(kind, ''))
  )
  if (!tool.choices) return main
  return splitButton(main, 'אפשרויות: ' + tool.label, () => {
    const value = valueNow(tool)
    return [
      ...tool.choices.map(c => ({
        html: '<span class="mi-ic">' + (c.value === value ? '✓' : '') + '</span> ' + c.label,
        run: () => {
          chosen.set(kind, c.value)
          tool.apply(c.value)
          docState.view?.focus()
        }
      })),
      ...(tool.more
        ? [
            '-',
            {
              label: kind === 'dropcap' ? 'מסגרת ועיצוב…' : 'גודל ועיצוב…',
              commandId: tool.more[0],
              run: () => runCommand(tool.more[0])
            },
            tool.more[1] && {
              ...{ label: 'לכל הפסקאות ולהערות…', commandId: tool.more[1] },
              run: () => runCommand(tool.more[1])
            }
          ]
        : [])
    ]
  })
}

/** הכפתור הגדול שלידן: אותן הגדרות לכל פסקאות הגוף ולהערות */
export const applyAll = () =>
  el(
    'button',
    {
      type: 'button',
      class: 'rb big',
      'data-cmd': 'body_notes',
      title: 'מילה ראשונה, הזחה ושורה אחרונה – לכל פסקאות הגוף ולכל סוג הערה',
      onmousedown: e => e.preventDefault(),
      onclick: () => runCommand('body_notes')
    },
    el('span', { class: 'ic', html: cmdIcon(commands.get('body_notes')) }),
    el('span', { class: 'lbl' }, 'החלה לכל')
  )

/** התיבות משקפות את הפסקה שהסמן בה */
export function updateChecks() {
  /** @type {NodeListOf<HTMLElement>} */
  const boxes = document.querySelectorAll('.ribbon [data-check]')
  boxes.forEach(b => {
    const kind = b.dataset.check
    const value = valueNow(TOOLS[kind])
    b.setAttribute('aria-checked', String(!!value))
    const label = b.querySelector('.lbl'),
      name = nameOf(kind, value)
    if (label.dataset.name === name) return
    label.dataset.name = name
    label.textContent = name
  })
}
