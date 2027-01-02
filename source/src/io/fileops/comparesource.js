// @ts-check
// המסמכים שאפשר להשוות ולשלב: חיבורים ומסמכי Word פתוחים, גרסאות שמורות של החיבור הנוכחי וקבצים
import { newDocMeta } from '../../doc/model.js'
import { propsOf, takeProps } from '../../doc/docprops.js'
import { orphanKey } from '../../editor/plugins.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { KINDS, changeOf } from '../../editor/track/marks.js'
import { hasChanges } from '../../editor/track/resolve.js'
import { writeWordDocx } from '../../word/wordmode.js'
import { readDocx } from '../docx.js'
import { readRtf } from '../rtf/read.js'
import { parseFile, store } from '../storage.js'
import { selectedVersion } from '../versionHistory.js'
import { unlockFile, unlockWord } from './filepassword.js'
import { decodeText, extOf, foreignAdvice, fromOldWord, kindOf, plainDoc } from './foreign.js'
import { metaFromDocx } from './open.js'

/** @typedef {{ title: string, doc: any, meta: any, orphans: any[] }} Document */
/** load – קריאת התוכן, רק כשהמסמך נבחר @typedef {{ key: string, label: string, load: () => Promise<Document | null> }} Choice */

/** @param {string} name @param {ArrayBuffer} bytes @returns {Promise<Document>} */
async function fromDocx(name, bytes) {
  const result = await readDocx(bytes),
    title = result.title || name
  return { title, doc: result.doc, meta: metaFromDocx(title, result, !result.ktMeta), orphans: [] }
}
/** @param {string} text @returns {Promise<Document>} */
export async function fromText(text) {
  const parsed = parseFile(text)
  if (parsed.meta.leaflet) throw new Error('זה עלון. אפשר להשוות ולשלב חיבורים ומסמכי Word.')
  if (parsed.wordPkg) return fromWord(parsed.doc, parsed.meta, parsed.wordPkg)
  return { title: parsed.meta.title, doc: parsed.doc, meta: parsed.meta, orphans: parsed.orphans }
}
/** מסמך Word במצב תאימות נקרא מהקובץ שהיה נשמר ממנו, וכך הוא מושווה כמו כל קובץ Word */
async function fromWord(doc, meta, pkg) {
  const { bytes } = await writeWordDocx(doc, meta, pkg)
  return { ...(await fromDocx(meta.title, bytes.slice().buffer)), title: meta.title }
}

/** @param {File} file @returns {Promise<Document | null>} null – המשתמש ויתר, או שהוצג הסבר */
export async function readDocument(file) {
  const unlocked = await unlockWord(file)
  if (!unlocked) return null
  file = unlocked.file
  const kind = await kindOf(file),
    name = file.name.replace(/\.\w+$/, '')
  if (foreignAdvice(kind, file.name)) return null
  if (kind === 'docx') return fromDocx(name, await file.arrayBuffer())
  if (kind === 'doc') {
    const made = await fromOldWord(file)
    return made && fromDocx(name, await made.file.arrayBuffer())
  }
  if (kind === 'ktav') {
    const opened = await unlockFile(await file.text(), file.name)
    return opened && fromText(opened.text)
  }
  const meta = newDocMeta(name)
  if (kind === 'plain')
    return { title: name, doc: plainDoc(decodeText(await file.arrayBuffer()), extOf(file.name)), meta, orphans: [] }
  const { doc, props } = readRtf(await file.arrayBuffer())
  takeProps(meta, props)
  return { title: name, doc, meta, orphans: [] }
}

/** התוכן של לשונית כמו שהוא עכשיו @param {any} tab @param {string} [label] השם שבלשונית @returns {Promise<Document>} */
export async function documentOf(tab, label = tab.fileName || tab.meta.title) {
  const state = tab === docState.tab ? docState.view.state : tab.state
  if (tab.meta.word) {
    // בשם שבלשונית: הכותרת שבמאפיינים של קובץ Word היא לפעמים אחרת
    const document = await fromWord(state.doc, tab.meta, tab.wordPkg)
    return { ...document, title: label.replace(/\.do[ct][xm]?(?= |$)/i, '') }
  }
  return { title: tab.meta.title, doc: state.doc, meta: tab.meta, orphans: orphanKey.getState(state)?.bin || [] }
}

/** @returns {Choice[]} החיבורים הפתוחים, הנוכחי ראשון. בעלון אין מעקב אחר שינויים */
export function openDocuments() {
  /** @type {Map<string, number>} */
  const seen = new Map()
  // שני מסמכים באותו שם מקבלים מספר
  const nameOf = tab => {
    const name = (tab.meta.word && tab.fileName) || tab.meta.title || 'חיבור בלי שם',
      n = (seen.get(name) || 0) + 1
    seen.set(name, n)
    return n > 1 ? `${name} (${n})` : name
  }
  return docState.tabs
    .filter(tab => !tab.meta.leaflet && !tab.placeholder)
    .sort((a, b) => Number(b === docState.tab) - Number(a === docState.tab))
    .map(tab => ({ tab, label: nameOf(tab) }))
    .map(({ tab, label }) => ({
      key: 'tab:' + tab.docId,
      label,
      load: () => documentOf(tab, label)
    }))
}

const RECENT = 30
/** גרסאות שמורות של החיבור הנוכחי, מהחדשה לישנה @returns {Promise<Choice[]>} */
export async function savedVersions() {
  const { tab } = docState
  if (!tab || tab.meta.leaflet) return []
  const list = await (userPrefs.prefs.compactHistory === false
    ? store.versions(tab.docId)
    : store.versionIndex(tab.docId))
  return list
    .slice(-RECENT)
    .reverse()
    .map(version => ({
      key: 'version:' + version.vid,
      label: (version.label || 'גרסה') + ' · ' + new Date(version.time).toLocaleString('he-IL'),
      load: async () => fromText((await selectedVersion(store, version, tab.docId)).json)
    }))
}

/** מי תיקן את העותק: המחבר של השינויים שנרשמו בו, או המחבר שבמאפיינים @param {Document} copy */
export function reviewerOf({ doc, meta }) {
  let author = ''
  if (hasChanges(doc))
    doc.descendants(node => {
      for (const kind of KINDS) author ||= changeOf(node, kind)?.author || ''
      return !author
    })
  return author || propsOf(meta).author || ''
}
