// @ts-check
// הכנת הטיוטה בחלקים קצרים, כדי שההקלדה לא תיעצר בחיבור גדול. התוצאה זהה ל־JSON.stringify(serializeTab(tab, state), null, indent).
import { newId } from '../../util.js'
import { slimJSON } from '../../doc/lateattrs.js'
import { serializeTab } from '../storage.js'

const SLICE_MS = 8

// indent – כמו בקובץ ‎.ktav, שנכתב בשורות (JSON.stringify עם רווח אחד). מעברי שורה שבטקסט עצמו כתובים כ־\\n
const text = (node, indent, depth) => {
  const json = JSON.stringify(slimJSON(node.toJSON()), null, indent)
  return indent ? json.replaceAll('\n', '\n' + ' '.repeat(depth)) : json
}

// חלון מוסתר מקבל זמן לעתים רחוקות, ואין בו הקלדה לעצור: שם ממשיכים ברצף
const breathe = () =>
  document.hidden
    ? null
    : new Promise(resolve => {
        const done = () => {
          document.removeEventListener('visibilitychange', done)
          resolve(null)
        }
        document.addEventListener('visibilitychange', done)
        requestIdleCallback(done, { timeout: 100 })
      })

/** הגדרות החיבור משתנות במקומן, ולכן הן נלקחות מיד; הטקסט שבמצב העורך קבוע, ואפשר לעבור עליו לאט
 * @param {any} tab @param {any} state @param {0 | 1} [indent] @returns {Promise<string>} */
export function tabJSONLater(tab, state, indent = 0) {
  const mark = newId('doc-'),
    doc = state.doc,
    shell = JSON.stringify(serializeTab(tab, state, mark), null, indent)
  return slices(shell, JSON.stringify(mark), doc, indent)
}

async function slices(shell, mark, doc, indent) {
  const at = shell.indexOf(mark, shell.indexOf('"doc":')),
    before = shell.slice(0, at),
    after = shell.slice(at + mark.length)
  if (!doc.childCount) return before + text(doc, indent, 1) + after
  const parts = []
  await breathe()
  let start = performance.now()
  for (let i = 0; i < doc.childCount; i++) {
    parts.push(text(doc.child(i), indent, 3))
    if (performance.now() - start < SLICE_MS) continue
    await breathe()
    start = performance.now()
  }
  const [open, between, close] = indent
      ? [',\n  "content": [\n   ', ',\n   ', '\n  ]\n }']
      : [',"content":[', ',', ']}'],
    empty = text(doc.copy(), indent, 1).replace(/\s*}$/, '')
  return before + empty + open + parts.join(between) + close + after
}
