// @ts-check
// חלון "מעבר אל" כמו ב־Word (Ctrl+G): סוג היעד, מספר, שם או קפיצה יחסית (+3, ‎-2), והבא והקודם. החלון נשאר פתוח בזמן המעבר
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { el } from '../../util.js'
import { dialog } from '../dom.js'
import { sel } from '../dialogs/controls.js'
import { TARGETS } from './gototargets.js'
import { countLines, linePos, linesKnown } from './lines.js'
import { onWritingPages, pagesNow, printedLabel, writingBreaks } from './pagenow.js'
import { revealPos } from './reveal.js'

/** @type {Array<[string, string, string]>} הסוג, השם ברשימה ומה כתוב ליד השדה */
const KINDS = [
  ['page', 'עמוד', 'מספר העמוד, או המספר שמודפס עליו (כג):'],
  ['section', 'מקטע', 'מספר המקטע:'],
  ['line', 'שורה', 'מספר השורה:'],
  ['bookmark', 'סימנייה', 'שם הסימנייה:'],
  ['comment', 'הערת מגיה', 'ההערה:'],
  ['note', 'ביאור', 'מספר הביאור:'],
  ['heading', 'כותרת', 'הכותרת:'],
  ['table', 'טבלה', 'מספר הטבלה:'],
  ['image', 'תמונה', 'מספר התמונה:']
]
const NONE = {
  page: 'החיבור עוד לא מחולק לעמודים',
  section: 'אין בחיבור מקטעים',
  line: 'השורות ידועות רק בחלון הכתיבה',
  bookmark: 'אין סימניות בחיבור',
  comment: 'אין הערות מגיה בחיבור',
  note: 'אין ביאורים בחיבור',
  heading: 'אין כותרות בחיבור',
  table: 'אין טבלאות בחיבור',
  image: 'אין תמונות בחיבור'
}
let last = 'page'

/** בכתיבה ברצף אין עמודים: פותחים את עימוד הספר לידה ומחכים שיהיה מוכן */
export async function readyPages() {
  if (!onWritingPages() && userPrefs.prefs.view === 'write' && !docState.meta.word) {
    const laid = events.once('layout')
    services.ui.setView('split')
    await laid
  }
  return pagesNow()
}

/** מעבר לעמוד; בדפי הכתיבה הסמן עובר לתחילת העמוד, כמו ב־Word @param {number} index */
export function goPage(index) {
  const now = pagesNow()
  if (!now) return
  const page = Math.max(0, Math.min(now.count - 1, index))
  if (now.source === 'writing') revealPos(page ? writingBreaks()[page - 1] : 0, { focus: false })
  now.goto(page)
}

const plain = text => text.replace(/["'״׳\s]/g, '')
/** העמוד לפי מה שנכתב: קודם המספר שמודפס, ואחריו המקום בחיבור; -1 – אין כזה
 * @param {string} text @param {number} count */
export function pageByText(text, count) {
  const want = plain(text)
  if (!want) return -1
  for (const same of [label => label === want, label => label.replace(/[.:]$/, '') === want])
    for (let i = 0; i < count; i++) if (same(plain(printedLabel(i)))) return i
  const n = Number(want)
  return Number.isInteger(n) && n > 0 && n <= count ? n - 1 : -1
}

/** היעדים של הסוג: כמה יש, איפה הסמן ביניהם (מ־1; 0 – לפני הראשון) ואיך עוברים. exact – הסמן בדיוק על היעד
 * @param {string} kind @param {string} sys
 * @returns {{ count: number, at: number, go: (n: number) => void, names?: string[] } | null} */
function open(kind, sys) {
  if (kind === 'page') {
    const now = pagesNow()
    return now && { count: now.count, at: now.caret() + 1, go: n => goPage(n - 1) }
  }
  const { doc, selection } = docState.view.state
  if (kind === 'line') {
    if (!linesKnown()) return null
    return {
      count: countLines(0, doc.content.size),
      at: countLines(0, selection.head, 1),
      go: n => revealPos(linePos(n), { focus: false })
    }
  }
  const list = TARGETS[kind].list(sys),
    at = list.filter(t => t.pos <= selection.from).length
  if (!list.length) return null
  return { count: list.length, at, go: n => revealPos(list[n - 1].pos, { focus: false }), names: list.map(t => t.name) }
}

export async function gotoDialog() {
  const meta = docState.meta
  if (!meta) return false
  if (meta.leaflet) {
    services.toast('בעלון עוברים בין העמודים ברשימת העמודים שבצד.')
    return false
  }
  await readyPages()
  let kind = last,
    sys = ''
  const kinds = el(
    'select',
    { class: 'gt-kinds', size: KINDS.length, 'aria-label': 'מעבר אל' },
    ...KINDS.map(([k, name]) => el('option', { value: k, selected: k === kind ? true : null }, name))
  )
  const label = el('label', { class: 'gt-label', for: 'ky-goto' }),
    place = el('div', { class: 'gt-field' }),
    status = el('p', { class: 'hint gt-status', role: 'status' })
  /** @type {HTMLInputElement | HTMLSelectElement} */
  let field

  const say = text => {
    status.textContent = text
    return false
  }
  function show() {
    const now = open(kind, sys)
    if (!now) return say(NONE[kind])
    const printed = kind === 'page' && now.at ? printedLabel(now.at - 1) : ''
    say(
      `${KINDS.find(([k]) => k === kind)[1]} ${now.at} מתוך ${now.count}` +
        (printed && printed !== String(now.at) ? ` (מודפס: ${printed})` : '')
    )
  }
  function draw() {
    label.textContent = KINDS.find(([k]) => k === kind)[2]
    const picks = kind !== 'page' && kind !== 'line' && TARGETS[kind].pick && open(kind, '')
    field = picks
      ? el(
          'select',
          { id: 'ky-goto', ondblclick: () => jump() },
          ...picks.names.map((name, i) =>
            el('option', { value: i + 1, selected: i + 1 === picks.at ? true : null }, name)
          )
        )
      : el('input', { id: 'ky-goto', type: 'text', dir: 'auto', autocomplete: 'off' })
    const used = kind === 'note' ? meta.systems.filter(s => TARGETS.note.list(s.id).length) : []
    const system =
      used.length > 1
        ? sel([['', 'כל הסוגים'], ...used.map(s => [s.id, s.name])], sys, v => {
            sys = v
            show()
          })
        : null
    if (!system) sys = ''
    system?.setAttribute('aria-label', 'סוג הביאור')
    place.replaceChildren(...[field, system].filter(Boolean))
    show()
  }
  /** @param {number} n */
  function go(n) {
    const now = open(kind, sys)
    if (!now) return say(NONE[kind])
    now.go(Math.max(1, Math.min(now.count, n)))
    if (field instanceof HTMLSelectElement) field.value = String(Math.max(1, Math.min(now.count, n)))
    // אחרי הגלילה והעימוד של התצוגה
    setTimeout(show, 60)
    return false
  }
  function step(dir) {
    const now = open(kind, sys)
    if (!now) return say(NONE[kind])
    // "הקודם" מאמצע הטקסט שאחרי היעד – היעד עצמו, כמו ב־Word
    const { from } = docState.view.state.selection,
      list = TARGETS[kind]?.list(sys),
      past = dir < 0 && list && now.at && list[now.at - 1].pos < from && list[now.at - 1].pos + 1 < from
    return go(now.at + (past ? 0 : dir))
  }
  function jump() {
    const text = field.value.trim(),
      now = open(kind, sys)
    if (!text) return step(1)
    if (!now) return say(NONE[kind])
    const relative = text.match(/^\s*([+\-−])\s*(\d+)$/)
    if (relative) return go(now.at + (relative[1] === '+' ? 1 : -1) * Number(relative[2]))
    if (kind === 'page') {
      const page = pageByText(text, now.count)
      return page < 0 ? say(`אין עמוד ${text}. יש ${now.count} עמודים.`) : go(page + 1)
    }
    const n = Number(text)
    return Number.isInteger(n) && n > 0 ? go(n) : say('יש לכתוב מספר, או ‎+3 כדי להתקדם שלושה')
  }

  kinds.onchange = () => {
    kind = last = kinds.value
    draw()
  }
  const body = el(
    'div',
    { class: 'gt' },
    el('div', {}, el('span', { class: 'gt-label' }, 'מעבר אל:'), kinds),
    el(
      'div',
      { class: 'gt-main' },
      label,
      place,
      el('p', { class: 'hint' }, 'אפשר גם יחסית למקום הסמן: \u2066+4\u2069 קדימה, \u2066-4\u2069 אחורה.'),
      status
    )
  )
  body.onkeydown = e => {
    if (e.key !== 'Enter' || e.isComposing) return
    e.preventDefault()
    jump()
  }
  draw()
  const d = dialog({
    title: 'מעבר אל',
    size: 'office-tools gt-dlg',
    body,
    focus: () => field,
    buttons: [
      { label: 'מעבר', cls: 'pri', click: jump },
      { label: 'הקודם', click: () => step(-1) },
      { label: 'הבא', click: () => step(1) },
      { label: 'סגירה' }
    ]
  })
  // המסמך שמאחורי החלון נשאר גלוי
  d.box.parentElement?.classList.add('gt-back')
  return true
}
