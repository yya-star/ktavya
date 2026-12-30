// @ts-check
// מה שנמחק חוזר למסמך כשהוא מסומן כמחוק. הוספה של אותו מחבר שנמחקת נעלמת באמת, כמו ב־Word.
import { Fragment, Slice } from 'prosemirror-model'
import { newId } from '../../util.js'
import { changeOf, isWhole, setChange } from './marks.js'
import { mergeEnds, retouch } from './join.js'

/** הוספה של המחבר עצמו, שלא נמחקה בידי אחר */
const isOwn = (node, stamp) => changeOf(node, 'ins')?.author === stamp.author && !changeOf(node, 'del')

function deletedInline(node, stamp) {
  if (isOwn(node, stamp)) return null
  return changeOf(node, 'del') ? node : node.mark(node.type.schema.marks.del.create(stamp).addToSet(node.marks))
}

/** @param {Slice} slice @param {import('./marks.js').Stamp} stamp
 * @returns {Slice | null} null – טבלה או בלוק שנחתכו באמצע */
export function deletedSlice(slice, stamp) {
  let broken = false
  // left / right – הצומת פתוח בצד הזה: ההתחלה או הסוף שלו נשארו במסמך
  const walk = (fragment, left, right) => {
    const out = []
    fragment.forEach((node, _offset, i) => {
      const openLeft = i === 0 && left > 0,
        openRight = i === fragment.childCount - 1 && right > 0,
        inner = () => walk(node.content, openLeft ? left - 1 : 0, openRight ? right - 1 : 0)
      if (node.isInline) {
        // קטע מתוך ביאור: הביאור עצמו נשאר
        const next = openLeft || openRight ? node.copy(inner()) : deletedInline(node, stamp)
        if (next) out.push(next)
      } else if (isWhole(node)) {
        if (openLeft || openRight) broken = true
        if (!isOwn(node, stamp))
          out.push(node.attrs.tc?.del ? node : retouch(node, setChange(node.attrs.tc, 'del', stamp)))
      } else if (node.isTextblock) {
        const made = node.copy(inner())
        if (openRight || node.attrs.tc?.del) out.push(made)
        // סוף הפסקה הוא הוספה של המחבר עצמו, ולא נשאר ממנה דבר
        else if (isOwn(node, stamp) && !made.content.size && !openLeft) return
        else out.push(retouch(made, setChange(node.attrs.tc, 'del', stamp)))
      } else {
        let content = inner()
        // הפסקה הראשונה של הפריט נעלמה, והרשימה שבתוכו נשארה: פריט מתחיל בפסקה, ולכן היא נשארת ריקה ומחוקה
        if (!openLeft && !node.type.contentMatch.matchFragment(content)) {
          const first = node.firstChild
          content = content.addToStart(
            first.type.create({ ...first.attrs, tc: setChange(first.attrs.tc, 'del', stamp) })
          )
        }
        // פריט או רשימה שכל מה שהיה בהם נעלם
        if (content.size || openLeft || openRight) out.push(node.copy(content))
      }
    })
    // סוף פסקה שהוא הוספה של המחבר עצמו נעלם, והפסקה מתחברת לבאה
    return Fragment.from(
      mergeEnds(out, node => node.attrs.tc?.del === stamp && node.attrs.tc.ins?.author === stamp.author)
    )
  }
  const content = walk(slice.content, slice.openStart, slice.openEnd)
  return broken ? null : new Slice(content, slice.openStart, slice.openEnd)
}

/** מזהים חדשים למה שנמצא גם במקום אחר במסמך: טקסט שהוזז נשאר עם הביאורים, העוגנים והקישורים שלו, והעותק המחוק נפרד
 * @param {Slice} slice @param {Set<string>} taken */
export function freshIds(slice, taken) {
  /** @type {Map<string, string>} */
  const ids = new Map()
  slice.content.descendants(node => {
    const { id } = node.attrs
    if (id && taken.has(id)) ids.set(id, newId(node.type.name === 'note' ? 'n' : 'b'))
  })
  if (!ids.size) return slice
  const walk = node => {
    const marks = node.marks.map(m =>
      m.type.name === 'anchor' && ids.has(m.attrs.nid) ? m.type.create({ nid: ids.get(m.attrs.nid) }) : m
    )
    if (node.isText) return node.mark(marks)
    const attrs = ids.has(node.attrs.id) ? { ...node.attrs, id: ids.get(node.attrs.id) } : node.attrs
    return node.type.create(attrs, node.content.content.map(walk), marks)
  }
  return new Slice(Fragment.from(slice.content.content.map(walk)), slice.openStart, slice.openEnd)
}
