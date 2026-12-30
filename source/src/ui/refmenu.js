// @ts-check
// לחיצה ימנית על מה שהתוכנה ממלאת: תוכן עניינים, רשימת איורים, מפתח, רשימת מקורות, הפניה, ציטוט ומספר של כיתוב.
import { schema } from '../doc/schema.js'
import { isDocField, isField } from '../doc/fieldids.js'
import { fieldText } from '../doc/plaintext.js'
import { goTarget, openField } from '../editor/xref.js'
import { removeBlock, updateRefs } from '../commands/toc.js'

const FIELDS = '.xref,.cite,.capno,.ixe'
const BLOCKS = '.toc,.ixblock,.bibl'
const NAMES = { toc: 'תוכן העניינים', index_block: 'המפתח', bib_block: 'רשימת המקורות' }

/** הצומת שמצויר ב־el @param {import('prosemirror-view').EditorView} view @param {Element} el */
function nodeOf(view, el) {
  /** @type {{ pos: number, node: any } | null} */
  let at = null
  view.state.doc.descendants((node, pos) => {
    if (!at && node.isAtom && view.nodeDOM(pos) === el) at = { pos, node }
    return !at
  })
  return at
}

/** @param {import('prosemirror-view').EditorView} view @param {Element} target @returns {any[] | null} null – הלחיצה לא על רכיב כזה */
export function refMenu(view, target) {
  const el = target.closest(BLOCKS + ',' + FIELDS),
    at = el && view.editable && nodeOf(view, el)
  if (!at) return null
  const { node, pos } = at,
    type = node.type.name
  /** הבלוק לא השתנה מאז שהתפריט נפתח @param {() => any} run */
  const still = run => () => view.state.doc.nodeAt(pos) === node && run()
  if (NAMES[type]) {
    const dialogs = {
        toc: m => (node.attrs.of ? m.figuresDialog({ pos, node }) : m.tocDialog(pos)),
        index_block: m => m.indexDialog(pos)
      },
      name = node.attrs.of ? 'הרשימה' : NAMES[type],
      row = target.closest('.toc-row')?.getAttribute('data-target')
    return [
      row ? { label: 'מעבר למקום הזה', run: () => goTarget(row) } : null,
      {
        label: 'אפשרויות…',
        run: still(() =>
          type === 'bib_block' ? openField(view, node, pos) : import('./dialogs/refs.js').then(dialogs[type])
        )
      },
      { label: 'עדכון ' + name, run: () => updateRefs(name) },
      type === 'bib_block' ? { label: 'ניהול מקורות…', run: sources } : null,
      '-',
      { label: 'הסרת ' + name, run: still(() => removeBlock({ pos, node })) }
    ].filter(Boolean)
  }
  const plain = still(() => {
    const text = fieldText(node)
    view.dispatch(view.state.tr.replaceWith(pos, pos + 1, text ? schema.text(text, node.marks) : []))
  })
  const isPlace = type === 'xref' && !isField(node.attrs.to) && !isDocField(node.attrs.to)
  return [
    {
      label: {
        xref: isPlace ? 'עריכת ההפניה…' : 'עריכת השדה…',
        cite: 'עריכת הציטוט…',
        seq: 'עריכת הכיתוב…',
        index_entry: 'עריכת הערך…'
      }[type],
      run: still(() => openField(view, node, pos))
    },
    isPlace && node.attrs.to ? { label: 'מעבר ליעד', run: () => goTarget(node.attrs.to) } : null,
    type === 'cite' ? { label: 'ניהול מקורות…', run: sources } : null,
    '-',
    type === 'index_entry'
      ? { label: 'הסרת הסימון', run: still(() => view.dispatch(view.state.tr.delete(pos, pos + 1))) }
      : { label: 'הפיכה לטקסט רגיל', run: plain }
  ].filter(Boolean)
}
const sources = () => import('./dialogs/sources.js').then(m => m.sourcesDialog())
