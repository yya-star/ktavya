// @ts-check
// כיתוב ממוספר לתמונה, לצורה, לתרשים ולטבלה (doc/captions.js), והרשימה שנבנית מהכיתובים. החלון – ui/dialogs/caption.js.
import { NodeSelection, TextSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { settleFields } from '../doc/autofields.js'
import { capBody, capHead, countCaptions, fullCaption, isCaptionPara, isNumbered } from '../doc/captions.js'
import { schema } from '../doc/schema.js'
import { REF_ICONS } from '../ui/reficons.js'
import { newId } from '../util.js'
import { V, def } from './registry.js'
import { canWrite, commit } from './transaction.js'

/** @typedef {{ kind: 'image' | 'block' | 'text' | 'caption', pos: number, node: any, table: boolean }} Place
 * image – הכיתוב הוא חלק מהתמונה; block – פסקה לפני הבלוק או אחריו; text – פסקה אחרי הפסקה; caption – כיתוב קיים */
/** @typedef {{ label: string, body: string, above: boolean, fmt: string, chap: boolean }} CaptionValues */

/** למה יתווסף הכיתוב, או איזה כיתוב עורכים @returns {Place | null} */
export function captionPlace() {
  const view = V()
  if (!canWrite(view) || view !== docState.view) return null
  const { selection } = view.state,
    { $from } = selection
  if (selection instanceof NodeSelection && selection.node.type === schema.nodes.image) {
    // במסמך Word הכיתוב הוא תמיד פסקה, כדי שהתמונה המקורית לא תיכתב מחדש
    const own = !docState.meta.word || !!selection.node.attrs.cap
    return { kind: own ? 'image' : 'block', pos: selection.from, node: selection.node, table: false }
  }
  if (selection instanceof NodeSelection && selection.node.type === schema.nodes.table)
    return { kind: 'block', pos: selection.from, node: selection.node, table: true }
  for (let d = $from.depth; d > 0; d--) {
    const node = $from.node(d)
    if (isCaptionPara(node)) return { kind: 'caption', pos: $from.before(d), node, table: false }
    if (node.type === schema.nodes.table) return { kind: 'block', pos: $from.before(d), node, table: true }
  }
  if (!$from.depth) return null
  return { kind: 'text', pos: $from.before(1), node: $from.node(1), table: false }
}

/** הכיתוב כמו שהוא עכשיו @param {Place} place @returns {CaptionValues | null} */
export function currentCaption({ kind, node }) {
  if (kind === 'image') {
    const { cap, caption } = node.attrs
    if (!isNumbered(node.attrs)) return null
    return { ...cap, body: capBody(caption.slice(capHead(cap).length)) }
  }
  const seq = kind === 'caption' && node.children.find(c => c.type.name === 'seq')
  return seq ? { ...seq.attrs, above: !!node.attrs.keepNext, body: '' } : null
}

/** איך כתובים הכיתובים האחרים באותה תווית, כדי שהבא יהיה כמותם @param {string} label @returns {CaptionValues | null} */
export function usualCaption(label) {
  const last = countCaptions(docState.view.state.doc, docState.meta)
    .filter(c => c.cap.label === label)
    .at(-1)
  if (!last) return null
  const above = last.node.attrs.cap ? last.node.attrs.cap.above : !!last.host.attrs.keepNext
  return { label, body: '', above, fmt: last.cap.fmt, chap: last.cap.chap }
}

function paraAttrs(above) {
  const { para } = docState.meta.styles,
    own =
      docState.meta.word && Object.keys(para).find(k => /^(caption|כיתוב)/i.test(para[k].word || para[k].name || ''))
  const base = { id: newId(), keepNext: above || null }
  if (own) return { ...base, style: own }
  const size = (para[docState.meta.settings.defaultStyle] || para.body)?.size || 12
  return {
    ...base,
    align: 'center',
    // בקובץ Word גודל הפסקה נשמר רק בסגנון
    size: docState.meta.word ? null : Math.round(size * 1.7) / 2,
    // סגנון הגוף יכול להזיח ולהדגיש מילים ראשונות; בכיתוב לא
    firstIndent: 0,
    lead: 0,
    indent2: false,
    numbered: false
  }
}

/** השינוי בחיבור. הצורה של המספר היא של התווית כולה, כמו ב־Word @param {Place} place @param {CaptionValues} values */
export function captionTr({ kind, pos, node }, { label, body, above, fmt, chap }) {
  const { tr } = docState.view.state,
    cap = { label, fmt, chap, n: '' }
  if (kind === 'image') {
    const full = { ...cap, above }
    tr.setNodeMarkup(pos, null, { ...node.attrs, cap: full, caption: fullCaption(full, body) })
    tr.setSelection(NodeSelection.create(tr.doc, pos))
  } else if (kind === 'caption') {
    let at = 0
    node.forEach((c, off) => {
      if (c.type.name === 'seq') at = off
    })
    tr.replaceWith(pos + 1, pos + 1 + at + 1, [schema.text(label + ' '), schema.nodes.seq.create(cap)])
    tr.setNodeAttribute(pos, 'keepNext', above || null)
  } else {
    const content = [
        schema.text(label + ' '),
        schema.nodes.seq.create(cap),
        ...(body ? [schema.text(': ' + body)] : [])
      ],
      p = schema.nodes.paragraph.create(paraAttrs(above), content),
      at = above ? pos : pos + node.nodeSize
    tr.insert(at, p)
    tr.setSelection(TextSelection.create(tr.doc, at + p.nodeSize - 1))
  }
  for (const c of countCaptions(tr.doc, docState.meta))
    if (c.cap.label === label && (c.cap.fmt !== fmt || c.cap.chap !== chap)) {
      if (c.node.type.name === 'seq') tr.setNodeAttribute(c.pos, 'fmt', fmt).setNodeAttribute(c.pos, 'chap', chap)
      else tr.setNodeAttribute(c.pos, 'cap', { ...c.node.attrs.cap, fmt, chap })
    }
  return settleFields(tr, docState.meta)
}

/** @param {Place} place @param {CaptionValues} values */
export function setCaption(place, values) {
  const view = docState.view
  if (view.state.doc.nodeAt(place.pos) !== place.node) {
    services.toast('החיבור השתנה. פתחו את החלון שוב.')
    return false
  }
  return commit(view, captionTr(place, values).setMeta('closeHistory$', true))
}

def(
  'caption_add',
  'הוספת כיתוב…',
  'הפניות',
  () => {
    if (!captionPlace()) {
      services.toast('סמנו תמונה, או הציבו את הסמן בטבלה או בגוף החיבור.')
      return false
    }
    import('../ui/dialogs/caption.js').then(m => m.captionDialog())
    return true
  },
  {
    icon: REF_ICONS.caption,
    short: 'הוספת כיתוב',
    desc: 'איור 1, טבלה 2: כיתוב עם מספר שמתעדכן לבד, לתמונה מסומנת או לטבלה שבה הסמן'
  }
)
def(
  'figures_toc',
  'רשימת איורים וטבלאות…',
  'הפניות',
  () => {
    if (V() !== docState.view) {
      services.toast('הרשימה נוספת בגוף החיבור.')
      return false
    }
    import('../ui/dialogs/toc.js').then(m => m.figuresDialog())
    return true
  },
  {
    icon: REF_ICONS.figures,
    short: 'רשימת איורים',
    desc: 'רשימה של כל הכיתובים הממוספרים עם מספרי עמודים. מתעדכנת לבד'
  }
)
