// @ts-check
// המספור של הערות השוליים והערות הסוף ב־Word (w:footnotePr, w:endnotePr), בכתיבה ובקריאה: צורת המספר, המספר הראשון
// והתחלה מחדש בכל מקטע. התחלה מחדש בכל כותרת אין ב־Word (docxwarn.js).
import { setStart, startOf, wordKind } from '../../doc/notenumbers.js'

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
/** צורות המספר שיש ב־Word, למסמך Word פתוח */
export const WORD_FORMATS = FORMATS.map(([id]) => id)
/** @param {string} markFmt */
export const wordFormat = markFmt =>
  /heb/.test(markFmt || '') ? 'hebrew1' : FORMATS.find(f => f[0] === markFmt)?.[1] || 'decimal'

/** @param {any} sys */
const props = sys =>
  `<w:numFmt w:val="${wordFormat(sys?.markFmt)}"/>` +
  (startOf(sys) > 1 ? `<w:numStart w:val="${startOf(sys)}"/>` : '') +
  (sys?.reset === 'section' ? '<w:numRestart w:val="eachSect"/>' : '')

/** ב־Word מספור אחד לכל הערות השוליים: של הסוג "הערות שוליים", וכשאין בו הערות – של הסוג הראשון שיש בו
 * @param {any[]} systems הסוגים שנכתבים יחד @param {string} role @param {(id: string) => boolean} [used] */
export const numberedBy = (systems, role, used = () => false) => {
  const own = systems.find(s => s.role === role)
  return own && used(own.id) ? own : systems.find(s => used(s.id)) || own || systems[0]
}

/** @param {any} foot @param {any} end המערכות שנכתבות כהערות שוליים וכהערות סיום */
export const notePropsXml = (foot, end) =>
  `<w:footnotePr>${props(foot)}</w:footnotePr><w:endnotePr>${props(end)}</w:endnotePr>`

/** מה ש־Word קבע למקטע האחרון. במסמך Word פתוח (settings) גם הגדרות המסמך, ומה שלא נקבע – כמו ב־Word
 * @param {Element | undefined} sect @param {(n: any, name: string) => any} child
 * @param {(n: any, name: string) => string | null} attr @param {Element | null} [settings] */
export function readNoteProps(sect, child, attr, settings = null) {
  const read = (name, format, pos) => {
    const at = child(sect, name),
      all = settings && child(settings, name),
      value = key => attr(child(at, key), 'val') || (all && attr(child(all, key), 'val')) || ''
    if (!at && !settings) return null
    const restart = value('numRestart')
    return {
      implied: !value('numFmt'), // ברירת המחדל של Word, ולא בחירה של הכותב
      ...{ format: value('numFmt') || (settings ? format : ''), start: +(value('numStart') || 1) },
      ...{ section: restart === 'eachSect', restart, pos: value('pos') || pos }
    }
  }
  return { foot: read('footnotePr', 'decimal', 'pageBottom'), end: read('endnotePr', 'lowerRoman', 'docEnd') }
}

/** מחיל על המערכות רק מה שבאמת שונה ממה שהן היו כותבות
 * @param {any} meta @param {ReturnType<typeof readNoteProps>} found @param {Record<string, number>} [counts] הערות בכל סוג */
export function applyNoteProps(meta, found, counts = {}) {
  for (const role of /** @type {const} */ (['foot', 'end'])) {
    const sys = numberedBy(
        meta.systems.filter(s => wordKind(meta, s) === role + 'note'),
        role,
        id => !!counts[id]
      ),
      p = found?.[role]
    if (!sys || !p) continue
    const known = FORMATS.find(f => f[1] === p.format)
    if (known && wordFormat(sys.markFmt) !== p.format) sys.markFmt = sys.labelFmt = known[0]
    if (p.start !== startOf(sys)) setStart(sys, p.start)
    if (p.section !== (sys.reset === 'section')) sys.reset = p.section ? 'section' : 'none'
  }
}
