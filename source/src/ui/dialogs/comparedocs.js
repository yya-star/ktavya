// @ts-check
// החלונות "השוואת מסמכים" ו"שילוב תיקונים", כמו ב־Word: בחירת המסמכים והאפשרויות, ובסוף מסמך חדש שבו כל הבדל הוא שינוי
// שאפשר לקבל או לדחות. ההשוואה עצמה – editor/compare; הסיכום – comparesummary.js.
import { services } from '../../ctx/services.js'
import { authorName } from '../../doc/author.js'
import { mergeCopies, originalOf } from '../../editor/compare/index.js'
import { authorLabel } from '../../editor/track/dispatch.js'
import { setDisplay } from '../../editor/track/display.js'
import { hasChanges } from '../../editor/track/resolve.js'
import { openDocuments, readDocument, reviewerOf, savedVersions } from '../../io/fileops/comparesource.js'
import { READABLE } from '../../io/fileops/foreign.js'
import { addTab, makeTab } from '../../io/fileops.js'
import { pickFileInput } from '../../io/storage.js'
import { el } from '../../util.js'
import { dialog } from '../dom.js'
import { hint, row, sel, stop } from './actionForm.js'
import { chk, txt } from './controls.js'
import { compareSummary } from './comparesummary.js'

/** @typedef {import('../../io/fileops/comparesource.js').Document} Document */
/** @typedef {{ documents: import('../../io/fileops/comparesource.js').Choice[], versions: import('../../io/fileops/comparesource.js').Choice[] }} Choices */

const PICK = 'בחירת מסמך…'
let picked = 0

/** בורר של מסמך אחד: פתוח, גרסה שמורה או קובץ
 * @param {Choices} choices @param {{ start?: string, versions?: boolean, empty?: string }} [how] */
function documentPicker(choices, { start = '', versions = false, empty = PICK } = {}) {
  /** @type {import('../../io/fileops/comparesource.js').Choice[]} */
  const files = []
  const list = () => [...choices.documents, ...choices.versions, ...files]
  const options = items => items.map(({ key, label }) => el('option', { value: key }, label)),
    group = (label, items) => (items.length ? [el('optgroup', { label }, ...options(items))] : [])
  const select = el('select', { class: 'cmp-doc' })
  const fill = value => {
    select.replaceChildren(
      el('option', { value: '' }, empty),
      ...group('מסמכים פתוחים', choices.documents),
      ...group('קבצים', files),
      ...(versions ? group('גרסאות שמורות של החיבור הנוכחי', choices.versions) : [])
    )
    select.value = value
  }
  fill(start)
  const browse = el(
    'button',
    {
      type: 'button',
      class: 'btn',
      onclick: async () => {
        const file = await pickFileInput(READABLE)
        if (!file) return
        const key = 'file:' + ++picked
        files.push({ key, label: file.name, load: () => readDocument(file) })
        fill(key)
      }
    },
    'קובץ…'
  )
  return {
    box: el('div', { class: 'cmp-pick' }, select, browse),
    get value() {
      return select.value
    },
    choice: () => list().find(({ key }) => key === select.value) || null,
    /** מחליף את הבחירה בין שני בוררים, גם של קבצים @param {any} other */
    swap(other) {
      const mine = this.choice(),
        theirs = other.choice()
      this.take(theirs)
      other.take(mine)
    },
    /** @param {import('../../io/fileops/comparesource.js').Choice | null} choice */
    take(choice) {
      if (choice && !list().includes(choice)) files.push(choice)
      fill(choice?.key || '')
    }
  }
}

/** מה לא נחשב הבדל, ולפי מה העיצוב @param {[string, string][]} looks @param {string} look */
function optionFields(looks, look) {
  /** @type {import('../../editor/compare/index.js').Options} */
  const options = {}
  const state = { options, look }
  const ignore = (key, label) => chk(false, on => (options[key] = on), label)
  const lookSelect = sel(looks, look, value => (state.look = value))
  return {
    state,
    lookSelect,
    rows: [
      ...row(
        'לא להתייחס להבדלים של',
        el(
          'div',
          { class: 'cmp-ignore' },
          ignore('ignoreSpace', 'רווחים'),
          ignore('ignoreNikud', 'ניקוד וטעמים'),
          ignore('ignoreCase', 'אותיות גדולות וקטנות')
        )
      ),
      ...row(
        'סימון ההבדלים',
        sel(
          [
            ['words', 'מילים שלמות'],
            ['letters', 'אותיות']
          ],
          'words',
          value => (options.letters = value === 'letters')
        )
      ),
      ...row('העיצוב וההגדרות לפי', lookSelect)
    ]
  }
}

const NOT_TRACKED = 'הבדלי עיצוב אינם מסומנים, והם מנויים בסיכום. שינויים שכבר נרשמו במסמכים נחשבים כאילו התקבלו.'

/** החלון: עד שההשוואה מסתיימת הוא נשאר פתוח, וסגירה מפסיקה אותה
 * @param {string} title @param {string} action @param {Node[]} body
 * @param {(signal: AbortSignal) => Promise<boolean | (() => void)>} work פתיחת התוצאה; אחרת – חסר משהו */
function compareBox(title, action, body, work) {
  const status = el('p', { class: 'hint cmp-status', role: 'status' })
  const cancel = new AbortController()
  let busy = false
  const box = dialog({
    title,
    size: 'mid cmp-dlg',
    body: el('div', {}, ...body, status),
    onClose: () => cancel.abort(),
    buttons: [
      {
        label: action,
        cls: 'pri',
        click: async () => {
          if (busy) return false
          busy = true
          status.textContent = 'קורא ומשווה את המסמכים…'
          /** @type {boolean | (() => void)} */
          let open = false
          try {
            open = await work(cancel.signal)
          } catch (e) {
            if (!cancel.signal.aborted) {
              services.logError?.(e, 'compare')
              stop('ההשוואה נכשלה: ' + e.message)
            }
          }
          busy = false
          status.textContent = ''
          if (typeof open !== 'function' || cancel.signal.aborted) return false
          box.close()
          open()
          return false
        }
      },
      { label: 'ביטול' }
    ]
  })
}

/** @param {any[]} pickers @returns {Promise<Document[] | null>} */
async function loadAll(pickers) {
  const out = []
  for (const picker of pickers) {
    const document = await picker.choice().load()
    if (!document) return null
    out.push(document)
  }
  return out
}

/** פותח את המסמך המאוחד עם רשימת השינויים, ומעליו הסיכום
 * @param {string} title @param {import('../../editor/compare/index.js').Merged} merged @param {any[]} orphans
 * @param {{ handle: any, text: string } | null} [target] הקובץ שאליו התוצאה נשמרת, ותוכנו עכשיו */
export const openMerged =
  (title, merged, orphans, target = null) =>
  () => {
    if (hasChanges(merged.doc)) {
      merged.meta.title = title
      setDisplay('all')
      const tab = makeTab(merged.doc, merged.meta, { dirty: true, orphans })
      if (target) {
        tab.handle = target.handle
        tab.fileName = target.handle.name
        tab.lastWritten = target.text
        // בלי שמירה אוטומטית לקובץ עד שהמשתמש עובר על השינויים
        tab.restoredDirty = true
      }
      addTab(tab)
      services.ui.sidePane('changes')
    }
    compareSummary(title, merged)
  }

const choicesNow = async () => ({ documents: openDocuments(), versions: await savedVersions().catch(() => []) })

export async function compareDocuments() {
  const choices = await choicesNow(),
    [current, other] = choices.documents
  const original = documentPicker(choices, { start: other?.key, versions: true }),
    revised = documentPicker(choices, { start: current?.key })
  const author = txt(authorName(), () => {}, { placeholder: 'לפי המסמך המתוקן' })
  const swap = el(
    'button',
    { type: 'button', class: 'btn sm', onclick: () => original.swap(revised) },
    'החלפה בין המסמכים'
  )
  const { state, rows } = optionFields(
    [
      ['0', 'המסמך המתוקן'],
      ['-1', 'המסמך המקורי']
    ],
    '0'
  )
  compareBox(
    'השוואת מסמכים',
    'השוואה',
    [
      el(
        'div',
        { class: 'frm' },
        ...row('המסמך המקורי', original.box),
        ...row('המסמך המתוקן', revised.box),
        el('span'),
        swap,
        ...row('ההבדלים יסומנו בשם', author),
        ...rows
      ),
      hint('נוצר מסמך חדש שבו כל הבדל מסומן כשינוי, ואפשר לקבל או לדחות כל אחד. ' + NOT_TRACKED)
    ],
    async signal => {
      if (!original.choice() || !revised.choice()) return stop('יש לבחור שני מסמכים: המקורי והמתוקן.')
      if (original.value === revised.value) return stop('נבחר אותו מסמך פעמיים.')
      const documents = await loadAll([original, revised])
      if (!documents) return false
      const [was, now] = documents,
        look = Number(state.look)
      const merged = await mergeCopies(
        was,
        [{ source: now, author: authorLabel(author.value.trim() || reviewerOf(now)) }],
        { options: state.options, look, signal }
      )
      return openMerged('השוואה – ' + now.title, merged, (look < 0 ? was : now).orphans)
    }
  )
}

const MOST = 6

export async function combineDocuments() {
  const choices = await choicesNow(),
    keys = choices.documents.map(({ key }) => key)
  const original = documentPicker(choices, { versions: true, empty: 'לפי השינויים שנרשמו בעותקים' })
  /** @type {{ picker: ReturnType<typeof documentPicker>, author: HTMLInputElement }[]} */
  const copies = []
  const { state, rows, lookSelect } = optionFields([['-1', 'המסמך המקורי']], '-1')
  const add = start => {
    const n = copies.length + 1,
      copy = {
        picker: documentPicker(choices, { start }),
        author: txt('', () => {}, { placeholder: 'לפי העותק', 'aria-label': 'שם המתקן של עותק ' + n })
      }
    copies.push(copy)
    beside.before(...row('עותק מתוקן ' + n, copy.picker.box), ...row('שם המתקן', copy.author))
    lookSelect.append(el('option', { value: String(n - 1) }, 'עותק מתוקן ' + n))
    beside.hidden = more.hidden = n === MOST
  }
  const more = el('button', { type: 'button', class: 'btn sm', onclick: () => add('') }, 'הוספת עותק')
  const beside = el('span'),
    form = el('div', { class: 'frm' }, ...row('המסמך המקורי', original.box), beside, more, ...rows)
  add(keys[0])
  add(keys[1])
  compareBox(
    'שילוב תיקונים',
    'שילוב',
    [form, hint('נוצר מסמך חדש עם התיקונים של כולם על אותו מקור, וכל תיקון מסומן בשם המתקן שלו. ' + NOT_TRACKED)],
    async signal => {
      const used = copies.filter(({ picker }) => picker.choice())
      if (used.length < 2) return stop('יש לבחור לפחות שני עותקים מתוקנים.')
      if (new Set([original.value, ...used.map(({ picker }) => picker.value)]).size <= used.length)
        return stop('אותו מסמך נבחר פעמיים.')
      const documents = await loadAll(used.map(({ picker }) => picker))
      if (!documents) return false
      const [chosen] = original.choice() ? (await loadAll([original])) || [] : [documents.map(originalOf).find(Boolean)]
      if (!chosen)
        return original.choice()
          ? false
          : stop('באף אחד מהעותקים אין שינויים שנרשמו במעקב. יש לבחור גם את המסמך המקורי.')
      const names = documents.map((copy, i) => used[i].author.value.trim() || reviewerOf(copy) || 'מתקן ' + (i + 1))
      const look = state.look === '-1' ? -1 : used.indexOf(copies[Number(state.look)])
      const merged = await mergeCopies(
        chosen,
        documents.map((source, i) => ({
          source,
          author: names.indexOf(names[i]) === i ? names[i] : `${names[i]} (${i + 1})`
        })),
        { options: state.options, look, signal }
      )
      return openMerged('שילוב תיקונים – ' + chosen.title, merged, (look < 0 ? chosen : documents[look]).orphans)
    }
  )
}
