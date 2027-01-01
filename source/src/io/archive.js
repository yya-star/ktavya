// @ts-check
import { disk, diskApi } from './disk.js'
import { prepareRestore } from './restoreJournal.js'
import { userPrefs } from '../ctx/prefs.js'
import { selectedVersion } from './versionHistory.js'
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { newId, el } from '../util.js'
import { store, serializeTab, parseFile, canFS, downloadBlob, downloadText, pickFileInput } from './storage.js'
import { askChoice } from './fileops/choice.js'
import { FSA } from './fileops/picker.js'
import { LibraryWriter, readLibrary, readable } from './libraryfile.js'
import { makeTab, addTab } from './fileops.js'
import { READABLE, kindOf, readContent } from './fileops/foreign.js'
import { unlockFile } from './fileops/filepassword.js'
import { TextSelection } from 'prosemirror-state'
import { matchBlocks } from '../doc/matchblocks.js'
import { openNoteById } from '../editor/notes.js'
import { dialog, confirmDlg } from '../ui/dom.js'
/** הגרסאות של חיבור, אחת אחת @param {string} id */
async function* versionsOf(id) {
  for (const { vid } of await store.versionIndex(id)) {
    const v = await store.getVersion(vid)
    if (v) yield v
  }
}
/** כל החיבורים והגרסאות לתוך library @returns {Promise<number>} כמה טיוטות לא נקראו */
async function writeAll(library) {
  const open = new Map(
    docState.tabs.map(t => [
      t.docId,
      JSON.stringify(serializeTab(t, t === docState.tab ? docState.view.state : t.state))
    ])
  )
  let unread = 0
  await library.start()
  for (const id of new Set([...(await store.draftIds()), ...open.keys()])) {
    let json = open.get(id)
    try {
      json ??= (await store.getDraft(id))?.json
    } catch (e) {
      console.warn('backup draft', id, e)
      unread++
    }
    if (json !== undefined) await library.add(json, versionsOf(id))
  }
  await library.end()
  return unread
}
/** גיבוי שגדול מכדי לרדת מהדפדפן נכתב ישר לקובץ, חלק אחר חלק @returns {Promise<boolean>} */
async function backupToFile(name) {
  const tooBig = 'הגיבוי גדול מכדי לרדת מהדפדפן.'
  if (!canFS() || !FSA.showSaveFilePicker) throw Error(tooBig)
  if (!(await confirmDlg('גיבוי גדול', tooBig + ' אפשר לבחור מקום במחשב, והוא ייכתב ישר לשם.', 'בחירת מקום')))
    return false
  let out
  try {
    /** @type {any} */
    const target = await FSA.showSaveFilePicker({
      suggestedName: name,
      types: [{ description: 'גיבוי של רושם', accept: { 'application/json': ['.kybackup'] } }]
    })
    // בתוכנה המותקנת הקובץ נכתב דרך המפעיל
    out = await (target.createStream ? target.createStream() : target.createWritable())
    services.toast('כותב את הגיבוי. השאירו את החלון פתוח עד להודעה שהסתיים.')
    const library = new LibraryWriter(part => out.write(part))
    const unread = await writeAll(library)
    await out.close()
    services.toast('נשמר: ' + target.name + '. ' + library.count + ' חיבורים, כולל גרסאות.' + unreadNote(unread))
    return true
  } catch (e) {
    await out?.abort?.().catch(() => {})
    if (e.name === 'AbortError') return false
    throw e.status === 507 ? Error('אין מקום בכונן.') : e
  }
}
const unreadNote = n => (n ? ' טיוטות שלא נקראו ואינן בגיבוי: ' + n + '.' : '')
export async function backup() {
  try {
    const library = new LibraryWriter()
    const unread = await writeAll(library)
    const name = 'רושם — גיבוי ' + library.date.slice(0, 10) + '.kybackup'
    if (!(await readable(library.result))) return void (await backupToFile(name))
    downloadBlob(name, library.result)
    services.toast(
      'נשלח להורדה גיבוי של ' + library.count + ' חיבורים, כולל גרסאות. בדקו את תיקיית ההורדות.' + unreadNote(unread)
    )
  } catch (e) {
    services.toast('יצירת הגיבוי נכשלה: ' + e.message)
  }
}
let restoring = false
export async function restore() {
  if (/** @type {any} */ (window).roshemFolder) {
    const from = await askChoice('שחזור גיבוי', 'מאיפה לשחזר?', [
      { label: 'מקובץ של גיבוי נייד', value: 'file', cls: 'pri' },
      { label: 'מתיקייה של עותקים', value: 'folder' }
    ])
    if (!from) return
    if (from === 'folder') return (await import('../ui/folderbackup.js')).restoreFromFolder()
  }
  const f = await pickFileInput('.kybackup')
  if (!f || restoring) return
  restoring = true
  try {
    const a = await readLibrary(f)
    if (a.format !== 'ktav-library' || a.version !== 1 || !Array.isArray(a.books)) throw Error('פורמט גיבוי לא מוכר')
    const staged = a.books.map(b => ({
      p: parseFile(b.json),
      versions: b.versions.map(v => {
        parseFile(v.json)
        return v
      })
    }))
    const journal =
      disk.on && userPrefs.prefs.resumeRestore !== false
        ? await prepareRestore(diskApi, await f.arrayBuffer(), staged.length)
        : null
    if (
      !(await confirmDlg(
        'שחזור גיבוי',
        journal?.resuming
          ? 'השחזור הקודם נקטע. להמשיך מאותו קובץ ולשמור שינויים בטיוטות שכבר שוחזרו?'
          : staged.length + ' חיבורים ייפתחו כעותקים חדשים. החיבורים הקיימים יישמרו.',
        'שחזור'
      ))
    )
      return
    const copies = staged.map(({ p, versions }, i) => {
      p.meta.title += ' (שחזור)'
      const tab = makeTab(p.doc, p.meta, {
        docId: journal?.ids[i] || newId('d'),
        orphans: p.orphans,
        dirty: true,
        wordPkg: p.wordPkg || null,
        wordFile: p.wordFile || null
      })
      const json = JSON.stringify(serializeTab(tab))
      const draft = {
        docId: tab.docId,
        title: tab.meta.title,
        json,
        modified: new Date().toISOString(),
        fileName: null,
        dirtyFile: true
      }
      return { tab, draft, versions }
    })
    let opened = copies
    if (journal) opened = await journal.run(store, copies)
    else await store.restoreBooks(copies)
    opened.forEach(({ tab }, i) => addTab(tab, i === opened.length - 1, false))
    services.toast(
      journal?.resuming
        ? 'השחזור הושלם. כל החיבורים זמינים ברשימת הטיוטות.'
        : 'השחזור הושלם. שמרו עותקים לקובץ לפי הצורך.'
    )
  } catch (e) {
    services.toast('השחזור נעצר: ' + e.message)
  } finally {
    restoring = false
  }
}
function comparisonUnits(doc) {
  const units = new Map()
  let heading = ''
  doc.descendants(node => {
    if (!node.attrs.id || !(node.isTextblock || node.type.name === 'note')) return true
    let text = ''
    const children = []
    node.forEach(child => {
      if (child.isText) text += child.text
      else if (child.type.name !== 'list_mark') text += child.type.name === 'hard_break' ? '\n' : '⁕'
      children.push(child.type.name === 'note' ? { anchor: child.attrs.id } : child.toJSON())
    })
    if (node.type.name === 'heading') heading = text
    const kind = node.type.name === 'note' ? 'ביאור' : node.type.name === 'heading' ? 'כותרת' : 'פסקה'
    units.set(node.attrs.id, {
      text,
      note: node.type.name === 'note',
      label: [kind, heading].filter(Boolean).join(' · '),
      // פריט שרק המספר שלו זז, כי נוסף אחד לפניו, לא השתנה
      signature: JSON.stringify([node.type.name, node.attrs, children], (key, value) =>
        key === 'li' && value ? { ...value, label: undefined } : value
      )
    })
    return true
  })
  return units
}

/** הקטעים של המסמך הקודם במזהים של הנוכחי. לשני קבצים שאין להם מזהים משותפים (Word, חיבור אחר) – התאמה לפי הטקסט,
 * ואז רק הטקסט מושווה: עיצוב של קובץ אחר שונה תמיד @param {Map<string, any>} old @param {Map<string, any>} now */
function alignUnits(old, now) {
  const shared = [...old.keys()].filter(id => now.has(id)).length
  if (shared * 2 >= Math.min(old.size, now.size)) return old
  const [before, after] = [[...old.values()], [...now.entries()]]
  const twin = new Map(
    matchBlocks(
      before,
      after.map(([, unit]) => unit)
    )
  )
  return new Map(
    before.map((unit, i) => {
      const match = twin.has(i) ? after[twin.get(i)] : null
      if (!match) return ['old:' + i, unit]
      return [match[0], unit.text === match[1].text ? { ...unit, signature: match[1].signature } : unit]
    })
  )
}

/** מעבר לקטע בחיבור הנוכחי @param {string} id */
function showUnit(id) {
  const { view } = docState
  /** @type {any} */
  let at = null
  view.state.doc.descendants((node, pos) => {
    if (node.attrs.id === id) at = { node, pos }
    return !at
  })
  if (!at) return
  if (['pages', 'notes'].includes(userPrefs.prefs.view)) services.ui.setView('write')
  if (at.node.type.name === 'note') return openNoteById(id)
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, at.pos + 1)).scrollIntoView())
  view.focus()
}

// מציאת רצפי מילים זהים באמצע שנערך. בפסקאות ארוכות מאוד גודל הטבלה מוגבל.
function markedLine(before, after, tag) {
  const tokens = s => s.match(/\s+|\S+/gu) || []
  const a = tokens(before),
    b = tokens(after)
  let start = 0,
    tail = 0
  while (start < Math.min(a.length, b.length) && a[start] === b[start]) start++
  while (tail < Math.min(a.length, b.length) - start && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++
  const x = a.slice(start, a.length - tail),
    y = b.slice(start, b.length - tail)
  const line = el('p', {}, a.slice(0, start).join(''))
  const keep = new Set()
  if (x.length && y.length && x.length * y.length <= 160000) {
    const stride = y.length + 1,
      matrix = new Uint32Array((x.length + 1) * stride)
    for (let i = x.length - 1; i >= 0; i--)
      for (let j = y.length - 1; j >= 0; j--) {
        const k = i * stride + j
        matrix[k] = x[i] === y[j] ? 1 + matrix[k + stride + 1] : Math.max(matrix[k + stride], matrix[k + 1])
      }
    let i = 0,
      j = 0
    while (i < x.length && j < y.length) {
      if (x[i] === y[j]) {
        keep.add(i)
        i++
        j++
      } else if (matrix[(i + 1) * stride + j] >= matrix[i * stride + j + 1]) i++
      else j++
    }
  }
  for (let i = 0; i < x.length;) {
    const same = keep.has(i)
    let end = i + 1
    while (end < x.length && keep.has(end) === same) end++
    const text = x.slice(i, end).join('')
    line.append(same ? text : el(tag, {}, text))
    i = end
  }
  line.append(a.slice(a.length - tail).join(''))
  return line
}

/** הצד השני של ההשוואה: קובץ רושם – עם ההגדרות שלו; Word, RTF וטקסט – התוכן בלבד @param {File} file */
async function readOther(file) {
  if ((await kindOf(file)) !== 'ktav') return readContent(file).then(content => content && { doc: content.doc })
  const opened = await unlockFile(await file.text(), file.name)
  return opened && parseFile(opened.text)
}

export async function compare(selectedId) {
  const tab = docState.tab
  const current = docState.view.state.doc
  const currentOrphans = JSON.stringify(serializeTab(tab, docState.view.state).orphans)
  const meta = JSON.parse(JSON.stringify(tab.meta))
  let versions = []
  try {
    versions =
      userPrefs.prefs.compactHistory === false ? await store.versions(tab.docId) : await store.versionIndex(tab.docId)
  } catch {
    services.toast('גרסאות מקומיות אינן זמינות. אפשר להשוות לקובץ.')
  }
  if (docState.tab !== tab) return
  const now = comparisonUnits(current)
  const d = dialog({
    title: 'השוואת גרסאות · ' + meta.title,
    body: host => {
      const select = el('select', { class: 'rsel', 'aria-label': 'נקודת שחזור להשוואה' })
      const report = el('div', { class: 'rev-report' })
      const summary = el('p', { role: 'status' })
      const download = el(
        'button',
        {
          class: 'btn',
          disabled: true,
          onclick: () => {
            report.classList.add('as-text') // בלי הכפתורים
            const text = report.innerText
            report.classList.remove('as-text')
            downloadText(
              'השוואת גרסאות.txt',
              meta.title + '\n' + sourceLabel + '\n' + summary.textContent + '\n\n' + text,
              'text/plain'
            )
          }
        },
        'הורדת דוח השוואה'
      )
      let sourceLabel = ''
      function draw(parsed) {
        download.disabled = false
        report.replaceChildren()
        const old = alignUnits(comparisonUnits(parsed.doc), now)
        const oldOrder = [...old.keys()].filter(id => now.has(id))
        const newOrder = [...now.keys()].filter(id => old.has(id))
        const orderChanged = oldOrder.some((id, index) => newOrder[index] !== id)
        let added = 0,
          removed = 0,
          changed = 0
        for (const id of new Set([...old.keys(), ...now.keys()])) {
          const a = old.get(id),
            b = now.get(id)
          if (a && b && a.signature === b.signature) continue
          const row = el('section', {}, el('strong', {}, (b || a).label))
          if (b) row.append(el('button', { class: 'btn sm rev-go', onclick: () => (d.close(), showUnit(id)) }, 'מעבר'))
          if (!a) {
            added++
            row.append(el('p', {}, 'נוסף: ', el('ins', {}, b.text)))
          } else if (!b) {
            removed++
            row.append(el('p', {}, 'הוסר: ', el('del', {}, a.text)))
          } else {
            changed++
            if (a.text === b.text) row.append(el('p', {}, 'השתנו עיצוב, מאפיינים או עוגנים.'), el('p', {}, b.text))
            else
              row.append(
                el('small', {}, 'קודם'),
                markedLine(a.text, b.text, 'del'),
                el('small', {}, 'כעת'),
                markedLine(b.text, a.text, 'ins')
              )
          }
          report.append(row)
        }
        if (orderChanged) {
          const index = oldOrder.findIndex((id, i) => id !== newOrder[i])
          const fragment = unit => unit.label + ' · ' + unit.text.slice(0, 80)
          report.append(
            el(
              'section',
              {},
              el('strong', {}, 'סדר הקטעים המשותפים השתנה'),
              el('p', {}, 'במיקום הראשון שהשתנה הופיע קודם: ' + fragment(old.get(oldOrder[index]))),
              el('p', {}, 'כעת מופיע: ' + fragment(now.get(newOrder[index])))
            )
          )
        }
        const orphansChanged = !!parsed.meta && JSON.stringify(parsed.orphans) !== currentOrphans
        if (orphansChanged) report.append(el('section', {}, el('strong', {}, 'רשימת הביאורים המנותקים השתנתה')))
        const fields = {
          title: 'שם החיבור',
          systems: 'מערכות ביאור',
          styles: 'סגנונות',
          layout: 'עימוד',
          layouts: 'תבניות',
          settings: 'הגדרות',
          profiles: 'פרופילי הפקה',
          profile: 'פרופיל פעיל'
        }
        // editStd הוא סימון פנימי (המרה חד־פעמית של צורת העריכה) – לא שינוי הגדרות
        const cmp = (key, v) => JSON.stringify(key === 'settings' && v ? { ...v, editStd: undefined } : v)
        const changes = Object.entries(parsed.meta ? fields : {})
          .filter(([key]) => cmp(key, parsed.meta[key]) !== cmp(key, meta[key]))
          .map(([, label]) => label)
        if (changes.length)
          report.append(el('section', {}, el('strong', {}, 'הגדרות שהשתנו'), el('p', {}, changes.join(' · '))))
        summary.textContent =
          'נוספו ' + added + ' · הוסרו ' + removed + ' · נערכו ' + changed + ' · שינויי הגדרות ' + changes.length
      }
      let request = 0
      async function drawVersion() {
        const id = ++request
        download.disabled = true
        report.replaceChildren()
        summary.textContent = ''
        const v = versions.find(v => v.vid === Number(select.value))
        if (v) {
          try {
            const rec = await selectedVersion(store, v, tab.docId)
            if (request !== id || docState.tab !== tab) return
            sourceLabel = v.label + ' · ' + new Date(v.time).toLocaleString('he-IL')
            draw(parseFile(rec.json))
          } catch (e) {
            if (request !== id) return
            download.disabled = true
            summary.textContent = e.message
            report.replaceChildren()
          }
        }
      }
      for (const v of versions.reverse())
        select.append(el('option', { value: v.vid }, v.label + ' · ' + new Date(v.time).toLocaleString('he-IL')))
      if (versions.some(v => v.vid === selectedId)) select.value = selectedId
      select.onchange = drawVersion
      const file = el(
        'button',
        {
          class: 'btn',
          onclick: async () => {
            const f = await pickFileInput(READABLE)
            if (!f) return
            const id = ++request
            download.disabled = true
            report.replaceChildren()
            summary.textContent = ''
            try {
              const parsed = await readOther(f)
              if (!parsed || request !== id || docState.tab !== tab) return
              select.selectedIndex = -1
              sourceLabel = f.name
              draw(parsed)
              summary.prepend(f.name + ' · ')
            } catch (e) {
              if (request !== id) return
              services.toast('ההשוואה נכשלה: ' + e.message)
            }
          }
        },
        'השוואה לקובץ…'
      )
      if (versions.length) host.append(select)
      host.append(file, download, summary, report)
      if (versions.length) drawVersion()
      else summary.textContent = 'בחרו קובץ להשוואה: גרסה קודמת של החיבור, מסמך Word או טקסט.'
    },
    buttons: [{ label: 'סגירה' }]
  })
}
