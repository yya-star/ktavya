// @ts-check
// פתיחה: Word, קבצי ktav/טקסט, מסמך חדש, טיוטות וגרסאות
import { applyNoteProps } from '../export/docxnoteprops.js'
import { styleMapSection, applyStyleMap } from './stylemap.js'
import { restoreDraftTab } from './restore.js'
import { sameTarget } from './target.js'
import { saving } from './save.js'
import { sha256 } from './content.js'
import { askAway, setAway } from './inuse.js'
import { DOMSerializer } from 'prosemirror-model'
import { TextSelection } from 'prosemirror-state'
import { schema } from '../../doc/schema.js'
import { TAB_GAP } from '../../doc/tabplan.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { newDocMeta, ensureSystemsAssigned, applyBookPreset, TORANI_TEMPLATES } from '../../doc/model.js'
import { applyMyLayout } from '../../doc/mylayout.js'
import { myLayoutById } from '../layoutstore.js'
import {
  serializeTab,
  parseFile,
  FileError,
  salvageText,
  store,
  canFS,
  downloadText,
  pickFileInput
} from '../storage.js'
import { orphanKey } from '../../editor/plugins.js'
import { el, newId, textStamp } from '../../util.js'
import { dialog, promptDlg, toast } from '../../ui/dom.js'
import { closeNote } from '../../editor/notes.js'
import { MetadataStep } from '../../editor/metastep.js'
import { SETTLED } from '../../editor/track/record.js'
import { readDocx } from '../docx.js'
import { mergeDecor } from '../docx/decor.js'
import { setZones } from '../../doc/headers.js'
import { unlockFile, unlockWord } from './filepassword.js'
import { OPENABLE, decodeText, extOf, foreignAdvice, fromOldWord, fromTemplate, kindOf, plainDoc } from './foreign.js'
import { readRtf } from '../rtf/read.js'
import { keepDecor } from '../../doc/pagedecor.js'
import { takeProps } from '../../doc/docprops.js'
import { sampleDoc } from '../../doc/sample.js'
import { wordMeta, wordPackage, labelDoc } from '../../word/wordmode.js'
import { bookNumbers } from '../../word/wordmode/noteSettings.js'
import { plainKinds } from '../../word/wordmode/notesystems.js'
import { foreignOf, placeForeign } from '../../word/foreignnotes.js'
import { foreignSection } from '../../ui/notes/foreignnotes.js'
import { convertContent, loadPictures } from '../../word/wordlayout/convert.js'
import { readSections, withBreaks } from '../../word/wordlayout/convertSections.js'
import { FSA, ownExt, safeName } from './picker.js'
import { familiarUi } from '../../ui/shell/visual-flags.js'
import { templateNames } from '../../doc/notetypes.js'
import { addTab, blankDoc, closeTab, emptyDoc, makeTab, switchTab } from './tabs.js'
import { latestDraft, saveDraft } from './drafts.js'
import { applyNewDocLayout } from '../../ui/pages/printlayout.js'

// בודקים שוב את הלשונית המקורית אחרי ההשוואה (האסינכרונית) של זהות הקובץ בדפדפן.
async function findSource(source, bridge = false) {
  if (!source) return null
  for (const tab of [...docState.tabs]) {
    if (bridge ? !tab.fromWord : !tab.meta.word) continue
    const key = bridge ? 'importSource' : 'handle'
    const original = tab[key],
      revision = tab.revision
    if (await sameTarget(source, original)) return { tab, key, original, revision }
  }
  return null
}
function replaceable(match) {
  if (!match) return false
  const { tab, key, original, revision } = match
  return (
    docState.tabs.includes(tab) && tab[key] === original && !tab.dirty && !saving.has(tab) && tab.revision === revision
  )
}

/** @param {any} file @param {any} [handle] @param {any} [buffer]
 * @param {{ quiet?: boolean, lock?: any }} [opts] quiet – בלי הודעה על הפתיחה; lock – המפתח של קובץ מוצפן, ואז buffer הוא התוכן הגלוי */
export async function openWord(file, handle = null, buffer = null, { quiet = false, lock = null } = {}) {
  if (!buffer) {
    const opened = await unlockWord(file)
    if (!opened) return null
    lock = opened.lock
    buffer = await opened.file.arrayBuffer()
  }
  const bytes = new Uint8Array(buffer.slice(0))
  const result = await readDocx(buffer, { word: true })
  const wordHash = handle ? await sha256(lock ? await file.arrayBuffer() : bytes) : null
  const match = await findSource(handle)
  const prev = replaceable(match) ? match.tab : null
  if (match && !prev && docState.tabs.includes(match.tab)) {
    switchTab(match.tab)
    toast('המסמך כבר פתוח – עברנו אליו, עם השינויים שעוד לא נשמרו')
    return match.tab
  }
  const away = match ? null : await askAway(handle, file.name, wordHash, true)
  if (away === 'cancel') return null
  if ((match && !prev) || away) handle = null
  const name = result.title || file.name.replace(/\.docx$/i, '')
  const meta = wordMeta(name, result)
  meta.word.warnings = result.warnings
  const doc = labelDoc(result.doc, meta)
  const tab = makeTab(doc, meta, {
    handle,
    fileName: file.name,
    wordPkg: wordPackage(bytes, result.word),
    docId: prev?.docId,
    wordHash: handle ? wordHash : null,
    wordFile: file.name,
    lock
  })
  if (away) await setAway(tab, away)
  if (handle) tab.fileStamp = { lastModified: file.lastModified, size: file.size }
  if (prev) {
    const i = docState.tabs.indexOf(prev)
    docState.tabs[i] = tab
    switchTab(tab)
    await saveDraft(tab)
  } else addTab(tab)
  if (!away && !quiet) toast('נפתח כמסמך Word (מצב תאימות): ' + file.name, [], 5000)
  return tab
}

const OPEN_COPY = ' העותק אינו מוגן בסיסמה.'

// המרה לחיבור רושם: עותק חדש עם כל היכולות (המסמך המקורי נשאר פתוח)
/** choice – הסוג של כל סגנון הערות זר; בלעדיה הוא מצטרף להערות השוליים (word/foreignnotes.js)
 * @param {any} [tab] @param {any} [choice]
 * @param {import('../../word/wordlayout/convertSections.js').Converted | null} [read] המקטעים, אם כבר נקראו */
export async function convertWord(tab = docState.tab, choice = null, read = null) {
  if (!tab?.meta.word) return
  if (tab === docState.tab) tab.state = docState.view.state
  const sections = read?.doc === tab.state.doc ? read : await readSections(tab.state.doc, tab.meta, tab.wordPkg)
  const meta = JSON.parse(JSON.stringify(tab.meta))
  meta.systems = meta.systems.map(s => bookNumbers(meta, s))
  delete meta.word
  for (const st of Object.values(meta.styles.para)) delete st.open
  const used = new Set()
  tab.state.doc.descendants(n => void used.add(n.attrs.style))
  for (const key of tab.wordPkg?.spare || []) if (!used.has(key)) delete meta.styles.para[key]
  meta.settings.pwTitles = true
  if (sections.columns) Object.assign(meta.layout.body, sections.columns)
  if (sections.heads) keepHeads(meta, sections.heads)
  if (VALIGN[sections.vAlign]) meta.layout.body.vAlign = VALIGN[sections.vAlign]
  await loadPictures(tab.state.doc)
  const foreign = choice ? foreignOf(tab.state.doc, meta) : []
  const doc = placeForeign(
    plainKinds(convertContent(withBreaks(sections), tab.wordPkg?.objects, undefined, false, tab.wordPkg?.notes), meta),
    meta,
    foreign,
    choice || {}
  )
  // החיבור החדש מחליף את לשונית ה־Word באותו מקום (קובץ ה־Word עצמו לא משתנה), ומיד מוצע לשמור אותו כקובץ ‎.ktav
  const nt = makeTab(doc, meta, { dirty: true })
  const base = (tab.fileName || tab.wordFile || meta.title || 'חיבור').replace(/\.docx?$/i, '')
  nt.fileName = safeName(base) + '.ktav'
  const at = docState.tabs.indexOf(tab)
  addTab(nt)
  if (at >= 0) {
    docState.tabs.splice(docState.tabs.indexOf(nt), 1)
    docState.tabs.splice(at, 0, nt)
    await closeTab(tab, { force: true })
    switchTab(nt)
    events.emit('tabs')
  }
  // חלון השמירה של הדפדפן דורש לחיצה טרייה של המשתמש. אם היא עדיין בתוקף – נפתח מיד; אחרת כפתור בהודעה
  const saveNow = () => {
    if (docState.tab === nt) services.file.saveAs()
  }
  const fresh = navigator.userActivation ? navigator.userActivation.isActive : true
  toast(
    'המסמך הומר לחיבור רושם עם כל היכולות (קובץ ה־Word לא השתנה). ' +
      (tab.locked ? OPEN_COPY.trim() + ' ' : '') +
      (fresh ? 'בחרו איפה לשמור את קובץ ה־‎.ktav.' : 'שמרו אותו כקובץ ‎.ktav:'),
    fresh ? [] : [{ label: 'שמירה כקובץ רושם', run: saveNow }],
    fresh ? 9000 : 20000
  )
  if (fresh) saveNow()
}

export { safeName }

export async function open() {
  let file = null,
    handle = null
  if (canFS() && FSA.showOpenFilePicker) {
    try {
      ;[handle] = await FSA.showOpenFilePicker({
        types: [
          {
            description: 'חיבור רושם, Word, RTF או טקסט',
            accept: {
              'application/json': ['.ktav', '.alon', '.json'],
              'text/plain': ['.txt', '.md'],
              'text/html': ['.html', '.htm'],
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
              'application/vnd.openxmlformats-officedocument.wordprocessingml.template': ['.dotx'],
              'application/rtf': ['.rtf'],
              'application/msword': ['.doc', '.dot'],
              'application/vnd.oasis.opendocument.text': ['.odt']
            }
          }
        ]
      })
      file = await handle.getFile()
    } catch (e) {
      if (e.name === 'AbortError') return
      handle = null
    }
  }
  if (!file) file = await pickFileInput(OPENABLE)
  if (file) await openFile(file, handle)
}

function afterImportFonts() {
  const tab0 = docState.tab
  let n = 0
  const t = setInterval(() => {
    if (++n > 120 || document.querySelector('.docx-preview[open]')) {
      if (n > 120) clearInterval(t)
      return
    }
    clearInterval(t)
    if (docState.tab !== tab0) import('../../ui/pages/preflight.js').then(m => m.missingFontsDialog()).catch(() => {})
  }, 500)
}

export async function openFile(file, handle = null) {
  const unlocked = await unlockWord(file)
  if (!unlocked) return
  const { lock } = unlocked
  let onDisk = file // החתימה של הקובץ היא של מה שכתוב בו, גם כשהוא מוצפן
  file = unlocked.file
  const kind = await kindOf(file)
  if (foreignAdvice(kind, file.name)) return
  if (kind === 'rtf') return openRtf(file)
  if (kind === 'plain') return importPlain(decodeText(await file.arrayBuffer()), file.name, extOf(file.name))
  /** @type {{ file: File, lost: string[] } | null} */
  let old = null
  if (kind === 'doc') {
    old = await fromOldWord(file)
    if (!old) return
    onDisk = file = old.file
    handle = null
  } else if (kind !== 'docx') return openText(await file.text(), file.name, handle)
  if (extOf(file.name) === 'dotx') {
    onDisk = file = await fromTemplate(file)
    handle = null
  }
  try {
    if (file.size > 32 * 1024 * 1024) throw new Error('גודל הקובץ עולה על 32 מגה־בייט.')
    const buffer = await file.arrayBuffer()
    const result = await readDocx(buffer)
    if (old) result.warnings = [...old.lost, ...result.warnings]
    // מסמך Word רגיל נפתח במצב תאימות; מסמך שיוצא מרושם (עם הגדרות רושם שמורות) – כמו קודם
    if (result.ktMeta || userPrefs.prefs.docxOpen === 'convert')
      previewDocx(file.name, { ...result, sealed: !!lock }, () => openWord(onDisk, handle, buffer, { lock }))
    else {
      const tab = await openWord(onDisk, handle, buffer, { quiet: !!old, lock })
      if (old && tab) {
        tab.meta.word.warnings = [...old.lost, ...tab.meta.word.warnings]
        events.emit('tabs')
        toast(
          [
            'קובץ ה־‎.doc נפתח כעותק בפורמט החדש של Word. הקובץ הישן לא ישתנה; בשמירה בוחרים איפה לשמור.',
            ...old.lost
          ].join(' '),
          [],
          12000
        )
      }
    }
    // גופנים חסרים – בדיקה אחרי שהמסמך נפתח (בתצוגה המקדימה: אחרי האישור)
    afterImportFonts()
  } catch (error) {
    dialog({
      title: 'לא ניתן לפתוח את מסמך Word',
      body: el('p', {}, error instanceof RangeError ? 'מבנה קובץ Word אינו תקין.' : error.message),
      buttons: [{ label: 'סגירה', cls: 'pri' }]
    })
  }
}

/** היישור לגובה של Word (w:vAlign) @type {Record<string, string>} */
const VALIGN = { center: 'center', bottom: 'bottom', both: 'justify' }
// הכותרות ומספרי העמודים שנקראו מ־Word (io/docx/headers.js)
function keepHeads(meta, { heads: found, hfZones, ...look }) {
  const P = meta.layout.page
  Object.assign(P, look)
  if (found) setZones(P, hfZones)
}
// יצירת חיבור מתוצאת ייבוא Word – עם הגדרות רושם שנשמרו בקובץ (אם יש) ומערכות שזוהו לפי סגנון
export function metaFromDocx(
  name,
  {
    systems,
    ktMeta,
    page,
    tabStop,
    footCols,
    noteProps,
    decor,
    heads,
    vAlign,
    bookmarks,
    comments,
    textStyles,
    props,
    track,
    bySys
  },
  keepPage
) {
  const meta = newDocMeta(name)
  if (ktMeta) {
    for (const k of ['styles', 'layout', 'layouts', 'settings', 'profiles', 'profile'])
      if (ktMeta[k] && typeof ktMeta[k] === typeof meta[k]) meta[k] = ktMeta[k]
    meta.styles = { ...newDocMeta(name).styles, ...meta.styles }
    meta.settings = { ...newDocMeta(name).settings, ...meta.settings }
  }
  if (textStyles && Object.keys(textStyles).length) meta.styles.wchars = { ...meta.styles.wchars, ...textStyles }
  if (systems?.length) meta.systems = systems
  if (noteProps) applyNoteProps(meta, noteProps, bySys)
  // בחיבור ישן שיוצא מרושם אין tabStop, והטאבים שלו נשארים כמו שהיו (doc/tabplan.js)
  if (ktMeta?.settings && !ktMeta.settings.tabStop && tabStop === TAB_GAP) delete meta.settings.tabStop
  else if (tabStop) meta.settings.tabStop = tabStop
  // גם הרווח בין טורי ההערות: בחיבור ישן הפתיחה מודיעה על השינוי (ui/shell/gapbar.js)
  if (ktMeta?.settings && !('noteGapSync' in ktMeta.settings)) delete meta.settings.noteGapSync
  if (track) meta.settings.track = true
  else delete meta.settings.track // כובה ב־Word
  if (decor) keepDecor(meta, ktMeta ? mergeDecor(meta.settings.decor, decor) : decor)
  if (bookmarks) meta.settings.bookmarks = bookmarks // סימניות מ־Word (המזהים של הבלוקים חדשים בכל ייבוא)
  if (meta.settings.comments || comments) meta.settings.comments = comments || [] // ההערות כפי שהן בקובץ Word (מה שנמחק שם – נמחק)
  if (!meta.layout?.sections || !meta.layout.page) meta.layout = newDocMeta(name).layout
  ensureSystemsAssigned(meta)
  if (page && keepPage) Object.assign(meta.layout.page, page)
  if (heads) keepHeads(meta, heads)
  if (!ktMeta && VALIGN[vAlign]) meta.layout.body.vAlign = VALIGN[vAlign]
  takeProps(meta, props)
  if (footCols > 1) meta.settings.footCols = footCols // הערות שוליים בטורים מ־Word (גם בייצוא חזרה)
  return meta
}

// מסמך שנשלח מהתוסף ל־Word – נפתח ישר בעימוד. שליחה חוזרת של אותו מסמך מחליפה את העותק הקודם אם לא נערך ברושם
export async function openFromWord(file, source = file) {
  const unlocked = await unlockWord(file)
  if (!unlocked) return
  const result = await readDocx(await unlocked.file.arrayBuffer())
  const name = result.title || file.name.replace(/\.docx$/i, '')
  const meta = metaFromDocx(name, result, !result.ktMeta)
  const match = await findSource(source, true)
  const tab = makeTab(result.doc, meta, { dirty: false })
  tab.importSource = source
  tab.fromWord = file.name
  addTab(tab)
  if (replaceable(match)) await closeTab(match.tab)
  services.ui.setView('pages')
  toast('נפתח מ־Word לעימוד' + (result.warnings.length ? ' · ' + result.warnings.join(' ') : ''), [], 7000)
}

function previewDocx(
  fileName,
  {
    sealed,
    doc,
    counts,
    bySys,
    warnings,
    title: docTitle,
    page,
    tabStop,
    footCols,
    noteProps,
    decor,
    heads,
    vAlign,
    systems,
    foreignNotes,
    ktMeta,
    bookmarks,
    comments,
    wordStyles,
    textStyles,
    props,
    track
  },
  asWord = null
) {
  const pane = el('dialog', { class: 'docx-preview dlg', 'aria-labelledby': 'docx-preview-title', dir: 'rtl' })
  const finish = () => pane.close()
  pane.addEventListener('close', () => pane.remove(), { once: true })
  const title = el('h2', { id: 'docx-preview-title' }, fileName)
  const preview = el('div', { class: 'docx-preview-paper' })
  const serializer = DOMSerializer.fromSchema(schema)
  const fragment = serializer.serializeFragment(doc.content)
  const noteList = el('ol', { class: 'docx-note-list' })
  const noteElements = /** @type {HTMLElement[]} */ (Array.from(fragment.querySelectorAll('.ky-note')))
  for (const [index, note] of noteElements.entries()) {
    const n = index + 1
    const label =
      (systems || []).find(s => s.id === note.dataset.sys)?.name ||
      (note.dataset.sys === 's4' ? 'הערת שוליים' : 'הערת סיום')
    const entry = el('li', {}, el('strong', {}, label + ' · '), ...Array.from(note.childNodes))
    noteList.append(entry)
    note.replaceWith(el('sup', { title: label + ' ' + n }, n))
  }
  preview.append(fragment)
  if (noteElements.length)
    preview.append(el('details', { open: true }, el('summary', {}, 'הערות שוליים וסיום'), noteList))
  const summary = el('p', {}, 'תצוגה מקדימה לקריאה בלבד לפי מה שניתן לייבא. עריכה ועימוד זמינים אחרי המרה לעותק רושם.')
  const stats = el(
    'p',
    { class: 'hint' },
    'טבלאות שיובאו: ' +
      counts.tables +
      ' · הערות שוליים: ' +
      counts.footnotes +
      ' · הערות סיום: ' +
      counts.endnotes +
      (systems && Object.keys(bySys || {}).length > 1
        ? ' (' +
          Object.entries(bySys)
            .map(([k, v]) => (systems.find(s => s.id === k)?.name || k) + ': ' + v)
            .join(', ') +
          ')'
        : '') +
      (ktMeta ? ' · הגדרות רושם שמורות בקובץ ישוחזרו' : '') +
      (counts.lists ? ' · רשימות ממוספרות: ' + counts.lists : '') +
      (counts.images ? ' · תמונות: ' + counts.images : '') +
      (counts.pageBreaks ? ' · מעברי עמוד: ' + counts.pageBreaks : '') +
      (counts.links ? ' · קישורים: ' + counts.links : '') +
      (counts.xrefs ? ' · הפניות: ' + counts.xrefs : '') +
      (counts.index ? ' · ערכי מפתח: ' + counts.index : '')
  )
  const report = warnings.length
    ? el(
        'details',
        {},
        el('summary', {}, 'שינויים בייבוא'),
        el(
          'ul',
          {},
          warnings.map(item => el('li', {}, item))
        )
      )
    : null
  const keepPage = el('input', { type: 'checkbox', checked: null, 'data-word-page': true })
  const pageChoice = page
    ? el(
        'label',
        { class: 'word-page-choice' },
        keepPage,
        ' שימוש במידות המקור (' + page.w + '×' + page.h + ' מ״מ)' + (page.top != null ? ' ובשוליים שלו' : '')
      )
    : null
  // קובץ שלא יצא מרושם: מיפוי הסגנונות שבו לסגנונות של רושם
  const styleMap = !ktMeta && wordStyles ? styleMapSection(wordStyles, newDocMeta('').styles.para) : null
  const kinds = foreignSection(foreignNotes, { systems }, doc)
  const convert = el(
    'button',
    {
      class: 'btn pri',
      onclick: () => {
        const name = docTitle || fileName.replace(/\.docx$/i, '')
        const meta = metaFromDocx(
          name,
          {
            systems,
            ktMeta,
            page,
            tabStop,
            footCols,
            noteProps,
            bySys,
            decor,
            heads,
            vAlign,
            bookmarks,
            comments,
            textStyles,
            props,
            track
          },
          keepPage.checked
        )
        const placed = kinds ? placeForeign(doc, meta, foreignNotes, kinds.value()) : doc,
          mapped = styleMap ? applyStyleMap(placed, wordStyles, styleMap.value()) : placed
        addTab(makeTab(mapped, meta, { dirty: true }))
        finish()
        toast('נוצר עותק לעריכה. אפשר לשמור אותו כקובץ רושם באמצעות Ctrl+S.' + (sealed ? OPEN_COPY : ''))
      }
    },
    'המרה לעותק רושם'
  )
  pane.append(
    el('div', { class: 'dlg-head' }, title),
    el(
      'div',
      { class: 'dlg-body' },
      summary,
      stats,
      pageChoice,
      styleMap?.el || null,
      kinds?.el || null,
      report,
      preview
    ),
    el(
      'div',
      { class: 'dlg-foot' },
      convert,
      asWord && !ktMeta
        ? el(
            'button',
            {
              class: 'btn',
              'data-as-word': true,
              onclick: () => {
                finish()
                asWord()
              }
            },
            'פתיחה כמסמך Word (מצב תאימות)'
          )
        : '',
      el('button', { class: 'btn', autofocus: true, onclick: finish }, 'סגירה')
    )
  )
  document.body.append(pane)
  pane.showModal()
}

// A copied file keeps its old document ID on disk until the first save.
async function tabForHandle(handle) {
  if (!handle) return null
  for (const tab of [...docState.tabs]) {
    const original = tab.handle
    if (original && (await sameTarget(handle, original)) && docState.tabs.includes(tab) && tab.handle === original)
      return tab
  }
  return null
}

/** @param {string} text @param {string} fileName @param {any} [handle] @param {{ quiet?: boolean }} [opts] כמו ב־openWord */
export async function openText(text, fileName, handle = null, { quiet = false } = {}) {
  const ext = (fileName.split('.').pop() || '').toLowerCase()
  if (['txt', 'md', 'html', 'htm'].includes(ext)) return importPlain(text, fileName, ext)
  const unlocked = await unlockFile(text, fileName)
  if (!unlocked) return
  let parsed
  try {
    parsed = parseFile(unlocked.text)
  } catch (e) {
    const msg = e instanceof FileError ? e.message : String(e)
    dialog({
      title: 'לא ניתן לפתוח את הקובץ',
      size: 'small',
      body: el(
        'div',
        { style: { lineHeight: 1.6 } },
        el('p', {}, msg),
        el('p', { class: 'hint' }, 'החיבורים הפתוחים לא שונו. אפשר לנסות לחלץ את הטקסט מהקובץ לחיבור חדש.')
      ),
      buttons: [
        {
          label: 'חילוץ טקסט לחיבור חדש',
          cls: 'pri',
          click: () => {
            const t = salvageText(unlocked.text)
            importPlain(t || unlocked.text, fileName.replace(/\.\w+$/, '') + ' (משוחזר).txt', 'txt')
          }
        },
        { label: 'סגירה' }
      ]
    })
    return
  }
  for (const w of parsed.warnings) toast(w, [], 8000)
  const fromFile = options =>
    makeTab(parsed.doc, parsed.meta, {
      orphans: parsed.orphans,
      wordPkg: parsed.wordPkg,
      wordFile: parsed.wordFile,
      lock: parsed.copyOnly ? null : unlocked.lock,
      ...options
    })
  if (parsed.copyOnly) {
    addTab(fromFile({ dirty: true }))
    return
  }
  let docId = parsed.docId || newId('d'),
    unsavedDraft = false
  const target = await tabForHandle(handle)
  const away = target ? null : await askAway(handle, fileName, textStamp(text), !parsed.meta.leaflet)
  if (away === 'cancel') return
  if (away) {
    const tab = fromFile({ fileName })
    await setAway(tab, away)
    addTab(tab)
    return
  }
  if (target) docId = target.docId
  const existing = target || docState.tabs.find(t => t.docId === docId)
  if (existing) {
    const original = existing.handle,
      revision = existing.revision
    const same = await sameTarget(handle, original)
    const canReload = () =>
      same === true &&
      docState.tabs.includes(existing) &&
      !existing.dirty &&
      !saving.has(existing) &&
      existing.handle === original &&
      existing.revision === revision
    // אותו קובץ שכבר פתוח: עוברים ללשונית שלו. עותק נפרד רק לקובץ אחר שנוצר מאותו חיבור.
    const sameFile = same === true || (same === null && !!existing.fileName && existing.fileName === fileName)
    if (sameFile && !canReload()) {
      switchTab(existing)
      toast(existing.dirty ? 'החיבור כבר פתוח – עברנו אליו, עם השינויים שעוד לא נשמרו' : 'החיבור כבר פתוח – עברנו אליו')
      return
    }
    if (!canReload()) {
      docId = newId('d')
      if (same !== false) handle = null
    } else {
      // מחליפים את תוכן הלשונית בתוכן הקובץ (התוכן הקודם נשמר כגרסה)
      try {
        await store.addVersion(
          existing.docId,
          'לפני פתיחה מחדש מהקובץ',
          JSON.stringify(serializeTab(existing, existing === docState.tab ? docState.view.state : null)),
          'beforeOpen'
        )
      } catch (e) {
        addTab(fromFile({ dirty: true }))
        toast('הגיבוי נכשל. הקובץ נפתח בעותק חדש כדי לשמור על הלשונית הקודמת.')
        return
      }
      if (!canReload()) {
        addTab(fromFile({ fileName }))
        return
      }
      const i = docState.tabs.indexOf(existing)
      const nt = fromFile({ docId, handle, fileName })
      nt.lastWritten = text
      docState.tabs[i] = nt
      switchTab(nt)
      await saveDraft(nt)
      return
    }
  } else {
    // טיוטה קיימת באותו מזהה – נשמרת כגרסה לפני ההחלפה
    try {
      const d = await latestDraft(docId, true)
      if (d && d.json !== unlocked.text) await store.addVersion(docId, 'טיוטה לפני פתיחת הקובץ', d.json, 'beforeOpen')
      unsavedDraft = !!d?.dirtyFile
    } catch (e) {
      docId = newId('d')
      handle = null
      toast('לא ניתן היה לגבות את הטיוטה הקודמת. החיבור נפתח בעותק נפרד.')
    }
  }
  const opened = await tabForHandle(handle)
  if (opened) {
    switchTab(opened)
    return
  }
  if (docState.tabs.some(t => t.docId === docId)) {
    docId = newId('d')
    handle = null
  }
  const tab = fromFile({ docId, handle, fileName })
  tab.lastWritten = text
  addTab(tab)
  await saveDraft(tab)
  if (!unsavedDraft) {
    if (!quiet) toast('נפתח: ' + fileName)
    return
  }
  toast(
    'נפתח הקובץ כמו שהוא שמור במחשב. בפעם הקודמת היו בחיבור הזה שינויים שלא נשמרו לקובץ, והם נמצאים בגרסאות.',
    [{ label: 'גרסאות', run: () => import('../../ui/dialogs.js').then(m => m.versionsDialog()) }],
    20000
  )
}

async function openRtf(file) {
  try {
    const { doc, title, props } = readRtf(await file.arrayBuffer())
    const meta = newDocMeta(title || file.name.replace(/\.\w+$/, ''))
    takeProps(meta, props)
    addTab(makeTab(doc, meta, { dirty: true }))
    toast('קובץ ה־RTF נפתח כחיבור חדש. שמרו אותו כקובץ רושם או Word. תמונות ותיבות שהיו בו לא נקראו.', [], 8000)
  } catch (e) {
    services.logError?.(e, 'rtf')
    toast('לא ניתן לקרוא את קובץ ה־RTF: ' + e.message)
  }
}

function importPlain(text, fileName, ext) {
  const title = fileName.replace(/\.\w+$/, ''),
    doc = plainDoc(text, ext)
  const meta = newDocMeta(title)
  addTab(makeTab(doc, meta, { dirty: true }))
  toast(`יובא כחיבור חדש: ${title}. שמור אותו כקובץ ״רושם״ (Ctrl+S).`)
}

export async function newDoc(preset = null) {
  // כמו ב־Word: השם נקבע בשמירה, והדף ריק
  const blank = familiarUi(),
    title = blank ? 'חיבור חדש' : await promptDlg('חיבור חדש', 'שם החיבור', 'חיבור חדש')
  if (!title?.trim()) return
  const meta = newDocMeta(title.trim())
  if (typeof preset === 'string') applyBookPreset(meta, preset)
  applyNewDocLayout(meta, typeof preset === 'string' ? preset : null) // פריסת הדפסה או עימוד תורני לפי ההעדפה
  // תבנית עימוד אישית: עימוד תורני מוצג כספר; עימוד רגיל בפריסת הדפסה – העימוד וההדפסה לפי התבנית
  const mine = preset?.myLayout && myLayoutById(preset.myLayout)
  if (mine) {
    applyMyLayout(meta, mine)
    if (TORANI_TEMPLATES.has(mine.base)) meta.settings.printLayout = false
    else if (meta.settings.printLayout) meta.settings.plPaginate = 'template'
  }
  if (blank && mine) {
    ensureSystemsAssigned(meta)
    templateNames(meta)
  }
  const tab = makeTab(blank ? blankDoc() : emptyDoc(title.trim()), meta, { atEnd: true })
  if (blank && (TORANI_TEMPLATES.has(preset) || ['nehardea', 'friedman'].includes(preset))) tab.guideOpen = 'start'
  addTab(tab)
  if (tab.guideOpen) services.ui.setView('split')
  const v = docState.view
  v.dispatch(v.state.tr.setSelection(TextSelection.atEnd(v.state.doc)))
  v.focus()
}

export function openSample() {
  const { doc, meta } = sampleDoc()
  addTab(makeTab(doc, meta))
}

export async function openDraft(docId) {
  const t = docState.tabs.find(x => x.docId === docId)
  if (t) {
    switchTab(t)
    return
  }
  try {
    const d = await latestDraft(docId)
    if (!d) return
    const opened = docState.tabs.find(x => x.docId === docId)
    if (opened) return switchTab(opened)
    const tab = restoreDraftTab(docId, d)
    addTab(tab)
    if (tab.hasPlace) docState.view.dispatch(docState.view.state.tr.scrollIntoView())
  } catch (e) {
    toast('הטיוטה פגומה: ' + e.message)
  }
}

export function downloadDraft(d) {
  let meta = null
  try {
    meta = JSON.parse(d.json).meta
  } catch {} // טיוטה פגומה יורדת כמו שהיא
  downloadText(safeName(d.title) + ownExt(meta), d.json)
}

// נקודת השחזור שייכת לחיבור שממנו נפתח החלון, גם אם הלשונית התחלפה בזמן הקלדת התיאור
export async function snapshot(tab = docState.tab) {
  if (!tab) return
  const label = await promptDlg('נקודת שחזור', 'תיאור קצר (לא חובה):', new Date().toLocaleString('he-IL'))
  if (label === null) return
  if (!docState.tabs.includes(tab)) {
    toast('החיבור נסגר. נקודת השחזור לא נשמרה.')
    return
  }
  if (tab === docState.tab) tab.state = docState.view.state
  try {
    await store.addVersion(tab.docId, label, JSON.stringify(serializeTab(tab)), 'manual')
    toast('נשמרה נקודת שחזור')
  } catch (e) {
    toast('לא ניתן לשמור נקודת שחזור: ' + e.message)
  }
}

export async function openVersion(v, replace) {
  let p
  try {
    p = parseFile(v.json)
  } catch (e) {
    toast('הגרסה פגומה: ' + e.message)
    return
  }
  if (p.copyOnly) toast(p.warnings.at(-1), [], 10000)
  if (!replace || p.copyOnly) {
    const meta = p.meta
    meta.title = meta.title + ' (גרסה ' + new Date(v.time).toLocaleDateString('he-IL') + ')'
    addTab(makeTab(p.doc, meta, { orphans: p.orphans, dirty: true, wordPkg: p.wordPkg, wordFile: p.wordFile }))
    return
  }
  const tab = docState.tab
  if (v.docId && v.docId !== tab.docId) {
    toast('הגרסה שייכת לחיבור אחר.')
    return
  }
  const revision = tab.revision
  await store.addVersion(
    tab.docId,
    'לפני שחזור גרסה',
    JSON.stringify(serializeTab(tab, docState.view.state)),
    'beforeRestore'
  )
  if (docState.tab !== tab || tab.revision !== revision) {
    toast('החיבור השתנה. יש לבחור שוב את הגרסה לשחזור.')
    return
  }
  if (docState.activeInner) closeNote(docState.activeInner)
  // שחזור כפעולה אחת שאפשר לבטל
  const view = docState.view // MetadataStep נטען מראש – בלי המתנה בין הבדיקה להחלה
  const tr = view.state.tr.replaceWith(0, view.state.doc.content.size, p.doc.content)
  tr.setMeta(SETTLED, true) // שחזור גרסה אינו שינוי שנרשם במעקב
  tr.setMeta(orphanKey, { set: p.orphans }).step(new MetadataStep(JSON.stringify(tab.meta), JSON.stringify(p.meta)))
  view.dispatch(tr)

  toast('הגרסה שוחזרה (Ctrl+Z מבטל)')
}
