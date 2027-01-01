// @ts-check
// עריכת הכותרת העליונה או התחתונה במקומה, בדפי הכתיבה של פריסת ההדפסה, כמו ב־Word. התיבה עומדת מעל השורה המצוירת,
// מחוץ לעורך, והשדות (מספר העמוד, שם הפרק) הם יחידה אחת שאי אפשר לכתוב בתוכה. ביציאה הכול נכתב כשינוי אחד, שביטול
// אחד מחזיר. מי שלא שינה דבר – לא נכתב כלום. שאר האפשרויות בחלון (ui/dialogs/headers.js)
import { canWrite } from '../../commands/transaction.js'
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { editableZones } from '../../doc/headerlooks.js'
import { ZONE_FIELDS, fillZone, hfFontStyle, setZones, threeOf, zoneParts, zoneToken } from '../../doc/headers.js'
import { ZONE_LINES } from '../../doc/headerzones.js'
import { hfEdges } from '../../doc/hfedges.js'
import { sectionPage } from '../../doc/pagenumbers.js'
import { zoneSpans } from '../../layout/hfzones.js'
import { markChanged } from '../../io/fileops/drafts.js'
import { MM, el } from '../../util.js'
import { headersDialog } from '../dialogs/headers.js'
import { toast } from '../dom.js'
import { opensHead, pageFields } from './pagewrite/heads.js'

/** @typedef {import('../../doc/headerzones.js').Part} Part @typedef {import('../../doc/headerzones.js').Kind} Kind */
const SIDES = ['ימין', 'מרכז', 'שמאל']
/** המקשים שנשארים בתיבה. שאר הצירופים (שמירה, הדפסה, מעבר לשונית) שייכים לתוכנה, ולפניהם העריכה נשמרת */
const OWN_KEYS = new Set(['KeyA', 'KeyC', 'KeyV', 'KeyX', 'KeyZ', 'KeyY', 'KeyB', 'KeyI', 'KeyU'])
const MOVES = /^(Arrow|Home|End|Backspace|Delete|Insert)/

/** המקטע שהכותרות של עמוד שייכות לו: האחרון שלפניו שיש לו כותרות משלו, או null – של החיבור
 * @param {import('prosemirror-model').Node} doc @param {number} pos */
function ownerAt(doc, pos) {
  /** @type {{ node: import('prosemirror-model').Node, pos: number } | null} */
  let found = null
  doc.forEach((node, at) => {
    if (node.type.name === 'section_break' && node.attrs.hf?.hfZones && at < pos) found = { node, pos: at }
  })
  return found
}

/** תוכן של אזור: טקסט, ושדה כיחידה אחת עם הערך שלו בעמוד הזה @param {string} text @param {Record<string, string>} values */
const contentOf = (text, values) =>
  zoneParts(text).map(({ kind, text }) => (kind === 'text' ? text || '' : fieldChip(zoneToken(kind), values)))
/** @param {string} token @param {Record<string, string>} values */
function fieldChip(token, values) {
  const name = ZONE_FIELDS.find(([t]) => t === token)?.[1] || token
  return el(
    'span',
    { class: 'hfe-field', contenteditable: 'false', 'data-token': token, title: name },
    fillZone(token, values) || name
  )
}
/** @param {Node} box @returns {string} הטקסט של אזור, עם השדות */
function textOf(box) {
  let out = ''
  for (const n of box.childNodes)
    if (n instanceof HTMLElement && n.dataset.token) out += n.dataset.token
    else if (n instanceof HTMLBRElement) out += '\n'
    else if (n instanceof HTMLElement) out += (out && !out.endsWith('\n') ? '\n' : '') + textOf(n)
    else out += n.textContent
  return out
}
// שורה ריקה בסוף היא המקום של הסמן, ולא תוכן
const clean = text =>
  text
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .slice(0, ZONE_LINES)
    .join('\n')
    .trim()

/** @param {any} pw PageWrite @param {{ part: Part, page: number, side: number }} at side – 0 ימין, 1 מרכז, 2 שמאל
 * @returns {boolean} false – אין כאן כותרת שאפשר לכתוב בה */
export function editHead(pw, { part, page: k, side }) {
  editorHooks.openBox?.close()
  const { view, meta, tab } = docState,
    P = meta.layout.page,
    brk = pw.pages[k - 1]?.brk,
    values = pageFields(pw.pages, meta, view, pw.numbers, k)
  if (!canWrite(view) || !values) return false
  const look = pw.numbers?.sectionOf(k),
    P0 = sectionPage(P, look),
    odd = (k + (P0.firstPage || 1)) % 2 === 1,
    /** @type {Kind} */
    kind = P0.hdrFirst && opensHead(P0, view.state.doc, brk, k) ? 'first' : odd || !P0.hdrDiffOddEven ? 'odd' : 'even',
    Z = editableZones(P0),
    start = brk?.pos ?? 0

  // ---------- התיבה ----------
  const row = el('div', {
    class: (part === 'top' ? 'pw-head' : 'pw-num pl') + ' pw-zones' + (part === 'top' && P0.headerRule ? ' rule' : ''),
    style: hfFontStyle(P)
  })
  const texts = zoneSpans(['', '', ''], { ...P0, hfZones: Z }, part, kind).map((cell, i) => {
    const text = el('span', {
      class: 'hfe-text',
      dir: 'rtl',
      role: 'textbox',
      'aria-label': (part === 'top' ? 'כותרת עליונה' : 'כותרת תחתונה') + ' – ' + SIDES[i],
      spellcheck: 'false'
    })
    text.contentEditable = 'plaintext-only'
    cell.append(text)
    cell.addEventListener('mousedown', e => {
      if (e.target instanceof Node && text.contains(e.target)) return
      e.preventDefault()
      focus(i)
    })
    row.append(cell)
    return text
  })
  const pages = { odd: P0.hdrDiffOddEven ? 'עמוד אי־זוגי' : P0.hdrFirst ? 'שאר העמודים' : 'כל העמודים' },
    where = { ...pages, even: 'עמוד זוגי', first: 'עמוד ראשון' }[kind]
  const fields = el(
    'select',
    { 'aria-label': 'הוספת שדה' },
    el('option', { value: '' }, 'הוספת שדה…'),
    ...ZONE_FIELDS.map(([token, name]) => el('option', { value: token }, name))
  )
  const button = (label, onclick) => el('button', { type: 'button', class: 'btn sm', onclick }, label)
  const bar = el(
    'div',
    { class: 'hfe-bar' },
    el('b', {}, part === 'top' ? 'כותרת עליונה' : 'כותרת תחתונה'),
    el('span', { class: 'hint' }, where),
    fields,
    button('אפשרויות…', () => {
      close()
      const open = {
        focus: { part, kind, i: current },
        scope: /** @type {'section' | 'doc'} */ (look?.hf ? 'section' : 'doc')
      }
      headersDialog(undefined, undefined, open)
    }),
    button('סיום', () => close())
  )
  const box = el('div', { class: 'pw-hfedit ' + part }, row, bar)

  // ---------- תוכן, והיסטוריה של העריכה עצמה ----------
  let current = Math.max(0, Math.min(2, side)),
    /** @type {Range | null} */
    spot = null
  const fill = zones => texts.forEach((text, i) => text.replaceChildren(...contentOf(zones[i], values)))
  const read = () => texts.map(text => textOf(text))
  fill(threeOf(Z, part, kind))
  let written = read().map(clean).join('|')
  const unsaved = () => read().map(clean).join('|') !== written
  let past = [read()],
    next = /** @type {string[][]} */ ([])
  const changed = () => {
    past.push(read())
    next = []
    place()
    // מיד, כדי שסגירת החלון תזהיר גם כשהתיבה עוד פתוחה
    if (unsaved()) markChanged()
  }
  /** @param {string[][]} from @param {string[][]} to */
  function travel(from, to) {
    if (from === past ? past.length < 2 : !next.length) return
    to.push(/** @type {string[]} */ (from.pop()))
    fill(past.at(-1))
    focus(current)
    place()
    if (unsaved()) markChanged()
  }
  /** @param {number} i */
  function focus(i) {
    current = i
    texts[i].focus()
    const range = document.createRange()
    range.selectNodeContents(texts[i])
    range.collapse(false)
    const sel = /** @type {Selection} */ (getSelection())
    sel.removeAllRanges()
    sel.addRange(range)
  }
  /** המקום של הסמן, גם אחרי שהמיקוד עבר לרשימת השדות */
  function keepSpot() {
    const sel = getSelection(),
      i = texts.findIndex(text => sel?.rangeCount && text.contains(sel.anchorNode))
    if (i < 0) return
    current = i
    spot = /** @type {Selection} */ (sel).getRangeAt(0).cloneRange()
  }
  fields.onchange = () => {
    const token = fields.value
    fields.value = ''
    if (!token) return
    const at = spot && texts[current].contains(spot.startContainer) ? spot : null,
      chip = fieldChip(token, values)
    focus(current)
    const range = at || /** @type {Selection} */ (getSelection()).getRangeAt(0)
    range.deleteContents()
    range.insertNode(chip)
    getSelection()?.collapse(chip.parentNode, [...chip.parentNode.childNodes].indexOf(chip) + 1)
    changed()
  }

  // ---------- המקום בדף ----------
  function place() {
    const g = pw.geom(),
      ratio = pw.ratio(),
      top = (pw.pageTop(k) - pw.paper.getBoundingClientRect().top) / ratio,
      edges = hfEdges(P)
    if (part === 'top') box.style.top = top + edges.head * MM + 'px'
    else box.style.top = top + g.H - edges.foot * MM - row.offsetHeight + 'px'
  }

  // ---------- יציאה ----------
  /** מה שנכתב נכנס לחיבור. התיבה יכולה להישאר פתוחה (טיוטה, שמירה אוטומטית) */
  function write() {
    const zones = read().map(clean)
    if (docState.tab !== tab || docState.view !== view || zones.join('|') === written) return
    written = zones.join('|')
    const { doc } = view.state,
      owner = ownerAt(doc, start),
      others = doc.children.flatMap(n => (n.attrs.hf?.hfZones ? [n.attrs.hf] : [])),
      tr = view.state.tr.setMeta('closeHistory$', true)
    Z[part] = { ...Z[part], [kind]: zones }
    if (owner) {
      const hf = { ...owner.node.attrs.hf, hfZones: Z }
      tr.setNodeMarkup(owner.pos, null, { ...owner.node.attrs, hf })
      setZones(P, P.hfZones || editableZones(P), [...others.filter(o => o !== owner.node.attrs.hf), hf])
    } else setZones(P, Z, others)
    editorHooks.metaChanged({ tr })
  }
  const outside = e => {
    if (!(e.target instanceof Node && box.contains(e.target))) close(false)
  }
  /** @param {boolean} [back] להחזיר את הסמן לטקסט */
  function close(back = true) {
    if (editorHooks.openBox !== self) return
    editorHooks.openBox = null
    document.removeEventListener('pointerdown', outside, true)
    document.removeEventListener('selectionchange', keepSpot)
    box.remove()
    pw.paper.classList.remove('pw-heads-open')
    write()
    if (back && !view.isDestroyed) view.focus()
  }
  const self = { write, close }

  box.addEventListener('mousedown', e => e.stopPropagation())
  box.addEventListener('dblclick', e => e.stopPropagation())
  row.addEventListener('input', changed)
  row.addEventListener('beforeinput', e => {
    const lines = (e.data ?? e.dataTransfer?.getData('text/plain') ?? '').replace(/\r/g, '').split('\n'),
      breaks = /^insert(Paragraph|LineBreak)$/.test(e.inputType) ? 1 : lines.length - 1,
      room = ZONE_LINES - read()[current].trimEnd().split('\n').length
    if (!breaks || breaks <= room) return
    e.preventDefault()
    if (e.inputType !== 'insertFromPaste') return
    document.execCommand('insertText', false, lines.slice(0, Math.max(0, room) + 1).join('\n'))
    toast('בכל חלק של הכותרת נכנסות עד שלוש שורות. שאר השורות לא הודבקו.')
  })
  box.addEventListener('focusout', e => {
    if (e.relatedTarget instanceof Node && !box.contains(e.relatedTarget)) close(false)
  })
  box.addEventListener('keydown', e => {
    const combo = e.ctrlKey || e.metaKey
    if (
      /^F\d/.test(e.key) ||
      e.altKey ||
      (combo && !OWN_KEYS.has(e.code) && !MOVES.test(e.key) && e.key !== 'Shift' && e.key !== 'Control')
    )
      return e.key === 'Alt' ? undefined : close()
    e.stopPropagation()
    if (e.key === 'Escape') {
      e.preventDefault()
      close()
    } else if (e.key === 'Tab' && e.target !== fields && texts.includes(/** @type {any} */ (e.target))) {
      e.preventDefault()
      focus((current + (e.shiftKey ? 2 : 1)) % 3)
    } else if (combo && (e.code === 'KeyZ' || e.code === 'KeyY')) {
      e.preventDefault()
      if (e.code === 'KeyY' || e.shiftKey) travel(next, past)
      else travel(past, next)
    } else if (combo && ['KeyB', 'KeyI', 'KeyU'].includes(e.code)) e.preventDefault()
  })

  editorHooks.openBox = self
  pw.paper.append(box)
  pw.paper.classList.add('pw-heads-open')
  place()
  focus(current)
  document.addEventListener('pointerdown', outside, true)
  document.addEventListener('selectionchange', keepSpot)
  return true
}
