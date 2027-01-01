// @ts-check
// תוכן העניינים: מראה מוכן, עדכון, הסרה, והרמה שבה פסקה מופיעה בו. החלון – ui/dialogs/toc.js; הרשומות – doc/tocentries.js.
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { schema } from '../doc/schema.js'
import { lookAttrs } from '../doc/toclook.js'
import { tocLevel } from '../doc/outlinelevel.js'
import { findBlock } from '../editor/refblocks.js'
import { refreshXrefs } from '../editor/xref.js'
import { REF_ICONS } from '../ui/reficons.js'
import { newId } from '../util.js'
import { insertBlock } from './breaks.js'
import { V, def } from './registry.js'
import { canWrite, commit } from './transaction.js'
import { hasWordToc, insertWordToc, removeWordToc, updateWordToc } from './wordtoc.js'

const GROUP = 'הפניות'
const existing = () => findBlock('toc', a => !a.of)

/** מהגלריה: תוכן העניינים הקיים מקבל את המראה; כשאין – נוסף אחד במקום הסמן @param {string} id */
export function applyTocLook(id) {
  const view = docState.view
  if (!canWrite(view)) return false
  const at = existing()
  if (!at) return insertBlock(schema.nodes.toc.create({ id: newId(), ...lookAttrs(id) }))
  return commit(view, view.state.tr.setNodeMarkup(at.pos, null, { ...at.node.attrs, ...lookAttrs(id) }))
}

/** מוחק בלוק שהתוכנה ממלאת @param {{ pos: number, node: any } | null} at */
export function removeBlock(at) {
  const view = docState.view
  if (!at || !canWrite(view)) return false
  const tr = view.state.tr.delete(at.pos, at.pos + at.node.nodeSize)
  return commit(view, tr)
}

/** מספרים והפניות מתעדכנים לבד; זה מעדכן מיד @param {string} what */
export function updateRefs(what) {
  refreshXrefs()
  services.pageWrite?.schedule()
  services.pv?.schedule('doc')
  services.toast(what + ' מעודכן. הוא מתעדכן לבד בכל שינוי.')
  return true
}

/** תוכן העניינים החדש או הקיים @param {() => boolean} book בחיבור של רושם */
export const addToc = book => (docState.meta.word ? (insertWordToc(), true) : book())

const need = (run, word) => () => {
  if (docState.meta.word) {
    if (hasWordToc()) return (word(), true)
  } else if (existing()) return run()
  services.toast('אין בחיבור תוכן עניינים.')
  return false
}
def(
  'toc_update',
  'עדכון תוכן העניינים',
  GROUP,
  need(() => updateRefs('תוכן העניינים'), updateWordToc),
  {
    icon: REF_ICONS.update,
    short: 'עדכון',
    desc: 'תוכן העניינים וההפניות מתעדכנים לבד; כאן – מיד'
  }
)
def(
  'toc_remove',
  'הסרת תוכן העניינים',
  GROUP,
  need(() => removeBlock(existing()), removeWordToc),
  {
    icon: REF_ICONS.remove,
    short: 'הסרה'
  }
)

// ---------- הוספת טקסט לתוכן ----------
/** הפסקאות והכותרות שבבחירה, בגוף החיבור עצמו (מה שבתוך טבלה או רשימה לא נכנס לתוכן) */
function chosen() {
  const view = V()
  if (!canWrite(view) || view !== docState.view) return []
  const { doc, selection } = view.state,
    out = []
  doc.nodesBetween(selection.from, selection.to, (node, pos, parent) => {
    if (parent === doc && node.isTextblock) out.push({ node, pos })
    return false
  })
  return out
}
/** @param {number} level 0 – לא מופיע */
const setLevel = level => () => {
  const list = chosen(),
    view = docState.view
  if (!list.length) {
    services.toast('הציבו את הסמן בפסקה בגוף החיבור.')
    return false
  }
  const { tr } = view.state,
    heads = list.filter(x => x.node.type.name === 'heading')
  if (level && heads.length && docState.meta.word) services.toast('בקובץ Word הרמה של כותרת נקבעת בסגנון שלה.')
  for (const { node, pos } of list) {
    if (node.type.name === 'paragraph') tr.setNodeAttribute(pos, 'outline', level || null)
    else if (level && !docState.meta.word) tr.setNodeAttribute(pos, 'level', level)
  }
  if (!level && heads.length) services.toast('כותרת מופיעה תמיד בתוכן העניינים. כדי להוציא אותה הפכו אותה לטקסט רגיל.')
  return tr.docChanged ? commit(view, tr) : level > 0
}
for (const level of [0, 1, 2, 3, 4])
  def(
    'toc_level_' + level,
    level ? 'בתוכן העניינים: רמה ' + level : 'לא להציג בתוכן העניינים',
    GROUP,
    setLevel(level),
    {
      icon: level ? `<b>${level}</b>` : '–',
      short: level ? 'רמה ' + level : 'לא להציג בתוכן',
      desc: level ? 'הפסקה נראית כמו שהיא, ומופיעה בתוכן העניינים ברמה ' + level : '',
      active: () => {
        const list = chosen()
        return !!list.length && list.every(x => tocLevel(x.node) === level)
      }
    }
  )
