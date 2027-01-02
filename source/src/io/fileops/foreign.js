// @ts-check
// איזה קובץ זה (לפי התוכן ולא רק לפי הסיומת), וקריאה של התוכן שלו: רושם, Word, RTF, טקסט ודף אינטרנט – לפתיחה, להוספה
// במקום הסמן ולהשוואה. לסוגים שרושם לא קורא – הסבר איך להמיר אותם.
import { zipSync, strToU8 } from 'fflate'
import { DOMParser as PMDOMParser } from 'prosemirror-model'
import { schema } from '../../doc/schema.js'
import { el, newId } from '../../util.js'
import { dialog, toast } from '../../ui/dom.js'
import { readDocx, zipParts } from '../docx.js'
import { parseFile } from '../storage.js'
import { readRtf } from '../rtf/read.js'
import { unlockFile, unlockWord } from './filepassword.js'
import { docxOf } from './olddoc.js'

/** הסוגים שאפשר לקרוא, לחלונות הבחירה */
export const READABLE = '.ktav,.alon,.json,.docx,.dotx,.doc,.dot,.rtf,.txt,.md,.html,.htm'
/** וגם מה שמקבל הסבר */
export const OPENABLE = READABLE + ',.odt'

const PLAIN = ['txt', 'md', 'html', 'htm']
export const extOf = name => (/\.(\w+)$/.exec(name)?.[1] || '').toLowerCase()

/** @param {File} file @returns {Promise<'ktav' | 'docx' | 'rtf' | 'plain' | 'doc' | 'odt' | 'pdf' | 'macro'>} */
export async function kindOf(file) {
  const ext = extOf(file.name)
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer())
  const starts = (...bytes) => bytes.every((b, i) => head[i] === b)
  // הפורמט הישן של Word. קובץ ‎.docx שמוצפן בסיסמה בנוי גם הוא כך, והוא נפתח קודם ב־unlockWord
  if (starts(0xd0, 0xcf, 0x11, 0xe0)) return 'doc'
  if (starts(0x25, 0x50, 0x44, 0x46) || ext === 'pdf') return 'pdf'
  if (starts(0x7b, 0x5c, 0x72, 0x74, 0x66)) return 'rtf' // ‎{\rtf – גם כשהסיומת היא ‎.doc
  if (ext === 'odt') return 'odt'
  if (ext === 'docm' || ext === 'dotm') return 'macro'
  if (['docx', 'dotx'].includes(ext) || (ext === 'doc' && starts(0x50, 0x4b))) return 'docx'
  if (ext === 'doc' || ext === 'dot') return 'doc'
  return PLAIN.includes(ext) ? 'plain' : 'ktav'
}

const SAVE_AS =
  'פתחו אותו ב־Word (או ב־LibreOffice), בחרו "שמירה בשם" וסוג "מסמך Word (‎.docx)", ופתחו כאן את הקובץ החדש.'
/** @type {Record<string, [string, string]>} */
const ADVICE = {
  ancient: ['קובץ Word ישן מאוד', 'הקובץ נשמר בגרסת Word שקדמה ל־Word 97, ורושם קורא מ־Word 97 והלאה. ' + SAVE_AS],
  damaged: ['לא ניתן לקרוא את קובץ ה־‎.doc', 'הקובץ פגום, או שאינו מסמך Word. אם הוא נפתח ב־Word: ' + SAVE_AS],
  odt: ['קובץ OpenDocument (‎.odt)', 'רושם לא קורא את הפורמט הזה. ' + SAVE_AS],
  macro: ['קובץ Word עם פקודות מאקרו', 'רושם לא פותח קובץ עם מאקרו. ' + SAVE_AS],
  locked: ['קובץ Word מוגן בסיסמה', 'פתחו אותו ב־Word, הסירו את הסיסמה (קובץ › מידע › הגנה על מסמך › הצפנה), ושמרו.'],
  pdf: [
    'קובץ PDF',
    'ב־PDF יש רק את מראה הדף, ואי אפשר לערוך אותו כאן. Word יודע להמיר PDF למסמך: פתחו אותו שם, שמרו כ־‎.docx ופתחו כאן.'
  ]
}
/** מסביר מה לעשות בקובץ שרושם לא קורא; ‎false – הסוג נקרא @param {string} kind @param {string} name */
export function foreignAdvice(kind, name) {
  if (!ADVICE[kind]) return false
  const [title, text] = ADVICE[kind]
  dialog({
    title,
    size: 'small',
    body: el('div', { style: { lineHeight: 1.6 } }, el('p', { translate: 'no' }, name), el('p', {}, text)),
    buttons: [{ label: 'סגירה', cls: 'pri' }]
  })
  return true
}

/**
 * קובץ ‎.doc כ־‎.docx. ‎null – אי אפשר לקרוא אותו, והוצג הסבר. lost – מה שלא הומר
 * @param {File} file @returns {Promise<{ file: File, lost: string[] } | null>}
 */
export async function fromOldWord(file) {
  try {
    return await docxOf(file)
  } catch (/** @type {any} */ e) {
    foreignAdvice(ADVICE[e.kind] ? e.kind : 'damaged', file.name)
    return null
  }
}

/** טקסט של קובץ: UTF-8 או UTF-16, ואם אינו תקין – הקידוד העברי הישן של Windows @param {ArrayBuffer} buffer */
export function decodeText(buffer) {
  const head = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength))
  if (head[0] === 0xff && head[1] === 0xfe) return new TextDecoder('utf-16le').decode(buffer)
  if (head[0] === 0xfe && head[1] === 0xff) return new TextDecoder('utf-16be').decode(buffer)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    return new TextDecoder('windows-1255').decode(buffer)
  }
}

/** @param {string} text @param {string} ext */
export function plainDoc(text, ext) {
  if (ext === 'html' || ext === 'htm')
    return PMDOMParser.fromSchema(schema).parse(new DOMParser().parseFromString(text, 'text/html').body)
  const blocks = []
  for (const para of text.replace(/\r/g, '').split(/\n{2,}|\n(?=#)/)) {
    const t = para.trim()
    if (!t) continue
    const m = ext === 'md' && t.match(/^(#{1,4})\s+(.*)$/)
    if (m) blocks.push(schema.nodes.heading.create({ level: m[1].length, id: newId() }, schema.text(m[2])))
    else blocks.push(schema.nodes.paragraph.create({ id: newId() }, schema.text(t.replace(/\n/g, ' '))))
  }
  if (!blocks.length) blocks.push(schema.nodes.paragraph.create({ id: newId() }))
  return schema.nodes.doc.create(null, blocks)
}

/** תבנית Word נפתחת כמסמך חדש: אותה חבילה, עם הסוג של מסמך @param {File} file */
export async function fromTemplate(file) {
  const read = zipParts(await file.arrayBuffer())
  /** @type {Record<string, Uint8Array>} */
  const files = {}
  for (const name of read.names()) if (!name.endsWith('/')) files[name] = await read(name, true)
  const types = new TextDecoder().decode(files['[Content_Types].xml'])
  files['[Content_Types].xml'] = strToU8(
    types.replace('wordprocessingml.template.main+xml', 'wordprocessingml.document.main+xml')
  )
  return new File([zipSync(files)], file.name.replace(/\.\w+$/, '.docx'))
}

/** התוכן של קובץ, עם מה שצריך כדי להכניס אותו לחיבור אחר. ‎null – המשתמש ויתר, או שהוצג הסבר
 * @param {File} file @returns {Promise<{ doc: any, title: string, systems: any[] | null, textStyles: any, sources?: any[] } | null>} */
export async function readContent(file) {
  const unlocked = await unlockWord(file)
  if (!unlocked) return null
  file = unlocked.file
  let kind = await kindOf(file)
  if (foreignAdvice(kind, file.name)) return null
  if (kind === 'doc') {
    const made = await fromOldWord(file)
    if (!made) return null
    if (made.lost.length) toast(made.lost.join(' '), [], 12000)
    file = made.file
    kind = 'docx'
  }
  const name = file.name.replace(/\.\w+$/, '')
  if (kind === 'docx') {
    const r = await readDocx(await file.arrayBuffer())
    return {
      doc: r.doc,
      title: r.title || name,
      systems: r.systems || null,
      textStyles: r.textStyles || null,
      sources: r.ktMeta?.settings?.sources
    }
  }
  if (kind === 'rtf') {
    const r = readRtf(await file.arrayBuffer())
    return { doc: r.doc, title: r.title || name, systems: null, textStyles: null }
  }
  if (kind === 'plain')
    return {
      doc: plainDoc(decodeText(await file.arrayBuffer()), extOf(file.name)),
      title: name,
      systems: null,
      textStyles: null
    }
  const opened = await unlockFile(await file.text(), file.name)
  if (!opened) return null
  const { doc, meta } = parseFile(opened.text)
  return {
    doc,
    title: meta.title,
    systems: meta.systems,
    textStyles: meta.styles.wchars || null,
    sources: meta.settings.sources
  }
}
