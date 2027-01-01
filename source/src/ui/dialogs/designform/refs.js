// @ts-check
// הלשונית "תוכן ומפתח" של טופס העיצוב המשותף. תוכן העניינים והמפתח הם בלוקים בחיבור עצמו ולא הגדרה, ולכן כל שינוי כאן
// הוא עריכה של המסמך: צעד אחד בביטול. המראה שלהם נקבע בחלונות שלהם, ולא משתנה כשמעבירים אותם
import { docState } from '../../../ctx/doc.js'
import { settleFields } from '../../../doc/autofields.js'
import { schema } from '../../../doc/schema.js'
import { newId } from '../../../util.js'

const TRACKED = 'כשמעקב השינויים פועל, מוסיפים ומוחקים את תוכן העניינים ואת המפתח בחיבור עצמו, בלשונית "הפניות"'

/** @typedef {{ node: import('prosemirror-model').Node, pos: number, index: number }} Found */

/** @param {any} meta */
export function refsTab(meta) {
  const view = docState.view,
    opened = view.state.doc
  /** הבלוקים שברמת החיבור @param {(node: import('prosemirror-model').Node) => boolean} test @returns {Found | null} */
  const find = test => {
    /** @type {Found | null} */
    let found = null
    view.state.doc.forEach((node, pos, index) => {
      if (!found && test(node)) found = { node, pos, index }
    })
    return found
  }
  const toc = () => find(n => n.type.name === 'toc' && !n.attrs.of),
    index = () => find(n => n.type.name === 'index_block')

  /** כמה בלוקים עומדים לפני "תחילת החיבור": דף שער, ומעבר העמוד שאחריו @param {import('prosemirror-model').Node} doc */
  const opening = doc => {
    if (doc.firstChild?.type.name !== 'title_page') return 0
    return doc.childCount > 1 && doc.child(1).type.name === 'page_break' ? 2 : 1
  }
  const place = () => {
    const at = toc()
    if (!at) return ''
    const { doc } = view.state
    if (at.index === opening(doc)) return 'start'
    // אחריו רק המפתח ופסקאות ריקות
    for (let i = at.index + 1; i < doc.childCount; i++) {
      const n = doc.child(i)
      if (n.type.name !== 'index_block' && (!n.isTextblock || n.content.size)) return 'here'
    }
    return 'end'
  }

  /** @param {import('prosemirror-state').Transaction} tr */
  const run = tr => view.dispatch(settleFields(tr, meta))
  /** בסוף החיבור, ואחריו פסקה, כדי שיהיה איפה להמשיך לכתוב
   * @param {import('prosemirror-state').Transaction} tr @param {import('prosemirror-model').Node} node */
  const append = (tr, node) => {
    const last = tr.doc.lastChild,
      end = tr.doc.content.size
    if (last?.isTextblock && !last.content.size) return tr.insert(end - last.nodeSize, node)
    return tr.insert(end, [node, schema.nodes.paragraph.create({ id: newId() })])
  }
  /** @type {Record<string, (x: any) => void>} */
  const write = {
    toc(x) {
      const at = toc(),
        { tr } = view.state
      if (x === place()) return
      if (at) tr.delete(at.pos, at.pos + at.node.nodeSize)
      if (x) {
        const node = at?.node || schema.nodes.toc.create({ id: newId() })
        if (x === 'end') append(tr, node)
        else {
          let pos = 0
          for (let i = 0; i < opening(tr.doc); i++) pos += tr.doc.child(i).nodeSize
          tr.insert(pos, node)
        }
      }
      run(tr)
    },
    tocDepth(x) {
      const at = toc()
      if (at) run(view.state.tr.setNodeAttribute(at.pos, 'depth', x))
    },
    index(x) {
      const at = index(),
        { tr } = view.state
      if (x && !at) run(append(tr, schema.nodes.index_block.create({ id: newId() })))
      if (!x && at) run(tr.delete(at.pos, at.pos + at.node.nodeSize))
    }
  }

  const marked = new Set()
  opened.descendants(node => {
    if (node.type.name === 'index_entry') marked.add(node.attrs.term)
  })
  return {
    marked,
    get values() {
      return { toc: place(), tocDepth: toc()?.node.attrs.depth ?? 2, index: !!index(), sources: false }
    },
    /** @param {Record<string, any>} values */
    assign(values) {
      for (const [k, x] of Object.entries(values)) if (Object.hasOwn(write, k)) write[k](x)
    },
    /** מחזיר את המסמך למה שהיה כשהחלון נפתח, בצעד אחד */
    restore() {
      const { doc, tr } = view.state,
        from = doc.content.findDiffStart(opened.content)
      if (from == null) return
      let { a, b } = /** @type {{ a: number, b: number }} */ (doc.content.findDiffEnd(opened.content))
      // כשאותו תוכן חוזר פעמיים ברצף, הסוף נמצא לפני ההתחלה
      const over = from - Math.min(a, b)
      if (over > 0) [a, b] = [a + over, b + over]
      view.dispatch(tr.replace(from, a, opened.slice(from, b)))
    },
    get parts() {
      return {
        indexHint: 'כדי שיהיה מפתח עניינים, מסמנים קודם את הערכים שלו בטקסט, בלשונית "הפניות".',
        hidden: ['sources'],
        /** @param {string} k */
        locked: k => ((k === 'toc' || k === 'index') && meta.settings.track ? TRACKED : '')
      }
    }
  }
}
