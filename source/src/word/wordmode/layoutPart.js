// @ts-check
// רשומת העימוד (urn:roshem:layout) בשמירה של מסמך Word: נכתבת רק אחרי שהמשתמש בחר מקום או מראה בתצוגת העימוד. בלי בחירה
// הקובץ נשאר כמו שהיה, גם אם יש בו רשומה
import { strToU8 } from 'fflate'
import { X } from '../../io/export/xmlesc.js'
import { LAYOUT_NS } from '../wordlayout/record.js'

const TYPES = '[Content_Types].xml',
  RELS = 'word/_rels/document.xml.rels',
  ITEM = /^customXml\/item(\d+)\.xml$/i,
  REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/',
  PROPS = 'application/vnd.openxmlformats-officedocument.customXmlProperties+xml',
  HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'

/** @param {{ files: Record<string, Uint8Array>, text: (name: string) => string | null, meta: any }} o files משתנה במקום */
export function patchLayoutRecord({ files, text, meta }) {
  const record = meta.word.layoutRecord
  if (record == null) return
  for (const name of Object.keys(files)) {
    if (!ITEM.test(name) || !text(name)?.includes(LAYOUT_NS)) continue
    const xml = new DOMParser().parseFromString(text(name) || '', 'application/xml'),
      root = xml.documentElement
    if (root.namespaceURI !== LAYOUT_NS || root.localName !== 'layout') continue
    root.textContent = record
    files[name] = strToU8(HEAD + new XMLSerializer().serializeToString(root))
    return
  }
  const types = text(TYPES),
    rels = text(RELS)
  if (!types || !rels) throw Error('מבנה הקובץ לא מוכר, ולכן בחירות העימוד לא נשמרו. מסמך המקור לא שונה.')
  const used = Object.keys(files).map(n => +(/^customXml\/(?:_rels\/)?item(?:Props)?(\d+)\.xml/i.exec(n)?.[1] || 0)),
    n = Math.max(0, ...used) + 1
  let id = 'rIdLayout'
  while (rels.includes(`"${id}"`)) id += '1'
  files[`customXml/item${n}.xml`] = strToU8(`${HEAD}<layout xmlns="${LAYOUT_NS}">${X(record)}</layout>`)
  files[`customXml/itemProps${n}.xml`] = strToU8(
    `${HEAD}<ds:datastoreItem ds:itemID="{6B1D2C3A-7E4F-4A5B-9C8D-1E2F3A4B5C70}" xmlns:ds="http://schemas.openxmlformats.org/officeDocument/2006/customXml"><ds:schemaRefs><ds:schemaRef ds:uri="${LAYOUT_NS}"/></ds:schemaRefs></ds:datastoreItem>`
  )
  files[`customXml/_rels/item${n}.xml.rels`] = strToU8(
    `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}customXmlProps" Target="itemProps${n}.xml"/></Relationships>`
  )
  files[RELS] = strToU8(
    rels.replace(
      /<\/Relationships>\s*$/,
      `<Relationship Id="${id}" Type="${REL}customXml" Target="../customXml/item${n}.xml"/></Relationships>`
    )
  )
  const plain = /<Default\b[^>]*Extension="xml"/i.test(types)
    ? ''
    : `<Override PartName="/customXml/item${n}.xml" ContentType="application/xml"/>`
  files[TYPES] = strToU8(
    types.replace(
      /<\/Types>\s*$/,
      `${plain}<Override PartName="/customXml/itemProps${n}.xml" ContentType="${PROPS}"/></Types>`
    )
  )
}
