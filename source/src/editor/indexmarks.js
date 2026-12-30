// @ts-check
// סימון ערכים למפתח העניינים: במקום הסמן, או בכל ההופעות של מילה בחיבור (גם בביאורים), כמו Mark All ב־Word.
import { docState } from '../ctx/doc.js'
import { schema } from '../doc/schema.js'

const LETTER = /[\p{L}\p{M}\p{N}]/u
/** ההופעה הראשונה של המילה בכל פסקה ובכל ביאור: המקום שאחריה. פסקה שהערך כבר מסומן בה – לא
 * @param {import('prosemirror-model').Node} doc @param {string} word @param {any} attrs */
export function occurrences(doc, word, attrs) {
  const out = []
  doc.descendants((node, pos) => {
    if (!node.inlineContent) return true
    let text = '',
      marked = false
    node.forEach(c => {
      if (c.type.name === 'index_entry') marked ||= c.attrs.term === attrs.term && c.attrs.sub === attrs.sub
      // רכיב שאינו טקסט תופס בדיוק את המקום שלו, כדי שהמיקומים יתאימו
      text += c.isText ? c.text : '\ufffc'.repeat(c.nodeSize)
    })
    if (marked) return true
    for (let i = text.indexOf(word); i >= 0; i = text.indexOf(word, i + 1)) {
      const before = text[i - 1] || '',
        after = text[i + word.length] || ''
      if (LETTER.test(before) || LETTER.test(after)) continue
      out.push(pos + 1 + i + word.length)
      break
    }
    return true
  })
  return out
}

/** @param {string} word @param {any} attrs @returns {number} כמה סומנו */
export function markAll(word, attrs) {
  const view = docState.view,
    places = word ? occurrences(view.state.doc, word, attrs) : []
  if (!places.length) return 0
  const { tr } = view.state
  for (const pos of places) tr.insert(tr.mapping.map(pos), schema.nodes.index_entry.create(attrs))
  view.dispatch(tr)
  return places.length
}

/** אחרי הבחירה, בעורך שהסמן בו @param {any} attrs */
export function markHere(attrs) {
  const view = docState.activeView()
  view.dispatch(view.state.tr.insert(view.state.selection.to, schema.nodes.index_entry.create(attrs)).scrollIntoView())
}
