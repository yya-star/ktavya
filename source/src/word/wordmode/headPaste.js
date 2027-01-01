// @ts-check
// הדבקה בכותרת של מסמך Word (ui/dialogs/wordheads.js). כותרת ב־Word אינה יכולה להחזיק הערות שוליים והערות מגיה, ומה שבא
// מגוף המסמך, כמו סגנון או אובייקט, מוגדר בקבצים אחרים. לכן נכנסות פסקאות עם העיצוב שלהן, קישורים ותמונות, וכל השאר טקסט
import { Fragment, Slice } from 'prosemirror-model'
import { isPageField } from '../../doc/pagefield.js'
import { schema } from '../../doc/schema.js'
import { newId } from '../../util.js'

const MARKS = new Set(
    'bold italic underline strike sup sub raise letterspace caps color highlight font size scale link'.split(' ')
  ),
  LINK = /^(https?|mailto|tel|file):/i,
  PICTURE = /^data:image\//

/** @param {Slice} slice @param {{ objects?: Record<string, string> }} pkg הכותרת עצמה: אובייקט שלה חוזר כמו שהיה
 * @returns {{ slice: Slice, left: string[] }} left – מה שלא נכנס */
export function headSlice(slice, pkg) {
  const left = new Set(),
    /** @type {import('prosemirror-model').Node[]} */
    blocks = []
  /** @param {import('prosemirror-model').Node} node @returns {import('prosemirror-model').Node[]} */
  const inline = node => {
    const marks = node.marks.filter(m => {
        if (m.type.name === 'comment') left.add('הערות מגיה')
        return MARKS.has(m.type.name) && (m.type.name !== 'link' || LINK.test(m.attrs.href || ''))
      }),
      { name } = node.type
    if (node.isText || name === 'hard_break') return [node.mark(marks)]
    if (name === 'note') left.add('הערות שוליים')
    else if (name === 'xref' && isPageField(node.attrs.to)) return [node.mark(marks)]
    else if (name === 'inline_image' && PICTURE.test(node.attrs.src)) return [node.mark([])]
    else if (name === 'word_object' && Object.hasOwn(pkg.objects || {}, node.attrs.key)) return [node.mark([])]
    else if (name === 'inline_image' || name === 'word_object') left.add('אובייקטים')
    else {
      const text = node.attrs.cache || node.attrs.text || node.textContent
      if (text) return [schema.text(String(text), marks)]
    }
    return []
  }
  /** @param {Fragment} content */
  const walk = content => {
    /** @type {import('prosemirror-model').Node[]} */
    let line = []
    const flush = () => {
      if (line.length) blocks.push(schema.nodes.paragraph.create({ id: newId() }, line))
      line = []
    }
    content.forEach(node => {
      if (node.isInline) return void line.push(...inline(node))
      flush()
      if (node.isTextblock)
        blocks.push(
          schema.nodes.paragraph.create({ id: newId(), align: node.attrs.align || null }, node.children.flatMap(inline))
        )
      else if (node.type.name === 'image') {
        if (PICTURE.test(node.attrs.src)) blocks.push(node.type.create({ ...node.attrs, id: newId(), tc: null }))
        else left.add('אובייקטים')
      } else {
        if (node.type.name === 'table') left.add('מבנה של טבלה')
        walk(node.content)
      }
    })
    flush()
  }
  walk(slice.content)
  return {
    slice: new Slice(Fragment.from(blocks), blocks[0]?.isTextblock ? 1 : 0, blocks.at(-1)?.isTextblock ? 1 : 0),
    left: [...left]
  }
}
