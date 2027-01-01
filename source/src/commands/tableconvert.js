// @ts-check
// המרה בין טקסט לטבלה: פסקאות שמופרדות בטאב, בפסיק או בתו אחר הופכות לתאים, וטבלה חוזרת לפסקאות.
// העיצוב שבתוך השורה, הביאורים והקישורים עוברים כמו שהם.
import { Fragment } from 'prosemirror-model'
import { TextSelection } from 'prosemirror-state'
import { newId } from '../util.js'
import { fold, spelled } from '../doc/flatfold.js'
import { paragraphLook } from '../doc/tablegrid.js'
import { stop } from '../ui/dialogs/actionForm.js'
import { textToTableDialog, tableToTextDialog } from '../ui/dialogs/tableconvert.js'
import { TABLE_ICONS } from '../ui/shell/ribbon/tableicons.js'
import { V, def } from './registry.js'
import { inTable } from './tablecontext.js'
import { tableNode } from './tableinsert.js'
import { blockChange } from '../editor/track/marks.js'
import { recording } from '../editor/track/dispatch.js'
import { finalBlocks } from '../editor/track/resolve.js'
import { canWrite, commit, stillSelected } from './transaction.js'

/** הפסקה, חתוכה בכל מופע של separator, פסקה לכל תא. החלק הראשון שומר על המזהה שלה @returns {any[]} */
function pieces(paragraph, separator) {
  const out = [Fragment.empty]
  const add = node => out.push(/** @type {any} */ (out.pop()).append(Fragment.from(node)))
  paragraph.forEach(child => {
    if (!child.isText || !separator) return add(child)
    child.text.split(separator).forEach((text, i) => {
      if (i) out.push(Fragment.empty)
      if (text) add(child.type.schema.text(text, child.marks))
    })
  })
  const { paragraph: type } = paragraph.type.schema.nodes,
    look = paragraph.type === type ? paragraphLook(paragraph) : {}
  return out.map((content, i) => type.create({ ...look, id: i ? newId() : paragraph.attrs.id }, trimmed(content)))
}
// הרווחים שליד המפריד אינם חלק מהתוכן
function trimmed(content) {
  const { firstChild: first, lastChild: last } = content
  const from = first?.isText ? /^ */.exec(first.text)[0].length : 0,
    to = content.size - (last?.isText ? / *$/.exec(last.text)[0].length : 0)
  return content.cut(Math.min(from, to), to)
}

// הטקסט של הפסקה עצמה, בלי הטקסט של הביאורים שבה
const ownText = paragraph => paragraph.content.content.map(n => (n.isText ? n.text : ' ')).join('')
const occurrences = (paragraph, separator) => ownText(paragraph).split(separator).length - 1
/** המפריד שנראה בטקסט: טאב, או תו שמופיע אותו מספר פעמים בכל הפסקאות; אחרת כל פסקה היא תא */
function detect(paragraphs) {
  if (paragraphs.some(p => occurrences(p, '\t'))) return '\t'
  const even = mark => {
    const counts = paragraphs.map(p => occurrences(p, mark))
    return counts[0] > 0 && counts.every(n => n === counts[0])
  }
  return [',', ';', '|'].find(even) || ''
}

/** השורות של הטבלה. separator ריק – כל פסקה היא תא */
function tableRows(paragraphs, separator, columns) {
  const cells = paragraphs.map(p => pieces(p, separator)),
    lines = separator ? cells : [cells.flat()]
  return lines.flatMap(line =>
    Array.from({ length: Math.ceil(line.length / columns) }, (_, r) =>
      Array.from({ length: columns }, (_, c) => line.slice(r * columns + c, r * columns + c + 1))
    )
  )
}

// כשהמעקב פועל ממירים את הנוסח הסופי: מה שכבר נמחק נשאר מחוק, ולא חוזר עם ההמרה
const standing = nodes => (recording() ? finalBlocks(nodes) : nodes)

/** הפסקאות שנבחרו, והמקום של כולן; null – יש ביניהן משהו שאינו טקסט */
function chosenText(state) {
  const { $from, $to } = state.selection
  if (!$from.depth || !$to.depth) return null
  const from = $from.before(1),
    to = $to.after(1),
    found = []
  let plain = true
  state.doc.nodesBetween(from, to, node => {
    if (recording() && !node.isTextblock && blockChange(node, 'del')) return false
    if (node.isTextblock) found.push(node)
    else if (node.type.name === 'table' || node.isAtom) plain = false
    return plain && !node.isTextblock
  })
  const paragraphs = standing(found)
  return plain && paragraphs.some(p => p.content.size) ? { from, to, paragraphs } : null
}

function textToTable() {
  const v = V()
  if (!canWrite(v)) return false
  const { state } = v,
    chosen = chosenText(state)
  if (!chosen) return stop('יש לסמן פסקאות של טקסט, בלי תמונות וטבלאות.')
  const { from, to, paragraphs } = chosen
  textToTableDialog(
    {
      separator: detect(paragraphs),
      columnsOf: separator => (separator ? Math.max(...paragraphs.map(p => occurrences(p, separator))) + 1 : 1),
      rowsOf: (separator, columns) => tableRows(paragraphs, separator, columns).length
    },
    ({ separator, columns, fit }) => {
      if (!stillSelected(v, state)) return stop('הבחירה השתנתה. יש לסמן את הטקסט מחדש.')
      const rows = tableRows(paragraphs, separator, columns)
      if (rows.length > 500) return stop('הטבלה גדולה מדי. אפשר להמיר עד 500 שורות בבת אחת.')
      const table = tableNode(state.schema, rows, { fit })
      const tr = state.tr.replaceWith(from, to, [
        table,
        ...(to === state.doc.content.size ? [state.schema.nodes.paragraph.create({ id: newId() })] : [])
      ])
      tr.setSelection(TextSelection.create(tr.doc, from + 4))
      return commit(v, tr)
    }
  )
  return true
}

// בשורה שיש בה כמה תאים המספר של פריט נעשה טקסט
const written = paragraph => (paragraph.attrs.li ? spelled(paragraph) : paragraph)

/** הפסקאות של הטבלה. separator ריק – כל פסקה נשארת לעצמה, ואחרת כל שורה היא פסקה אחת */
function tableText(table, separator) {
  const out = []
  const { schema } = table.type
  table.forEach(row => {
    /** @type {any} */
    let line = null
    row.forEach(cell =>
      cell.forEach((paragraph, _, i) => {
        if (line && !i && separator)
          line = line.copy(
            line.content.append(Fragment.from(schema.text(separator))).append(written(paragraph).content)
          )
        else {
          if (line) out.push(line)
          line = separator ? written(paragraph) : paragraph
        }
      })
    )
    if (line) out.push(line)
  })
  return fold(out)
}

const tableToText = inTable((v, { node, pos }) => {
  const { state } = v,
    [table] = standing([node])
  if (!table) return stop('הטבלה כבר סומנה כמחוקה.')
  tableToTextDialog(separator => {
    if (!stillSelected(v, state)) return stop('הבחירה השתנתה. יש להציב את הסמן בטבלה מחדש.')
    const lines = tableText(table, separator),
      tr = state.tr.replaceWith(pos, pos + node.nodeSize, lines),
      end = pos + lines.reduce((sum, p) => sum + p.nodeSize, 0)
    tr.setSelection(TextSelection.create(tr.doc, pos + 1, end - 1))
    return commit(v, tr)
  })
  return true
})

def('text_to_table', 'המרת טקסט לטבלה…', 'הוספה', textToTable, {
  icon: TABLE_ICONS.fromText,
  desc: 'פסקאות שמופרדות בטאב, בפסיק או בתו אחר הופכות לתאי טבלה'
})
def('table_to_text', 'טבלה: המרה לטקסט…', 'טבלה', tableToText, {
  icon: TABLE_ICONS.toText,
  short: 'המרה לטקסט',
  desc: 'כל שורה בטבלה הופכת לפסקה, עם מפריד בין התאים'
})
