// @ts-check
// הכנת הטיוטה בחלקים קצרים, כדי שההקלדה לא תיעצר בחיבור גדול. התוצאה זהה ל־JSON.stringify(serializeTab(tab, state), null, indent).
import { newId } from '../../util.js'
import { slimJSON } from '../../doc/lateattrs.js'
import { serializeTab } from '../storage.js'
import { slicer, stringifySlices } from './slices.js'

// indent – כמו בקובץ ‎.ktav, שנכתב בשורות (JSON.stringify עם רווח אחד). מעברי שורה שבטקסט עצמו כתובים כ־\\n
const text = (node, indent, depth) => {
  const json = JSON.stringify(slimJSON(node.toJSON()), null, indent)
  return indent ? json.replaceAll('\n', '\n' + ' '.repeat(depth)) : json
}

/** הגדרות החיבור משתנות במקומן, ולכן הן נלקחות מיד; הטקסט שבמצב העורך קבוע, ואפשר לעבור עליו לאט. גם לקובץ המקור של Word
 * אפשר: רק מתווספים בו אובייקטים, והרשימות שלו מועתקות כאן
 * @param {any} tab @param {any} state @param {0 | 1} [indent] @returns {Promise<string>} */
export function tabJSONLater(tab, state, indent = 0) {
  const mark = newId('doc-'),
    wordMark = newId('word-'),
    data = serializeTab(tab, state, mark),
    /** @type {any} */
    word = !indent && data.wordPkg && { ...data.wordPkg }
  if (word) {
    for (const key in word)
      if (word[key] && typeof word[key] === 'object' && !Array.isArray(word[key])) word[key] = { ...word[key] }
    data.wordPkg = wordMark
  }
  const [before, after] = cut(JSON.stringify(data, null, indent), '"doc":', mark),
    [middle, end] = word ? cut(after, '"wordPkg":', wordMark) : [after, '']
  return slices([before, middle, end], state.doc, word, indent)
}

/** הטקסט שלפני הסימון ושאחריו @param {string} json @param {string} field @param {string} mark */
function cut(json, field, mark) {
  const quoted = JSON.stringify(mark),
    at = json.indexOf(quoted, json.indexOf(field))
  return [json.slice(0, at), json.slice(at + quoted.length)]
}

async function slices([before, middle, end], doc, word, indent) {
  const rest = slicer(),
    [open, between, close] = indent ? [',\n  "content": [\n   ', ',\n   ', '\n  ]\n }'] : [',"content":[', ',', ']}'],
    empty = text(doc.copy(), indent, 1),
    parts = [before, doc.childCount ? empty.replace(/\s*}$/, '') : empty]
  if (doc.childCount) await rest(true)
  for (let i = 0; i < doc.childCount; i++) {
    parts.push(i ? between : open, text(doc.child(i), indent, 3))
    const wait = rest()
    if (wait) await wait
  }
  if (doc.childCount) parts.push(close)
  parts.push(middle)
  if (word) await stringifySlices(word, parts, rest)
  parts.push(end)
  await rest(true)
  const json = parts.join('')
  await rest(true) // גם מי שמקבל את הטקסט עובר על כולו
  return json
}
