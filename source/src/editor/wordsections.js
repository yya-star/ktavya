// @ts-check
// סוף מקטע במסמך Word בזמן הכתיבה, כמו ב־Word: ב־Enter הוא עובר לפסקה החדשה, וכשמוחקים את סוף הפסקה שלו (Delete בסופה,
// Backspace בתחילת הבאה, או מחיקה של טקסט מסומן) המקטע מתחבר לבא אחריו ומקבל את המאפיינים שלו.
// כשסימני העיצוב מוצגים, רואים בסוף הפסקה איזה מקטע מתחיל אחריה.
import { Plugin } from 'prosemirror-state'
import { ReplaceStep } from 'prosemirror-transform'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { docState } from '../ctx/doc.js'
import { recording } from './track/dispatch.js'
import { SECTION_EDIT, fileSections, sectionValue, sectionsOf } from '../word/wordmode/sectionList.js'
import { startOf } from '../word/wordmode/sections.js'

const NAMES = {
  nextPage: 'העמוד הבא',
  continuous: 'רציף',
  evenPage: 'עמוד זוגי',
  oddPage: 'עמוד אי־זוגי',
  nextColumn: 'הטור הבא'
}

/** הקלדה ומחיקה בתוך פסקה לא נוגעות בסופים של פסקאות @param {import('prosemirror-state').Transaction} tr */
const inParagraph = tr =>
  tr.steps.every((step, i) => {
    if (!(step instanceof ReplaceStep)) return !step.getMap().ranges.length
    const { from, to, slice } = step,
      $from = tr.docs[i].resolve(from)
    return (
      $from.parent.isTextblock &&
      to <= $from.end() &&
      !slice.openStart &&
      !slice.openEnd &&
      (!slice.content.firstChild || slice.content.firstChild.isInline)
    )
  })

/** לאן עבר סוף הפסקה: מקום בתוך הפסקה שהוא סוגר עכשיו. gone – הוא נמחק; whole – הפסקה כולה הוחלפה
 * @param {readonly import('prosemirror-state').Transaction[]} trs @param {number} start @param {number} end */
function follow(trs, start, end) {
  let gone = false,
    whole = false
  /** @type {{ at: number, size: number, inside: number } | null} מה שנמחק, והמקום של הסוף בתוכו */
  let lost = null
  for (const tr of trs)
    for (const map of tr.mapping.maps) {
      map.forEach((from, to, newFrom, newTo) => {
        if (from > end || to <= end) return
        // שינוי מאפיינים מחליף רק את הסימן של סוף הפסקה
        if (to - from === 1 && newTo - newFrom === 1) return
        gone = true
        whole ||= from <= start
        lost = { at: from, size: to - from, inside: end - from }
      })
      start = map.map(start, 1)
      end = map.map(end, 1)
      if (!lost) continue
      // בעקוב אחר שינויים מה שנמחק חוזר באותה עסקה, כשהוא מסומן
      const { at, size, inside } = lost
      let back = -1
      map.forEach((from, to, newFrom, newTo) => {
        if (from === to && from === at && newTo - newFrom === size) back = newFrom
      })
      if (back >= 0) {
        end = back + inside
        gone = whole = false
        lost = null
      } else lost = { at: map.map(at, -1), size, inside }
    }
  return { end, gone, whole }
}

export const wordSectionsPlugin = new Plugin({
  appendTransaction(trs, old, state) {
    const pkg = docState.meta?.word && docState.tab?.wordPkg
    if (!pkg || trs.some(tr => tr.getMeta('history$') || tr.getMeta(SECTION_EDIT))) return null
    const changed = trs.filter(tr => tr.docChanged)
    if (!changed.length || changed.every(inParagraph)) return null
    const before = sectionsOf(old.doc, pkg, docState.meta).slice(0, -1)
    if (!before.length) return null

    /** @type {Map<number, string>} המקום של הפסקה ← המקטע שהיא סוגרת */
    const wanted = new Map(),
      ids = new Set(before.map(s => s.node?.attrs.id)),
      stay = new Map(),
      /** פסקאות שסוף של מקטע נמחק בתוכן */
      merged = new Set()
    for (const s of before) {
      const { end, gone, whole } = follow(changed, s.pos, s.pos + /** @type {any} */ (s.node).nodeSize - 1)
      const $end = state.doc.resolve(end)
      if (whole || (gone && recording()) || !s.node?.isTextblock) stay.set(s.node?.attrs.id, sectionValue(s))
      if (gone && $end.depth) merged.add($end.before(1))
      if (!gone && s.node?.isTextblock) {
        if ($end.depth === 1 && $end.parent.isTextblock) wanted.set($end.before(), sectionValue(s))
        else stay.set(s.node.attrs.id, sectionValue(s))
      }
    }
    // פסקה שהועברה למקום אחר בשלמותה שומרת על הסוף שלה
    if (stay.size)
      state.doc.forEach((node, pos) => {
        const value = stay.get(node.attrs.id)
        if (value && !wanted.has(pos)) wanted.set(pos, value)
      })

    const now = new Map(
        sectionsOf(state.doc, pkg, docState.meta)
          .slice(0, -1)
          .map(s => [s.pos, s])
      ),
      tr = state.tr
    for (const [pos, value] of wanted) {
      const is = now.get(pos)
      if ((!is || sectionValue(is) !== value) && 'sect' in (state.doc.nodeAt(pos)?.attrs || {}))
        tr.setNodeAttribute(pos, 'sect', value)
    }
    // מי שהסוף עבר ממנו או נמחק בו, ומי שקיבל עותק של המאפיינים
    for (const [pos, { node }] of now)
      if (!wanted.has(pos) && node && 'sect' in node.attrs && (ids.has(node.attrs.id) || node.attrs.sect))
        tr.setNodeAttribute(pos, 'sect', fileSections(pkg).has(node.attrs.id) ? '' : null)
    // בשמירה הפסקה המחוברת נכתבת מכל הפסקאות שהיו בה, ולכן כתוב בה במפורש שאין בה סוף מקטע
    for (const pos of merged) {
      const node = tr.doc.nodeAt(pos)
      if (!wanted.has(pos) && node?.isTextblock && node.attrs.sect !== '') tr.setNodeAttribute(pos, 'sect', '')
    }
    return tr.docChanged ? tr : null
  },
  props: {
    decorations(state) {
      const pkg = docState.meta?.word && docState.tab?.wordPkg
      if (!pkg) return null
      const list = sectionsOf(state.doc, pkg, docState.meta)
      if (list.length < 2) return null
      const marks = list.slice(0, -1).map((s, i) =>
        Decoration.node(s.pos, s.to, {
          class: 'section-end',
          'data-section': `מעבר מקטע (${NAMES[startOf(list[i + 1].xml)] || NAMES.nextPage})`
        })
      )
      return DecorationSet.create(state.doc, marks)
    }
  }
})
