// @ts-check
// המרת מסמך עם קודים (codes/scan.js) לפי מה שנבחר לכל קוד: הקוד נמחק, והטקסט מקבל כותרת, סגנון טקסט או מדור הערות.
// הטקסט עצמו לא משתנה; מה שלא הסתדר (קוד בלי סגירה, סעיף בלי פסקה) נרשם ברשימה למשתמש
import { Fragment } from 'prosemirror-model'
import { schema } from '../../doc/schema.js'
import { addTextStyle, textStyles as stylesOf } from '../../doc/textstyles.js'
import { newId } from '../../util.js'
import { VARIANT, codesIn, flatText } from './scan.js'

/** keep – לא קוד, נשאר בטקסט; del – הקוד נמחק; end – סוף הקטע; bold; style:<שם>; note:<סוג הערה>; skip – הקטע נמחק;
 * h1–h4 – הפסקה כותרת; siman – כותרת 2 עם המילה "סימן"; label – אות בראש הפסקה הבאה; variant[:<סוג הערה>] – חילופי נוסח
 * @typedef {Record<string, string>} CodeMap */

// הוראת הדגשה, גם כשלקטע שהיא עוטפת יש סגנון עם שם
const BOLD_TAG = /^<(b|strong)>$/i
const LOOK = new Set(['font', 'size', 'color', 'highlight', 'scale', 'wchar'])
const marks = schema.marks,
  nodes = schema.nodes

/** @param {{ doc: any, textStyles?: Record<string, any>, name?: string }} part @param {CodeMap} map
 * @param {{ clean?: boolean, empty?: boolean, pairs?: Record<string, string> }} [opts] clean – בלי הגופנים, הגדלים והצבעים שבקובץ;
 * empty – גם פסקאות ריקות נשארות;
 * pairs – הקוד הסוגר ← הקוד שהוא סוגר
 * @returns {{ doc: any, textStyles: Record<string, any>, issues: string[], done: number, labels: Map<number, { text: string, size: number }> }}
 * labels – הפסקאות שהתחילו באות מקוד "אות בראש הפסקה", לפי מקומן במסמך; size – אורך האות בראש הפסקה */
export function convertCodes(part, map, { clean = true, empty = false, pairs = {} } = {}) {
  const live = new Map(Object.entries(map).filter(([, act]) => act && act !== 'keep')),
    meta = { styles: { wchars: clean ? {} : { ...part.textStyles } } },
    issues = [],
    /** @type {Map<number, { text: string, size: number }>} */
    labels = new Map()
  let done = 0
  /** @type {any} */
  let open = {}, // הקטע הפתוח: bold, style, strong (הסגנון נפתח בהוראת הדגשה והוא עצמו לא מודגש), sink
    label = null // אות שמחכה לפסקה שלה

  const say = (what, text) => {
    const at = text
      .replace(/[\s\ufffc]+/g, ' ')
      .trim()
      .slice(0, 60)
    issues.push((part.name ? part.name + ' · ' : '') + what + (at ? ': "' + at + '"' : ''))
  }
  const styleId = name => {
    const found = stylesOf(meta).find(s => s.name === name)
    if (found) return found.id
    // המראה של הסגנון שבקובץ Word, אם יש שם סגנון כזה
    const word = Object.values(part.textStyles || {}).find(s => s.name === name)
    return addTextStyle(meta, { ...word, name })
  }
  const dress = node => {
    let m = node.marks
    if (clean) m = m.filter(x => !LOOK.has(x.type.name))
    if (open.bold || open.strong) m = marks.bold.create().addToSet(m)
    if (open.style) {
      m = m.filter(x => !LOOK.has(x.type.name))
      m = marks.wchar.create({ id: open.style }).addToSet(m)
    }
    return node.isText ? node.mark(m) : node
  }
  const cleaned = content => {
    const list = []
    content.forEach(n =>
      list.push(n.isText ? n.mark(clean ? n.marks.filter(x => !LOOK.has(x.type.name)) : n.marks) : n)
    )
    return list
  }
  const note = (sys, content) => nodes.note.create({ id: newId('n'), sys }, Fragment.fromArray(content))

  // סוף קטע: הקוד סוגר את מה שפתח הקוד שלו, ואם לא ידוע מי הוא – את הכול
  const close = (code, out) => {
    const act = live.get(pairs[code]) || '',
      had = open.bold || open.style || open.sink
    if (act === 'bold') delete open.bold
    else if (act.startsWith('style:')) {
      delete open.style
      delete open.strong
    } else {
      if (open.sink) flush(out)
      open = {}
    }
    // מה שהקוד פתח נמחק או נשאר כמו שהוא – אין מה לסגור, וזו לא תקלה
    return had || (!!pairs[code] && !/^(bold|skip|style:|note:)/.test(act))
  }
  const flush = out => {
    const { sink } = open
    delete open.sink
    if (sink?.sys && sink.content.length) out.push(note(sink.sys, tidy(sink.content)))
  }

  const convertBlock = (block, next) => {
    const text = flatText(block),
      list = codesIn(text, live)
    if (!list.length && !open.bold && !open.style && !open.sink)
      return { content: cleaned(block.content), kind: null, text }
    const out = []
    let kind = null,
      at = 0
    const put = (a, z) => {
      if (z <= a) return
      const to = open.sink ? open.sink.content : out
      block.content.cut(a, z).forEach(n => to.push(dress(n)))
    }
    for (const t of list) {
      put(at, t.a)
      at = t.z
      done++
      const act = /** @type {string} */ (live.get(t.code))
      if (t.code === VARIANT && act.startsWith('variant')) {
        const lemma = cleaned(block.content.cut(...t.lemma)),
          other = cleaned(block.content.cut(...t.other))
        put(...t.lemma)
        const head = lemma.map(n => (n.isText ? n.mark(marks.bold.create().addToSet(n.marks)) : n))
        if (head.length) head.push(schema.text('] ', [marks.bold.create()]))
        if (other.length) (open.sink ? open.sink.content : out).push(note(act.slice(8) || 's4', [...head, ...other]))
      } else if (act === 'end') {
        if (!close(t.code, out)) say('קוד סיום ' + t.code + ' בלי פתיחה', text.slice(t.a))
      } else if (act === 'bold' || act === 'skip' || act.startsWith('style:') || act.startsWith('note:')) {
        // אותו קוד פותח וסוגר
        if (pairs[t.code] === t.code && open.by === t.code) {
          close(t.code, out)
          delete open.by
          continue
        }
        if (act === 'bold') open.bold = true
        else if (act.startsWith('style:')) {
          open.style = styleId(act.slice(6))
          open.strong = BOLD_TAG.test(t.code) && !meta.styles.wchars[open.style]?.bold
        } else {
          flush(out)
          open.sink = { sys: act.startsWith('note:') ? act.slice(5) : null, content: [] }
        }
        open.by = t.code
      } else if (/^(h[1-4]|siman|label)$/.test(act)) kind ||= act
    }
    put(at, block.content.size)
    if (open.bold || open.style || open.sink) {
      // קטע שנמשך לפסקה הבאה: רק כשהקוד הראשון שבה הוא קוד סיום
      const first = next && codesIn(flatText(next), live).find(t => live.get(t.code) !== 'del')
      const closer = Object.values(pairs).includes(open.by)
      if (!(first && live.get(first.code) === 'end') || kind) {
        if (closer) say('קוד ' + open.by + ' בלי סיום', text)
        flush(out)
        open = {}
      }
    }
    return { content: list.length ? tidy(out) : out, kind, text }
  }

  const plain = content =>
    content
      .map(n => (n.isText ? n.text : n.type.name === 'hard_break' ? ' ' : ''))
      .join('')
      .trim()
  const asLabel = content => {
    const t = plain(content)
    return schema.text(/[.:)\]]$/.test(t) ? t + ' ' : t + '. ', [marks.bold.create()])
  }
  // האות נכנסת לפסקה, והמקום נרשם רק לפסקה שאינה בתוך טבלה או רשימה
  const withLabel = (content, out, parent) => {
    const mark = asLabel(label)
    if (parent === part.doc) labels.set(out.length, { text: plain(label), size: mark.nodeSize })
    label = null
    return [mark, ...content]
  }
  const loose = (out, parent) => {
    if (!label) return
    say('אות בלי פסקה אחריה', plain(label))
    out.push(nodes.paragraph.create({ id: newId('b') }, withLabel([], out, parent)))
  }
  /** @param {any} parent */
  const blocks = parent => {
    const out = []
    parent.forEach((n, _, i) => {
      if (!n.isTextblock) {
        out.push(n.childCount && !n.isAtom ? n.copy(Fragment.fromArray(blocks(n))) : n)
        return
      }
      if (!empty && !n.childCount && parent.childCount > 1) return
      const next = i + 1 < parent.childCount && parent.child(i + 1).isTextblock ? parent.child(i + 1) : null
      let { content, kind, text } = convertBlock(n, next)
      if (!content.length && text.trim()) return // פסקה שהיו בה רק קודים
      if (kind === 'label') {
        loose(out, parent)
        label = content
        return
      }
      if (kind) {
        loose(out, parent)
        if (kind === 'siman' && !/^סי(מן|׳|')/.test(plain(content))) content = [schema.text('סימן '), ...content]
        const level = kind === 'siman' ? 2 : +kind[1]
        out.push(
          nodes.heading.create({ id: n.attrs.id || newId('b'), level, numbered: false }, Fragment.fromArray(content))
        )
        return
      }
      if (label && content.length && n.type === nodes.paragraph) {
        content = withLabel(content, out, parent)
      } else if (label && content.length) loose(out, parent)
      out.push(n.copy(Fragment.fromArray(content)))
    })
    if (parent === part.doc) loose(out, parent)
    return out
  }
  const list = blocks(part.doc)
  const doc = nodes.doc.create(null, list.length ? list : [nodes.paragraph.create({ id: newId('b') })])
  const left = (doc.textContent.match(/~/g) || []).length
  if (live.has(VARIANT) && left) say('נשארו ' + left + ' סימני ~ שאינם חילופי נוסח שלמים', '')
  return { doc, textStyles: meta.styles.wchars, issues, done, labels }
}

// במקום שהיה בו קוד נשארים רווחים כפולים, ורווח או מעבר שורה בראש הפסקה ובסופה
function tidy(content) {
  const out = []
  let space = true
  for (const n of content) {
    if (!n.isText) {
      if (n.type.name === 'hard_break' && !out.length) continue
      out.push(n)
      space = n.type.name === 'hard_break'
      continue
    }
    let t = n.text.replace(/ {2,}/g, ' ')
    if (space) t = t.replace(/^ +/, '')
    if (t) {
      out.push(n.withText ? n.withText(t) : schema.text(t, n.marks))
      space = t.endsWith(' ')
    }
  }
  while (out.length) {
    const last = out.at(-1)
    if (last.type.name === 'hard_break') out.pop()
    else if (last.isText && /\s$/.test(last.text)) {
      const t = last.text.trimEnd()
      out.pop()
      if (t) out.push(schema.text(t, last.marks))
    } else break
  }
  return Fragment.fromArray(out).content.slice()
}
