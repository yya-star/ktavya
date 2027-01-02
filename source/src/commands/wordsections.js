// @ts-check
// מקטעים במסמך Word פתוח: מעבר מקטע, מספר הטורים ומספור העמודים של המקטע שבו הסמן. הכול נכתב ב־w:sectPr של הקובץ
// (word/wordmode/sectionList.js); מקטע שלא נגעו בו נשאר כמו שהיה.
import { TextSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { editorHooks } from '../ctx/editor.js'
import { services } from '../ctx/services.js'
import { schema } from '../doc/schema.js'
import { carriedAttrs } from '../editor/paracarry.js'
import { recording } from '../editor/track/dispatch.js'
import { SETTLED } from '../editor/track/record.js'
import { newId } from '../util.js'
import { SECTION_EDIT, loadLast, sectionAtPos, sectionValue, sectionsOf } from '../word/wordmode/sectionList.js'
import { columnsOf, numbersOf, withColumns, withNumbers, withStart, withoutChange } from '../word/wordmode/sections.js'
import { splitAt } from './breaks.js'

/** @typedef {import('../word/wordmode/sectionList.js').WordSection} WordSection */

const EMPTY = '<w:sectPr></w:sectPr>'

/** @param {any} [state] */
function now(state = docState.view?.state) {
  const pkg = docState.tab?.wordPkg,
    list = pkg && state ? sectionsOf(state.doc, pkg, docState.meta) : []
  return { list, at: list.length ? sectionAtPos(list, state.selection.from) : -1 }
}
/** המקטע האחרון של טיוטה ישנה נקרא מהקובץ, ואז הפעולה נעשית @param {() => boolean} act */
function whenRead(act) {
  const { tab } = docState
  if (!tab?.wordPkg) return false
  if (tab.wordPkg.sect != null) return act()
  loadLast(tab.wordPkg)
    .then(() => docState.tab === tab && act())
    .catch(e => services.logError?.(e, 'wordsections'))
  return true
}

/** כותב את המאפיינים של מקטע במקום שלו @param {any} tr @param {WordSection} section @param {string} xml */
function write(tr, section, xml) {
  const value = sectionValue({ ...section, xml })
  if (!section.node) docState.meta.word.sect = value
  else tr.setNodeAttribute(tr.mapping.map(section.pos), 'sect', value)
}
/** צעד ביטול אחד, גם כשהמקטע האחרון, ששמור בהגדרות, השתנה @param {any} tr */
function commit(tr) {
  const { meta, tab, view } = docState,
    first = sectionsOf(tr.doc, tab.wordPkg, meta)[0]
  meta.layout.body.columns = columnsOf(first.xml).n
  tr.setMeta(SECTION_EDIT, true).setMeta('closeHistory$', true).setMeta(SETTLED, true)
  if (recording()) services.toast('מקטעים, טורים ומספור עמודים אינם נרשמים כשינוי. אפשר לבטל עם Ctrl+Z.')
  editorHooks.metaChanged({ tr: tr.scrollIntoView() })
  view.focus()
  return true
}
/** שינוי במקטע שבו הסמן @param {(xml: string) => string} change */
const changeHere = change =>
  whenRead(() => {
    const { list, at } = now(),
      section = list[at],
      xml = change(section.xml || EMPTY)
    if (xml === section.xml) return true
    const { tr } = docState.view.state
    write(tr, section, xml)
    return commit(tr)
  })

/** הטורים והמספור של המקטע שבו הסמן, וכמה מקטעים יש במסמך */
export function wordSectionNow() {
  const { list, at } = now(),
    xml = list[at]?.xml || EMPTY
  return { columns: columnsOf(xml), numbers: numbersOf(xml), count: list.length }
}
/** @param {{ n: number, gap?: number, rule?: boolean }} columns */
export function setWordColumns(columns) {
  const was = wordSectionNow().columns,
    same = was.n === columns.n && (columns.gap ?? was.gap) === was.gap && (columns.rule ?? was.rule) === was.rule
  return same || changeHere(xml => withColumns(xml, columns))
}
/** @param {{ fmt?: string, start: number | null }} numbers */
export const setWordNumbers = numbers => changeHere(xml => withNumbers(xml, numbers))

/** מעבר מקטע במקום הסמן: מה שלפניו נשאר במקטע כמו שהיה, וממנו והלאה מקטע חדש באותם מאפיינים
 * @param {'page' | 'continuous' | 'even' | 'odd'} start */
export const insertWordSection = start =>
  whenRead(() => {
    const { state } = docState.view,
      $at = state.selection.$to,
      { list } = now(state),
      section = list[sectionAtPos(list, $at.pos)]
    for (let d = $at.depth; d > 0; d--)
      if ($at.node(d).type.spec.tableRole) {
        services.toast('בתוך טבלה אי אפשר להוסיף מעבר מקטע. אפשר להוסיף אותו לפני הטבלה או אחריה.')
        return false
      }
    const { tr } = state,
      xml = section.xml || EMPTY,
      before = sectionValue({ ...section, xml: withoutChange(xml) }),
      // המספור ממשיך, גם כשהמקטע שחולק התחיל במספר משלו
      after = withStart(withNumbers(xml, { start: null }), start),
      whole =
        $at.depth === 1 &&
        $at.parent.isTextblock &&
        !$at.parent.children.some(c => c.type.name === 'word_object' && c.attrs.grid)
    /** הפסקה שבסוף המקטע הראשון, והפסקה הראשונה בחדש */
    let end, next
    if (whole && !$at.parentOffset) {
      // בתחילת פסקה: הפסקה עצמה עוברת למקטע החדש, ולפניה פסקה ריקה, כמו ב־Word
      end = $at.before()
      tr.insert(end, schema.nodes.paragraph.create({ ...plain($at.parent), id: newId() }))
      next = end + 2
    } else if (whole) {
      end = $at.before()
      if ($at.parentOffset < $at.parent.content.size) splitAt(tr, $at)
      else tr.split($at.pos, 1, [{ type: schema.nodes.paragraph, attrs: plain($at.parent) }])
      next = $at.pos + 1
    } else {
      // אחרי תמונה, רשימה או טבלה: פסקה ריקה שמסיימת את המקטע
      end = $at.depth ? $at.after(1) : $at.pos
      tr.insert(end, schema.nodes.paragraph.create({ id: newId() }))
      next = end + 2
      if (!tr.doc.nodeAt(next)?.isTextblock) tr.insert(next, schema.nodes.paragraph.create({ id: newId() }))
    }
    // הסוף של המקטע שחולק: בפסקה שחולקה הוא עובר לחלק השני
    if (section.node && section.pos === end && whole && $at.parentOffset)
      tr.setNodeAttribute(next, 'sect', sectionValue({ ...section, xml: after }))
    else write(tr, section, after)
    tr.setNodeAttribute(end, 'sect', before)
    tr.setSelection(TextSelection.near(tr.doc.resolve(next + 1)))
    return commit(tr)
  })
/** העיצוב של הפסקה, לפסקה ריקה שלידה. כותרת נשארת כותרת רק במקומה @param {import('prosemirror-model').Node} node */
function plain(node) {
  const attrs = carriedAttrs(node)
  return node.type.name === 'paragraph' ? attrs : { id: attrs.id, dir: attrs.dir, align: attrs.align }
}
