// @ts-check
// הערת שוליים שנעשתה הערת סיום, או להפך, בשמירה של מסמך Word: ההערה עוברת לחלק השני של הקובץ כמו שהיא, עם העיצוב,
// השינויים במעקב, הקישורים והתמונות. מתחלפים רק הסגנונות הרגילים של Word; סגנון אחר של ההערה נשאר שלה.
import { strToU8 } from 'fflate'
import { X } from '../../io/export/xmlesc.js'

/** @typedef {'footnote' | 'endnote'} Kind */
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006/relationships'
const NAMES = { footnote: ['FootnoteText', 'FootnoteReference'], endnote: ['EndnoteText', 'EndnoteReference'] }

const relsPath = (/** @type {Kind} */ kind) => `word/_rels/${kind}s.xml.rels`
const esc = (/** @type {string} */ s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** @param {string} xml @param {Kind} from @param {Kind} to */
const renamed = (xml, from, to) =>
  xml.replace(new RegExp(`(</?w:)${from}(Ref|Reference)?(?=[\\s>/])`, 'g'), (_, open, rest) => open + to + (rest || ''))

export class NoteMover {
  /** @param {{ files: Record<string, Uint8Array>, text: (name: string) => string | null, pkg: any,
   *   noteParts: Record<string, any> }} o */
  constructor({ files, text, pkg, noteParts }) {
    this.files = files
    this.text = text
    this.pkg = pkg
    this.noteParts = noteParts
    /** סגנונות שחסרים בקובץ: [הסוג של הסגנון, מזהה, שם, הסגנון שהוא עותק שלו] @type {Map<string, string[]>} */
    this.styles = new Map()
    /** @type {Record<string, { from: Kind, rels: Map<string, string> }>} */
    this.moved = {}
  }

  /** הסגנונות הרגילים של שני סוגי ההערות @param {Kind} kind */
  regular(kind) {
    const { pkg } = this
    return kind === 'footnote' ? [pkg.footText, pkg.footRef] : [pkg.endText, pkg.endRef]
  }
  /** הסגנון הרגיל בסוג השני. אם הוא חסר בקובץ, הוא נוצר כעותק של הנוכחי, כדי שההערה תיראה אותו דבר
   * @param {Kind} from @param {Kind} to @param {0 | 1} i טקסט, ציון */
  target(from, to, i) {
    const found = this.regular(to)[i]
    if (found) return found
    const id = NAMES[to][i]
    this.styles.set(id, [`${to} ${i ? 'reference' : 'text'}`, this.regular(from)[i]])
    return id
  }

  /** @param {any[]} record מ־W.notes @param {Kind} to
   * @returns {{ run: string, note: string, root: string } | null} הציון וההערה, כבר בשמות של הסוג החדש */
  take(record, to) {
    const [, kind, id] = /<w:(footnote|endnote)Reference\b[^>]*?\bw:id="(-?\d+)"/.exec(record[1]) || [],
      from = /** @type {Kind} */ (kind),
      part = from && from !== to && this.noteParts[from],
      note = part && part.items.get(id)
    if (!note) return null
    let run = renamed(record[1], from, to),
      xml = renamed(note, from, to)
    for (const i of /** @type {const} */ ([0, 1])) {
      const was = this.regular(from)[i]
      if (!was) continue
      const own = new RegExp(`(<w:${i ? 'r' : 'p'}Style w:val=")${esc(X(was))}(?=")`, 'g')
      if (!own.test(run + xml)) continue
      const now = X(this.target(from, to, i))
      run = run.replace(own, (_, open) => open + now)
      xml = xml.replace(own, (_, open) => open + now)
    }
    return { run, note: this.related(xml, from, to), root: this.root(from) }
  }
  /** @param {Kind} kind */
  root(kind) {
    return new RegExp(`<w:${kind}s\\b[^>]*>`).exec(this.noteParts[kind].headX || '')?.[0] || ''
  }

  /** קישורים ותמונות: הקשר שלהם רשום בחלק שההערה יצאה ממנו @param {string} xml @param {Kind} from @param {Kind} to */
  related(xml, from, to) {
    const moved = (this.moved[to] ||= { from, rels: new Map() }),
      all = this.text(relsPath(from)) || '',
      taken = new Set([...(this.text(relsPath(to)) || '').matchAll(/\bId="([^"]+)"/g)].map(m => m[1]))
    return xml.replace(/(\sr:\w+=")([^"]+)(?=")/g, (whole, open, id) => {
      const rel = [...all.matchAll(/<Relationship\b[^>]*>/g)].find(m => m[0].includes(` Id="${id}"`))?.[0]
      if (!rel) return whole
      if (!moved.rels.has(id)) {
        let k = moved.rels.size + 1
        while (taken.has('rIdKtNote' + k)) k++
        moved.rels.set(id, rel.replace(/ Id="[^"]+"/, ` Id="rIdKtNote${k}"`).replace(/([^/])>$/, '$1/>'))
      }
      return open + / Id="([^"]+)"/.exec(/** @type {string} */ (moved.rels.get(id)))?.[1]
    })
  }

  /** אחרי שחלקי ההערות נכתבו: הקשרים, הגדרות הקידומות והסגנונות */
  finish() {
    const { files, text } = this
    for (const [to, { from, rels }] of Object.entries(this.moved)) {
      const kind = /** @type {Kind} */ (to),
        name = `word/${to}s.xml`,
        xml = text(name)
      if (!xml) continue
      files[name] = strToU8(xml.replace(new RegExp(`<w:${to}s\\b[^>]*>`), root => joined(root, this.root(from))))
      if (!rels.size) continue
      const had =
        text(relsPath(kind)) ||
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${PACKAGE}"></Relationships>`
      files[relsPath(kind)] = strToU8(
        had
          .replace(/<Relationships\b([^>]*?)\s*\/>/, '<Relationships$1></Relationships>')
          .replace('</Relationships>', () => [...rels.values()].join('') + '</Relationships>')
      )
    }
    const styles = text('word/styles.xml')
    if (!styles || !this.styles.size) return
    const add = [...this.styles].map(([id, [name, like]]) => copied(styles, like, id, name))
    files['word/styles.xml'] = strToU8(styles.replace('</w:styles>', () => add.join('') + '</w:styles>'))
  }
}

/** הגדרות הקידומות של חלק ההערות שממנו הגיעו הערות, ומה שגרסה ישנה של Word רשאית לדלג עליו
 * @param {string} root @param {string} other */
function joined(root, other) {
  const add = [...other.matchAll(/\s(xmlns:\w+)="[^"]*"/g)].filter(m => !root.includes(` ${m[1]}=`)).map(m => m[0]),
    skip = (/** @type {string} */ xml) => /\smc:Ignorable="([^"]*)"/.exec(xml)?.[1].split(/\s+/).filter(Boolean) || [],
    all = [...new Set([...skip(root), ...skip(other)])]
  return root
    .replace(/\smc:Ignorable="[^"]*"/, '')
    .replace(/>$/, () => add.join('') + (all.length ? ` mc:Ignorable="${all.join(' ')}"` : '') + '>')
}
/** @param {string} styles @param {string} like @param {string} id @param {string} name */
function copied(styles, like, id, name) {
  const own = [...styles.matchAll(/<w:style\b[^>]*>[\s\S]*?<\/w:style>/g)].find(m =>
    /^[^>]*>/.exec(m[0])?.[0].includes(`w:styleId="${X(like)}"`)
  )
  if (!own) return ''
  return own[0]
    .replace(/w:styleId="[^"]*"/, `w:styleId="${id}"`)
    .replace(/<w:name\b[^>]*\/>/, `<w:name w:val="${name}"/>`)
    .replace(/<w:(?:link|aliases|rsid)\b[^>]*\/>/g, '')
}
