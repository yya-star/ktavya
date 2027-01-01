// @ts-check
// סוג הערות חדש במסמך Word: סגנון לטקסט ההערה וסגנון לציון, בשמות שרושם מזהה בקריאה (notesystems.js)
import { strToU8 } from 'fflate'
import { X } from '../../io/export/xmlesc.js'
import { usableSystems } from '../../doc/notetypes.js'
import { addKinds, shownName } from './notesystems.js'

const COLORS = ['#1d5e8c', '#7a4b12', '#2e7d32', '#70418a', '#a23b2a']

/** שם שכבר קיים מחזיר את הסוג הקיים, כי בקריאה סגנונות באותו שם הם סוג אחד. פסיק ב־Word מפריד בין שמות של סגנון
 * @param {any} meta @param {string} text @param {string} [color] @returns {{ system: any, made: boolean }} */
export function newKind(meta, text, color = '') {
  const name = shownName(
      'רושם – ' +
        text
          .replace(/[,;\s]+/g, ' ')
          .trim()
          .slice(0, 80)
    ),
    found = usableSystems(meta).find(s => s.name === name)
  if (found || !name) return { system: found, made: false }
  const kinds = meta.systems.filter(s => s.word),
    own = Math.random().toString(36).slice(2, 8).padEnd(6, '0')
  let n = kinds.length + 1
  while (meta.systems.some(s => s.id === 'f' + n)) n++
  const id = 'f' + n
  addKinds(meta, [
    {
      id,
      name,
      color: color || COLORS[kinds.length % COLORS.length],
      text: 'KtavyaNote_' + own,
      mark: 'KtavyaRef_' + own,
      own
    }
  ])
  const system = meta.systems.find(s => s.id === id)
  system.word.made = true
  return { system, made: true }
}

/** הסגנונות של הסוג; להערות השוליים הרגילות – אלה של Word @param {any} meta @param {string} id @param {any} pkg
 * @returns {{ text: string, mark: string }} */
export const kindStyles = (meta, id, pkg) =>
  meta.systems.find(s => s.id === id)?.word || { text: pkg.footText || '', mark: pkg.footRef || '' }

/** הסגנונות של הסוגים שנוספו נכתבים ל־styles.xml
 * @param {{ files: Record<string, Uint8Array>, text: (name: string) => string | null, meta: any, pkg: any }} o */
export function patchKindStyles({ files, text, meta, pkg }) {
  const xml = text('word/styles.xml'),
    made = meta.systems.filter(s => s.word?.made && !xml?.includes(`w:styleId="${s.word.text}"`))
  if (!xml || !made.length) return
  const based = id => (id ? `<w:basedOn w:val="${X(id)}"/>` : ''),
    style = (type, id, name, rest) =>
      `<w:style w:type="${type}" w:customStyle="1" w:styleId="${id}"><w:name w:val="${X(name)}"/>${rest}</w:style>`
  const add = made.map(({ name, color, word }) => {
    const full = 'רושם – ' + name
    return (
      style(
        'paragraph',
        word.text,
        full,
        based(pkg.footText) +
          '<w:qFormat/>' +
          (pkg.footText ? '' : '<w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr>')
      ) +
      style(
        'character',
        word.mark,
        full + ' – ציון',
        based(pkg.footRef) +
          `<w:rPr><w:color w:val="${color.slice(1).toUpperCase()}"/>${pkg.footRef ? '' : '<w:vertAlign w:val="superscript"/>'}</w:rPr>`
      )
    )
  })
  files['word/styles.xml'] = strToU8(xml.replace('</w:styles>', add.join('') + '</w:styles>'))
}
