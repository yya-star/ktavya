// רשימות: הפקודות, והחזית שממנה הגלריות והחלונות פועלים – אותו ממשק לחיבור רושם (editor/listedit.js), לתא של טבלה
// ולביאור (editor/flatedit.js) ולמסמך Word (word/wordlistedit.js). תבניות: doc/listformat.js
import { liftListItem, sinkListItem } from 'prosemirror-schema-list'
import { schema } from '../doc/schema.js'
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { listAt } from '../doc/listlabels.js'
import { LEVELS, MULTILEVEL, fromWord, kindLevel, shiftLevel } from '../doc/listformat.js'
import { AUTO_BULLET, applyList, unlist } from '../editor/listedit.js'
import { continueList, currentItem, setIndent, setValue } from '../editor/listvalue.js'
import { applied, flatLines } from '../editor/flatedit.js'
import { applyRows, continueRows, currentRow, indentRows, levelRows, unlistRows, valueRows } from '../doc/flatrows.js'
import { cleanItem, isBullet, specAt } from '../doc/flatlist.js'
import {
  wordApplyList,
  wordContinueList,
  wordCurrent,
  wordSetIndent,
  wordSetValue,
  wordUnlist
} from '../word/wordlistedit.js'
import { effNum, wordLevel, wordRestart, wordToggleList } from '../word/wordlists.js'
import { V, def, run } from './registry.js'
import { canWrite, commit } from './transaction.js'

const inWord = () => !!docState.meta?.word
export const inList = state => !!listAt(state.selection.$from)

/** התבליט או המספור של הפסקה שבמקום הזה: fmt והרמה, או null מחוץ לרשימה */
export function listAround($pos) {
  if (inWord()) {
    const e = $pos.parent.isTextblock ? effNum($pos.parent) : null
    return e && { fmt: e.lv[e.ilvl]?.fmt, level: e.ilvl }
  }
  const flat = cleanItem($pos.parent.attrs.li)
  if (flat) return { fmt: specAt(flat).fmt, level: flat.level }
  const at = listAt($pos)
  return at && { fmt: at.spec.fmt, level: at.depth }
}
/** התבליט או המספור במקום הכתיבה, גם כשהוא בתוך ביאור */
export function listNow() {
  if (!docState.activeInner) return listAround(docState.view.state.selection.$from)
  const li = flatHere()?.find(line => line.on)?.li
  return li ? { fmt: specAt(li).fmt, level: li.level } : null
}
/** האם אפשר לעבוד כאן עם רשימות. בהערה של מסמך Word אין רשימות, ולכן מוצגת הודעה */
export function listsHere() {
  if (docState.activeInner && inWord()) {
    services.toast('בתוך ביאור אין רשימות. אפשר להקליד את המספר או את התבליט בתחילת השורה.')
    return false
  }
  return canWrite(V())
}
/** טרנזקציה, הודעה על מה שלא התאפשר, או תוצאה של פעולת Word */
function finish(result) {
  if (typeof result === 'string') {
    services.toast(result)
    return false
  }
  if (!result || result === true) return !!result
  return commit(V(), result)
}
/** השורות שהבחירה בהן, כשהיא בתא של טבלה או בביאור; null – במקום אחר */
const flatHere = () => (inWord() || !docState.view ? null : flatLines(V().state))
const caret = () => V().state.selection.empty
/** פעולה אחת, לפי המקום: מסמך Word, תא או ביאור (הפריטים החדשים של השורות), או גוף החיבור
 * @param {{ word: () => any, flat: (lines: any[]) => any, body: (state: any) => any }} ways */
function act({ word, flat, body }) {
  if (!listsHere()) return false
  if (inWord()) return finish(word())
  const lines = flatHere(),
    { state } = V()
  return finish(lines ? applied(state.tr, lines, flat(lines)) : body(state))
}

// ---------- מה שהגלריות והחלונות מפעילים ----------
/** @param {import('../editor/listedit.js').ListFormat} format @param {{ toggle?: boolean }} [opts] */
export const applyFormat = (format, opts) =>
  act({
    word: () => wordApplyList(format, opts),
    flat: lines => applyRows(lines, format, { ...opts, caret: caret() }),
    body: state => applyList(state, format, opts)
  })
export const removeList = () => act({ word: wordUnlist, flat: lines => unlistRows(lines), body: unlist })
export const setListValue = n =>
  act({ word: () => wordSetValue(n), flat: lines => valueRows(lines, n), body: state => setValue(state, n) })
export const continueNumbering = () => act({ word: wordContinueList, flat: continueRows, body: continueList })
export const setListIndent = change =>
  act({
    word: () => wordSetIndent(change),
    flat: lines => indentRows(lines, change, caret()),
    body: state => setIndent(state, change)
  })
const changeLevel = (by, body) => () => {
  if (inWord()) return wordLevel(by)
  const lines = flatHere()
  return lines ? canWrite(V()) && finish(applied(V().state.tr, lines, levelRows(lines, by))) : run(body)()
}

/** הרשימה שהסמן בה: הרמה, התבנית שלה (spec) וכל הרמות (levels); null – מחוץ לרשימה.
 * @returns {{ level: number, spec: any, levels: any[], label: string, value: number,
 *   counts: number[], ind: { start: number, hang: number },
 *   ruled: boolean } | null} ruled – יש לרשימה תבנית לכל רמה */
export function currentList() {
  if (!docState.view || (docState.activeInner && inWord())) return null
  const flat = flatHere()
  if (flat) return currentFlat(currentRow(flat))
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
    levels = ruled
      ? MULTILEVEL[1].levels.map((l, i) => governor.levels[i] || l)
      : simpleLevels(shiftLevel(spec, -level))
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
/** הרמות של רשימה פשוטה: הרמה הראשונה שלה, ואחריה רמות מוכנות */
const simpleLevels = spec => MULTILEVEL[1].levels.map((l, i) => (i ? l : spec))
/** @param {ReturnType<typeof currentRow>} now */
function currentFlat(now) {
  if (!now) return null
  const { li, ruled, n, counts, label, ind } = now,
    level = ruled ? li.level : 0,
    levels = ruled
      ? Array.from({ length: LEVELS }, (_, l) => specAt(li, l))
      : simpleLevels(shiftLevel(now.spec, -li.level))
  return { level, spec: levels[level], levels, label, value: n, counts: ruled ? counts : [n], ind, ruled }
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
    return allBullets() ? removeList() : applyFormat({ spec: AUTO_BULLET })
  },
  { key: 'Mod-Shift-8', icon: '•≡' }
)
function allBullets() {
  const lines = flatHere()
  if (lines) return lines.every(l => !l.on || (l.li && isBullet(l.li)))
  const { doc, selection } = docState.view.state,
    { from, to } = selection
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
    // בפריט הראשון הפקודה מחליפה בין השניים; באמצע הרשימה – התחלה מחדש מכאן
    const flat = flatHere(),
      row = flat && currentRow(flat),
      at = flat ? null : currentItem(docState.view.state)
    if (!row && !at) return setListValue(1)
    const again = row ? !row.opens : !!at.index || at.node.attrs.cont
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
def('list_sink', 'הורדת רמה ברשימה', 'רשימות', changeLevel(1, sinkListItem(schema.nodes.list_item)), {
  icon: '→•'
})
def('list_lift', 'העלאת רמה ברשימה', 'רשימות', changeLevel(-1, liftListItem(schema.nodes.list_item)), {
  icon: '•←'
})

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
