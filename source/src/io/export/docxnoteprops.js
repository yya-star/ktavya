// @ts-check
// המספור של הערות השוליים והערות הסוף ב־Word (w:footnotePr, w:endnotePr), בכתיבה ובקריאה: צורת המספר, המספר הראשון
// והתחלה מחדש בכל מקטע. התחלה מחדש בכל כותרת אין ב־Word (docxwarn.js).
import { setStart, startOf } from '../../doc/notenumbers.js'

/** @type {Array<[string, string]>} צורת המספר ברושם וב־Word; הראשונה מכל סוג היא זו שנקראת */
const FORMATS = [
  ['num', 'decimal'],
  ['heb', 'hebrew1'],
  ['alpha', 'lowerLetter'],
  ['alpha-up', 'upperLetter'],
  ['roman', 'lowerRoman'],
  ['roman-up', 'upperRoman'],
  ['signs', 'chicago']
]
const formatOf = markFmt =>
  /heb/.test(markFmt || '') ? 'hebrew1' : FORMATS.find(f => f[0] === markFmt)?.[1] || 'decimal'

/** @param {any} sys */
const props = sys =>
  `<w:numFmt w:val="${formatOf(sys?.markFmt)}"/>` +
  (startOf(sys) > 1 ? `<w:numStart w:val="${startOf(sys)}"/>` : '') +
  (sys?.reset === 'section' ? '<w:numRestart w:val="eachSect"/>' : '')

/** @param {any} foot @param {any} end המערכות שנכתבות כהערות שוליים וכהערות סיום */
export const notePropsXml = (foot, end) =>
  `<w:footnotePr>${props(foot)}</w:footnotePr><w:endnotePr>${props(end)}</w:endnotePr>`

/** מה ש־Word קבע למקטע האחרון @param {Element | undefined} sect @param {(n: any, name: string) => any} child
 * @param {(n: any, name: string) => string | null} attr */
export function readNoteProps(sect, child, attr) {
  const read = name => {
    const at = child(sect, name),
      value = key => attr(child(at, key), 'val')
    return (
      at && { format: value('numFmt'), start: +(value('numStart') || 1), section: value('numRestart') === 'eachSect' }
    )
  }
  return { foot: read('footnotePr'), end: read('endnotePr') }
}

/** מחיל על המערכות רק מה שבאמת שונה ממה שהן היו כותבות @param {any[]} systems @param {ReturnType<typeof readNoteProps>} found */
export function applyNoteProps(systems, found) {
  for (const role of /** @type {const} */ (['foot', 'end'])) {
    const sys = systems.find(s => s.role === role),
      p = found?.[role]
    if (!sys || !p) continue
    const known = FORMATS.find(f => f[1] === p.format)
    if (known && formatOf(sys.markFmt) !== p.format) sys.markFmt = sys.labelFmt = known[0]
    if (p.start !== startOf(sys)) setStart(sys, p.start)
    if (p.section !== (sys.reset === 'section')) sys.reset = p.section ? 'section' : 'none'
  }
}
