// @ts-check
// תוכן של מסמך Word במבנה של חיבור רושם: ריווח השורות, תמונות ואובייקטים. משמש להמרה (io/fileops/open.js) ולעותק של
// תצוגת העימוד (copy.js), כדי שבשניהם אותו מסמך ייראה אותו דבר
import { EditorState } from 'prosemirror-state'
import { schema } from '../../doc/schema.js'
import { placedAttrs } from '../../doc/placelook.js'
import { wordToLh } from '../../doc/spacing.js'
import { ImageFigure } from '../../editor/figure.js'
import { blankMark, OBJECTS } from '../../doc/objectmark.js'
import { newId } from '../../util.js'
import { wordPicture } from '../wordpicture.js'
import { foldCapNodes } from '../dropcap.js'
import { dropFileLook } from '../wordmode/noteLook.js'

/** המידות הטבעיות של התמונות, שבלעדיהן אי אפשר לחשב את המתיחה שלהן @param {import('prosemirror-model').Node} doc */
export async function loadPictures(doc) {
  const pictures = new Set()
  doc.descendants(n => {
    if (n.type.name === 'word_object' && n.attrs.src && !ImageFigure.sizes.has(n.attrs.src)) pictures.add(n.attrs.src)
  })
  await Promise.all([...pictures].map(ImageFigure.natSize))
}

// טבלה ששמורה כאובייקט – בחיבור רושם אין לה מקור לחזור אליו, והטקסט שלה נעשה פסקאות
function splitTableObjects(tr, partId) {
  const found = []
  tr.doc.descendants((n, pos) => {
    if (n.isTextblock && n.children.some(c => c.attrs.grid)) found.push([pos, n])
  })
  for (const [pos, n] of found.reverse()) {
    const rows = [[]]
    n.forEach(c => {
      if (!c.attrs.grid) return rows.at(-1).push(c)
      for (const line of c.attrs.label.split('\n')) if (line.trim()) rows.push([schema.text(line)])
      rows.push([])
    })
    const filled = rows.filter(row => row.length)
    const paragraphs = (filled.length ? filled : [[]]).map((row, i) =>
      n.type.create({ ...n.attrs, id: partId(n.attrs.id, i) }, row)
    )
    tr.replaceWith(pos, pos + n.nodeSize, paragraphs)
  }
}

/**
 * @param {import('prosemirror-model').Node} doc
 * @param {Record<string, string> | undefined} objects ה־XML של האובייקטים (wordPkg.objects)
 * @param {(id: string, part: number) => string} [partId] המזהה של כל פסקה שנוצרת מטבלה ששמורה כאובייקט
 * @param {boolean} [blank] ציון של ציור שאין לו תצוגה לא נראה (בעמודים). בהמרה לחיבור הוא נשאר, כי הציור עצמו לא עובר
 * @param {Record<string, any[]>} [notes] הרשומות של ההערות (wordPkg.notes)
 * @returns {import('prosemirror-model').Node}
 */
export function convertContent(doc, objects, partId = () => newId(), blank = false, notes = {}) {
  const { tr } = EditorState.create({ doc })
  doc.descendants((n, pos) => {
    // ריווח השורות של הפסקה עובר מהמכפיל של Word למכפיל של רושם (doc/spacing.js)
    if (n.attrs.lineHeight) tr.setNodeAttribute(tr.mapping.map(pos), 'lineHeight', wordToLh(n.attrs.lineHeight))
    if (n.type.name === 'note') dropFileLook(tr, n, tr.mapping.map(pos), notes[n.attrs.id])
    if (n.attrs.col) tr.setNodeAttribute(tr.mapping.map(pos), 'col', null)
    if (n.attrs.drawn) tr.setNodeAttribute(tr.mapping.map(pos), 'drawn', null)
    if (n.attrs.sect != null) tr.setNodeAttribute(tr.mapping.map(pos), 'sect', null)
    // הריווח והצבעים של סגנון טבלה שבא עם הקובץ הם תצוגה של מסמך Word
    if (n.attrs.face) tr.setNodeAttribute(tr.mapping.map(pos), 'face', null)
    // הגלישה שנקבעה לתמונה במסמך Word נעשית העטיפה שלה
    if (n.type.name === 'image' && n.attrs.place)
      tr.setNodeMarkup(tr.mapping.map(pos), null, { ...placedAttrs(n.attrs), place: null })
    if (n.type.name === 'inline_image' && n.attrs.place) tr.setNodeAttribute(tr.mapping.map(pos), 'place', null)
    if (n.attrs.gaps) tr.setNodeAttribute(tr.mapping.map(pos), 'gaps', null)
    if (blank && n.isText)
      for (const m of (n.text || '').matchAll(OBJECTS)) {
        const at = tr.mapping.map(pos + m.index)
        tr.replaceWith(at, at + m[0].length, schema.text(blankMark(m[0])))
      }
    if (n.type.name === 'word_object' && !n.attrs.grid) {
      const at = tr.mapping.map(pos),
        label = n.attrs.label || 'תמונה'
      if (n.attrs.src) {
        // התמונה נשארת במקומה בשורה או בתא, בגודל ובמראה שהיו לה
        const { src, w } = n.attrs,
          picture = wordPicture(n, { floating: true, objects }) || { src, w: w || 60, alt: label }
        tr.replaceWith(at, at + n.nodeSize, schema.nodes.inline_image.create(picture))
      } else tr.replaceWith(at, at + n.nodeSize, schema.text(blank && n.attrs.lost ? blankMark(label) : label))
    }
  })
  splitTableObjects(tr, partId)
  foldCapNodes(tr)
  return tr.doc
}
