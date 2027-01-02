// @ts-check
// במצב Word, אחרי כתיבת גוף המסמך: מספור ההערות לפי הסדר, חלקי ההערות, קשרים, תמונות, רשימות וסגנונות
import { strToU8 } from 'fflate'
import { numberingAdditions, patchNumbering } from '../wordlists.js'
import { THEME, styleLinks } from './docLook.js'
import { patchWordStyles } from './styles.js'
import { putTableStyles } from '../../io/export/docxtablestyle.js'

/** קו הפרדה או קו המשך, ולא הערה של הכותב. רק בתג הפותח: גם בתוך הערה יש w:type (מעבר שורה, רוחב טבלה) */
const isLine = xml => /^<[^>]*\bw:type="(?!normal")/.test(xml)

/**
 * מספור ההערות לפי סדר הופעתן במסמך (יש תוכנות שמתאימות הערות לפי הסדר ולא לפי המזהה)
 * @param {string} body
 * @param {Record<string, any>} noteParts
 */
export function renumberNotes(body, noteParts) {
  for (const kind of ['footnote', 'endnote']) {
    const part = noteParts[kind],
      map = new Map()
    // מזהים של קו ההפרדה וקו ההמשך לא ניתנים להערות: ב־LibreOffice הם 0 ו־1, ו־settings.xml מפנה אליהם
    const items = new Map([...part.items].filter(([, x]) => isLine(x)))
    let k = 0
    const next = () => {
      do k++
      while (items.has(String(k)))
      return String(k)
    }
    for (const m of body.matchAll(new RegExp(`<w:${kind}Reference\\b[^>]*?\\bw:id="(-?\\d+)"`, 'g')))
      if (!map.has(m[1])) map.set(m[1], next())
    if ([...map].every(([a, b]) => a === b)) continue
    body = body.replace(
      new RegExp(`(<w:${kind}Reference\\b[^>]*?\\bw:id=")(-?\\d+)"`, 'g'),
      (m, pre, id) => pre + (map.get(id) ?? id) + '"'
    )
    const all = [
      ...[...part.items].filter(([, x]) => !isLine(x)),
      ...part.added.map(x => [/\bw:id="(-?\d+)"/.exec(x)[1], x])
    ]
    const renum = all
      .filter(([id]) => map.has(id))
      .map(([id, x]) => [map.get(id), x.replace(/\bw:id="-?\d+"/, `w:id="${map.get(id)}"`)])
      .sort((a, b) => a[0] - b[0])
    for (const [id, x] of renum) items.set(id, x)
    part.items = items
    part.added = []
  }
  return body
}

/**
 * @param {{ files: Record<string, Uint8Array>, text: (name: string) => string | null, body: string,
 *   noteParts: Record<string, any>, rels: string[], media: any[], meta: any, styles: any, looks: Set<string> | null }} o
 */
export function finishParts({ files, text, body, noteParts, rels, media, meta, styles, looks }) {
  // חלקי ההערות: נשארות ההפרדות וההערות שיש להן ציון במסמך, ומתווספות החדשות
  const ct = { xml: text('[Content_Types].xml') }
  let docRels = text('word/_rels/document.xml.rels')
  if (!docRels && (rels.length || Object.values(noteParts).some(p => p.added.length || p.items.size)))
    docRels = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>'
  if (docRels) docRels = docRels.replace(/<Relationships\b([^>]*?)\s*\/>/, '<Relationships$1></Relationships>')
  for (const kind of ['footnote', 'endnote']) {
    const part = noteParts[kind]
    const refd = new Set(
      [...body.matchAll(new RegExp(`<w:${kind}Reference\\b[^>]*?\\bw:id="(-?\\d+)"`, 'g'))].map(m => m[1])
    )
    // אחרי המספור מחדש גם הערות חדשות הן ב־items
    if (part.headX == null && !part.added.length && !part.items.size) continue
    if (part.headX == null) {
      part.headX = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:${kind}s xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:${kind} w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:${kind}><w:${kind} w:type="continuationSeparator" w:id="0"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:${kind}>`
      part.tailX = `</w:${kind}s>`
      ct.xml = ct.xml.replace(
        '</Types>',
        `<Override PartName="/word/${kind}s.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${kind}s+xml"/></Types>`
      )
      docRels = docRels.replace(
        '</Relationships>',
        `<Relationship Id="rIdKtavya${kind}s" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${kind}s" Target="${kind}s.xml"/></Relationships>`
      )
    }
    let x = part.headX
    for (const [id, item] of part.items) if (isLine(item) || refd.has(id)) x += item
    x += part.added.join('') + part.tailX
    files[`word/${kind}s.xml`] = strToU8(x)
  }
  if (rels.length) docRels = docRels.replace('</Relationships>', rels.join('') + '</Relationships>')
  for (const [path, bytes, ext] of media) {
    files[path] = bytes
    if (!new RegExp(`Extension="${ext}"`, 'i').test(ct.xml))
      ct.xml = ct.xml.replace('</Types>', `<Default Extension="${ext}" ContentType="image/${ext}"/></Types>`)
  }
  if (docRels) files['word/_rels/document.xml.rels'] = strToU8(docRels)
  files['[Content_Types].xml'] = strToU8(ct.xml)
  // רשימות חדשות (abstractNum/num) ל־numbering.xml
  const nadd = numberingAdditions(meta)
  if (nadd) {
    const had = text('word/numbering.xml')
    files['word/numbering.xml'] = strToU8(patchNumbering(had, nadd))
    if (!had) {
      files['[Content_Types].xml'] = strToU8(
        ct.xml.replace(
          '</Types>',
          '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>'
        )
      )
      const dr = text('word/_rels/document.xml.rels')
      if (dr)
        files['word/_rels/document.xml.rels'] = strToU8(
          dr.replace(
            '</Relationships>',
            '<Relationship Id="rIdKtavyaNumbering" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/></Relationships>'
          )
        )
    }
  }
  // סגנונות שנוצרו ברושם (סגנון חדש מהפסקה) או שעודכנו לפי פסקה – נכתבים ל־styles.xml
  const stx = text('word/styles.xml')
  if (stx) {
    const nx = putTableStyles(patchWordStyles(stx, styles.para, styleLinks(stx, text(THEME))), looks)
    if (nx !== stx) files['word/styles.xml'] = strToU8(nx)
  }
}

/** קובץ בלי settings.xml (לא נכתב ב־Word) מקבל אחד ריק, כדי שיהיה איפה לרשום הגדרה
 * @param {{ files: Record<string, Uint8Array>, text: (name: string) => string | null }} o files משתנה במקום */
export function addSettings({ files, text }) {
  if (files['word/settings.xml']) return
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    schemas = 'http://schemas.openxmlformats.org/',
    path = 'word/_rels/document.xml.rels',
    rels = text(path) || `${head}<Relationships xmlns="${schemas}package/2006/relationships"></Relationships>`
  files['word/settings.xml'] = strToU8(
    `${head}<w:settings xmlns:w="${schemas}wordprocessingml/2006/main"></w:settings>`
  )
  files[path] = strToU8(
    rels
      .replace(/<Relationships\b([^>]*?)\s*\/>/, '<Relationships$1></Relationships>')
      .replace(
        '</Relationships>',
        `<Relationship Id="rIdKtavyaSettings" Type="${schemas}officeDocument/2006/relationships/settings" Target="settings.xml"/></Relationships>`
      )
  )
  files['[Content_Types].xml'] = strToU8(
    (text('[Content_Types].xml') || '').replace(
      '</Types>',
      '<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/></Types>'
    )
  )
}
