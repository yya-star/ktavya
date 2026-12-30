// רשימות: הפקודות, והחזית שממנה הגלריות והחלונות פועלים – אותו ממשק לחיבור רושם (editor/listedit.js) ולמסמך Word
// (word/wordlistedit.js). תבניות: doc/listformat.js
import { liftListItem, sinkListItem } from 'prosemirror-schema-list'
import { schema } from '../doc/schema.js'
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { listAt } from '../doc/listlabels.js'
import { LEVELS, MULTILEVEL, fromWord, kindLevel, shiftLevel } from '../doc/listformat.js'
import { AUTO_BULLET, applyList, unlist } from '../editor/listedit.js'
import { continueList, currentItem, setIndent, setValue } from '../editor/listvalue.js'
import {
  wordApplyList,
  wordContinueList,
  wordCurrent,
  wordSetIndent,
  wordSetValue,
  wordUnlist
} from '../word/wordlistedit.js'
import { effNum, wordLevel, wordRestart, wordToggleList } from '../word/wordlists.js'
import { def, run } from './registry.js'
import { canWrite, commit } from './transaction.js'

const inWord = () => !!docState.meta?.word
export const inList = state => !!listAt(state.selection.$from)

/** התבליט או המספור של הפסקה שבמקום הזה: fmt והרמה, או null מחוץ לרשימה */
export function listAround($pos) {
  if (inWord()) {
    const e = $pos.parent.isTextblock ? effNum($pos.parent) : null
    return e && { fmt: e.lv[e.ilvl]?.fmt, level: e.ilvl }
  }
  const at = listAt($pos)
  return at && { fmt: at.spec.fmt, level: at.depth }
}
/** האם אפשר לעבוד כאן עם רשימות. בביאור אין רשימות, ולכן מוצגת הודעה */
export function listsHere() {
  if (docState.activeInner) {
    services.toast('בתוך ביאור אין רשימות. אפשר להקליד את המספר או את התבליט בתחילת השורה.')
    return false
  }
  return canWrite(docState.view)
}
/** טרנזקציה, הודעה על מה שלא התאפשר, או תוצאה של פעולת Word */
function finish(result) {
  if (typeof result === 'string') {
    services.toast(result)
    return false
  }
  if (!result || result === true) return !!result
  return commit(docState.view, result)
}

// ---------- מה שהגלריות והחלונות מפעילים ----------
/** @param {import('../editor/listedit.js').ListFormat} format @param {{ toggle?: boolean }} [opts] */
export const applyFormat = (format, opts) =>
  listsHere() && finish(inWord() ? wordApplyList(format, opts) : applyList(docState.view.state, format, opts))
export const removeList = () => listsHere() && finish(inWord() ? wordUnlist() : unlist(docState.view.state))
export const setListValue = n => listsHere() && finish(inWord() ? wordSetValue(n) : setValue(docState.view.state, n))
export const continueNumbering = () =>
  listsHere() && finish(inWord() ? wordContinueList() : continueList(docState.view.state))
export const setListIndent = change =>
  listsHere() && finish(inWord() ? wordSetIndent(change) : setIndent(docState.view.state, change))

/** הרשימה שהסמן בה: הרמה, התבנית שלה (spec) וכל הרמות (levels); null – מחוץ לרשימה.
 * @returns {{ level: number, spec: any, levels: any[], label: string, value: number,
 *   counts: number[], ind: { start: number, hang: number },
 *   ruled: boolean } | null} ruled – יש לרשימה תבנית לכל רמה */
export function currentList() {
  if (docState.activeInner || !docState.view) return null
  if (inWord()) {
    const e = wordCurrent()
    if (!e) return null
    const levels = Array.from({ length: LEVELS }, (_, l) => fromWord(e.lv[l] || kindLevel('decimal', l)))
    if (e.num.starts?.[0] != null) levels[0] = { ...levels[0], start: e.num.starts[0] }
    const { level, label, value, counts } = e
    return { level, spec: levels[level], levels, label, value, counts, ind: e.spec.ind, ruled: true }
  }
  const at = currentItem(docState.view.state)
  if (!at) return null
  const { list, governor, governed, level, spec } = at,
    ruled = governed && governor.levels.length > 1,
    root = ruled && docState.view.state.doc.nodeAt(governor.root),
    // רשימה פשוטה: הרמה הראשונה שלה, ואחריה רמות מוכנות
    levels = MULTILEVEL[1].levels.map((l, i) => (ruled ? governor.levels[i] || l : i ? l : shiftLevel(spec, -level)))
  if (root && !root.attrs.base) levels[0] = { ...levels[0], start: root.attrs.order ?? 1 }
  return {
    level: ruled ? level : 0,
    spec: ruled ? spec : levels[0],
    levels,
    label: at.label,
    value: at.value,
    counts: ruled ? at.counts : [at.value],
    ind: { start: list.at, hang: list.hang },
    ruled
  }
}
/** התבנית שהסמן בה, כתובה לרמה הראשונה – להשוואה מול הגלריה */
export function currentSpec() {
  const list = currentList()
  return list && shiftLevel(list.spec, -list.level)
}

// ---------- הפקודות ----------
const kindCommand = (kind, word) => () => {
  if (!listsHere()) return false
  return inWord() ? wordToggleList(word) : applyFormat({ spec: kindLevel(kind, 0) })
}
def(
  'list_bullet',
  'רשימת תבליטים',
  'רשימות',
  () => {
    if (!listsHere()) return false
    if (inWord()) return wordToggleList('bullet')
    // כל תבליט, גם מהגלריה: לחיצה נוספת מבטלת את הרשימה
    return allBullets(docState.view.state) ? removeList() : applyFormat({ spec: AUTO_BULLET })
  },
  { key: 'Mod-Shift-8', icon: '•≡' }
)
function allBullets({ doc, selection: { from, to } }) {
  let all = true
  doc.nodesBetween(from, to, (node, pos) => {
    if (node.isTextblock) all &&= listAround(doc.resolve(pos + 1))?.fmt === 'bullet'
    return !node.isTextblock
  })
  return all
}
def('list_heb', 'רשימה באותיות עבריות', 'רשימות', kindCommand('heb', 'heb'), { key: 'Mod-Shift-7', icon: 'א.≡' })
def('list_num', 'רשימה ממוספרת', 'רשימות', kindCommand('decimal', 'decimal'), { icon: '1.≡' })
def('list_hebg', 'רשימה א׳ ב׳ ג׳', 'רשימות', kindCommand('heb-g', 'hebg'), { icon: 'א׳≡' })
def('list_alpha', 'מספור באותיות לטיניות', 'רשימות', kindCommand('alpha', 'alpha'), { icon: 'a.' })
def('list_heb_paren', 'מספור עברי עם סוגר', 'רשימות', kindCommand('heb-paren', 'heb-paren'), { icon: 'א)' })
def('list_none', 'ביטול הרשימה', 'רשימות', removeList, {
  icon: '≡',
  desc: 'הפסקאות שנבחרו חוזרות להיות פסקאות רגילות, בלי מספר ובלי תבליט'
})
def(
  'list_restart',
  'התחלת מספור מחדש / המשך רשימה קודמת',
  'רשימות',
  () => {
    if (!listsHere()) return false
    if (inWord()) return wordRestart()
    const at = currentItem(docState.view.state)
    if (!at) return finish(setValue(docState.view.state, 1))
    // בפריט הראשון הפקודה מחליפה בין השניים; באמצע הרשימה – התחלה מחדש מכאן
    const again = !!at.index || at.node.attrs.cont
    if (!(again ? setListValue(1) : continueNumbering())) return false
    services.toast(again ? 'המספור מתחיל מחדש' : 'המספור ממשיך מהרשימה הקודמת')
    return true
  },
  { icon: '↻1' }
)
def('list_from_one', 'התחלה מחדש מ־1', 'רשימות', () => setListValue(1), {
  icon: '1↻',
  desc: 'המספור מתחיל מ־1 בפריט שהסמן בו'
})
def('list_continue', 'המשך המספור הקודם', 'רשימות', continueNumbering, {
  icon: '…2',
  desc: 'הרשימה ממשיכה את המספרים של הרשימה שלפניה'
})
def(
  'list_sink',
  'הורדת רמה ברשימה',
  'רשימות',
  () => (inWord() ? wordLevel(1) : run(sinkListItem(schema.nodes.list_item))()),
  {
    icon: '→•'
  }
)
def(
  'list_lift',
  'העלאת רמה ברשימה',
  'רשימות',
  () => (inWord() ? wordLevel(-1) : run(liftListItem(schema.nodes.list_item))()),
  {
    icon: '•←'
  }
)

// החלונות נטענים כשפותחים אותם
const dialogCommand = open => async () => listsHere() && open(await import('../ui/dialogs/lists.js'))
def(
  'list_bullet_new',
  'הגדרת תבליט חדש…',
  'רשימות',
  dialogCommand(m => m.bulletDialog()),
  {
    icon: '✦',
    desc: 'כל תו כתבליט: מרשימת סמלים או מהמקלדת, בגודל ובצבע שתבחרו'
  }
)
def(
  'list_format_new',
  'הגדרת תבנית מספור חדשה…',
  'רשימות',
  dialogCommand(m => m.numberDialog()),
  {
    icon: '1)',
    desc: 'צורת המספר, מה שכתוב לפניו ואחריו, והיישור שלו'
  }
)
def(
  'list_value',
  'קביעת ערך המספור…',
  'רשימות',
  dialogCommand(m => m.valueDialog()),
  {
    icon: '#',
    desc: 'מאיזה מספר הרשימה מתחילה, או המשך של הרשימה הקודמת'
  }
)
def(
  'list_levels',
  'הגדרת רשימה מרובת רמות…',
  'רשימות',
  async () => listsHere() && (await import('../ui/dialogs/listlevels.js')).levelsDialog(),
  {
    icon: '1.1',
    desc: 'לכל רמה מספור או תבליט משלה, כמו 1, 1.1, 1.1.1'
  }
)
def(
  'list_indents',
  'התאמת הכניסות של הרשימה…',
  'רשימות',
  dialogCommand(m => m.indentDialog()),
  {
    icon: '⇥1',
    desc: 'המקום של המספר, המקום של הטקסט, ומה שביניהם'
  }
)
