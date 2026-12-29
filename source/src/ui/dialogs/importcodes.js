// @ts-check
// ייבוא קבצים עם קודים (קובץ › ייבוא קבצים עם קודים): קובץ אחד או כמה, שהוקלדו בהם סימונים לעימוד. החלון מראה איזה קודים
// נמצאו, המשתמש קובע מה כל אחד מסמן, והתוצאה היא חיבור חדש אחד. קובץ של ביאורים משתבץ בתוך הטקסט (codes/place.js).
// פתיחה רגילה של קובץ לא מחפשת קודים
import { el, newId } from '../../util.js'
import { userPrefs } from '../../ctx/prefs.js'
import { schema } from '../../doc/schema.js'
import { newDocMeta, renameSystem } from '../../doc/model.js'
import { readDocx } from '../../io/docx.js'
import { makeTab, addTab } from '../../io/fileops.js'
import { pickFiles, fileOrder, joinDocs } from '../../io/mergedocx.js'
import { scanCodes, suggestActions } from '../../io/codes/scan.js'
import { convertCodes } from '../../io/codes/convert.js'
import { placeNotes, shareStyles } from '../../io/codes/place.js'
import { dialog, promptDlg, confirmDlg, toast } from '../dom.js'
import { sel, txt, chk } from './controls.js'

const KINDS = [
  ['keep', 'לא קוד – להשאיר בטקסט'],
  ['style', 'תחילת סגנון טקסט'],
  ['bold', 'תחילת הדגשה'],
  ['end', 'סוף הקטע'],
  ['h1', 'כותרת 1'],
  ['h2', 'כותרת 2'],
  ['h3', 'כותרת 3'],
  ['h4', 'כותרת 4'],
  ['siman', 'כותרת 2, עם המילה "סימן"'],
  ['label', 'אות בראש הפסקה הבאה (סעיף, ס״ק)'],
  ['note', 'תחילת הערה'],
  ['variant', 'חילופי נוסח – להערה'],
  ['skip', 'תחילת קטע למחיקה'],
  ['del', 'למחוק את הקוד']
]
// הקוד שבראש הדוגמה מוצג משמאל לימין, כדי ש־</b> לא יתפרק בתוך העברית
const sampleOf = ({ code, sample }) =>
  sample.startsWith(code) ? [el('bdi', { dir: 'ltr' }, code), sample.slice(code.length)] : [sample]
const kindOf = act => act.split(':')[0]
const valueOf = act => act.slice(kindOf(act).length + 1)

/** טקסט מקובץ: UTF-8 או UTF-16, ואם אינו תקין – הקידוד העברי הישן של Windows @param {ArrayBuffer} buffer */
export function decodeText(buffer) {
  const b = new Uint8Array(buffer)
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b)
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b)
  } catch (e) {
    return new TextDecoder('windows-1255').decode(b)
  }
}

/** @param {File} file */
async function readPart(file) {
  const data = await file.arrayBuffer()
  if (/\.docx$/i.test(file.name)) return readDocx(data)
  const lines = decodeText(data)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter(t => t.trim())
  const block = t => schema.nodes.paragraph.create({ id: newId('b') }, schema.text(t.replace(/\t/g, ' ')))
  return { doc: schema.nodes.doc.create(null, lines.length ? lines.map(block) : [block(' ')]) }
}

/** ההתאמות שנשמרו, לפי שם @returns {Record<string, Record<string, string>>} */
const saved = () => userPrefs.prefs.codeMaps || {}
const familiar = () => new Set(Object.values(saved()).flatMap(m => Object.keys(m).filter(code => m[code] !== 'keep')))

/** @typedef {{ name: string, r: any, sys?: string, map?: Record<string, string> }} Source
 * sys – הקובץ הוא של ביאורים, וזה סוג ההערה שלהם; map – התאמה של הקובץ הזה, במקום זו של כולם */

/** @param {Source[]} parts @param {Record<string, string>} map @param {{ clean?: boolean, empty?: boolean, pageBreak?: boolean, before?: boolean, names?: Record<string, string> }} [opts]
 * before – הציון של ביאור עומד לפני המילה; names – שמות לסוגי ההערות
 * @returns {{ doc: any, meta: any, issues: string[], done: number, placed: number, guessed: number, left: number }} */
export function importCodes(
  parts,
  map,
  { clean = true, empty = false, pageBreak = true, before = false, names = {} } = {}
) {
  const issues = []
  let done = 0
  // קודים צמודים וקודים סוגרים נקבעים לפי כל הקבצים שיש להם אותה התאמה
  const pairsOf = memo(own => {
    /** @type {Record<string, string>} */
    const pairs = {}
    const same = parts.filter(p => (p.map || map) === own).map(p => p.r)
    for (const c of scanCodes(same, new Set(Object.keys(own)))) if (c.pair) pairs[c.pair] = c.code
    return pairs
  })
  const ready = parts.map(({ name, r, sys, map: own = map }) => {
    const got = convertCodes({ ...r, name: parts.length > 1 ? name : '' }, own, { clean, empty, pairs: pairsOf(own) })
    issues.push(...got.issues)
    done += got.done
    return { name, sys, labels: got.labels, r: { ...r, doc: got.doc, textStyles: got.textStyles } }
  })
  const mains = ready.filter(p => !p.sys),
    kinds = [...new Set(ready.flatMap(p => p.sys || []))]
  if (!kinds.length || !mains.length)
    return { ...joinDocs(ready, { pageBreak }), issues, done, placed: 0, guessed: 0, left: 0 }

  const asPart = p => ({
      name: p.name.replace(/\.(docx|txt)$/i, ''),
      doc: p.r.doc,
      textStyles: p.r.textStyles,
      labels: p.labels
    }),
    text = mains.map(asPart),
    notes = kinds.map(sys => ({ sys, name: names[sys]?.trim(), parts: ready.filter(p => p.sys === sys).map(asPart) }))
  shareStyles([...text, ...notes.flatMap(n => n.parts)])
  const { docs, systems, ...got } = placeNotes(text, notes, { before })
  const whole = joinDocs(
    mains.map((p, i) => ({ name: p.name, r: { ...p.r, doc: docs[i], textStyles: text[i].textStyles } })),
    { pageBreak }
  )
  for (const { sys, name } of notes) {
    const s = whole.meta.systems.find(x => x.id === sys)
    if (!s) continue
    if (name || systems[sys].title) renameSystem(whole.meta, sys, name || systems[sys].title)
    if (systems[sys].reset) s.reset = systems[sys].reset
  }
  return { ...whole, ...got, issues: [...issues, ...got.issues], done }
}
const memo = make => {
  const kept = new Map()
  return key => {
    if (!kept.has(key)) kept.set(key, make(key))
    return kept.get(key)
  }
}

function report({ issues, done, placed, guessed, left }) {
  const count = n => (n === 1 ? 'ביאור אחד' : n + ' ביאורים')
  const sum = [
    'הומרו ' + done + ' קודים.',
    placed ? 'שובצו במקומם: ' + count(placed) + (guessed ? ' (במקום משוער: ' + guessed + ')' : '') + '.' : '',
    left ? 'נכתבו בסוף החיבור, כי לא נמצא מקומם: ' + count(left) + '.' : ''
  ]
    .filter(Boolean)
    .join(' ')
  if (!issues.length) return toast(sum + ' החיבור חדש ועדיין לא נשמר', [], 7000)
  const list = el('textarea', { class: 'codes-issues', readonly: true, rows: 12, dir: 'rtl' }, issues.join('\n'))
  dialog({
    title: 'הקבצים יובאו',
    body: el(
      'div',
      {},
      el('p', {}, sum + ' ' + (issues.length === 1 ? 'מקום אחד' : issues.length + ' מקומות') + ' כדאי לבדוק:'),
      list
    ),
    buttons: [
      {
        label: 'העתקת הרשימה',
        click: () => {
          navigator.clipboard?.writeText(issues.join('\n')).then(
            () => toast('הרשימה הועתקה'),
            () => toast('ההעתקה לא הצליחה')
          )
          return false
        }
      },
      { label: 'סגירה', cls: 'pri' }
    ]
  })
}

/** @param {File[]} [files] */
export async function importCodesDialog(files) {
  files = files || (await pickFiles('.docx,.txt'))
  if (!files?.length) return
  /** @type {Map<File, any>} */
  const read = new Map()
  for (const f of files) {
    try {
      read.set(f, await readPart(f))
    } catch (e) {
      toast('לא ניתן לקרוא את "' + f.name + '": ' + (e.message || e))
      return
    }
  }
  const opts = { clean: true, empty: false, pageBreak: true, before: false, apart: false }
  const systems = newDocMeta('').systems.map(s => [s.id, s.name])
  /** @type {Map<File, string>} קובץ של ביאורים ← סוג ההערה שלו */
  const roles = new Map()
  /** @type {Record<string, string>} */
  const names = {}
  /** @typedef {{ title: string, files: File[], codes: import('../../io/codes/scan.js').CodeInfo[], map: Record<string, string>, chosen: string }} Group */
  /** @type {Group[]} קבצים שיש להם אותם קודים: כל הטקסט יחד וכל סוג ביאור לבדו, או כל קובץ לבדו */
  let groups = []
  /** @type {Group} */
  let now
  let codes = []
  /** @type {Record<string, string>} */
  let map = {}
  let chosen = ''
  const table = el('div', { class: 'codes-box' }),
    choice = el('div', { class: 'codes-choice' }),
    which = el('div', { class: 'codes-choice' }),
    notesRow = el('div', { class: 'codes-choice' })

  const sysName = id => names[id]?.trim() || systems.find(s => s[0] === id)?.[1] || id
  const parts = () =>
    order.list.map(f => ({
      name: f.name,
      r: read.get(f),
      sys: roles.get(f),
      map: groups.find(g => g.files.includes(f))?.map
    }))
  // התאמה שמורה מתאימה כשהיא מכירה את כל הקודים שרושם מציע לטפל בהם
  const fitting = list =>
    Object.keys(saved()).find(name => list.every(c => saved()[name][c.code] || suggestActions(list)[c.code] === 'keep'))
  const mapping = (list, name) => {
    const base = suggestActions(list)
    return Object.fromEntries(list.map(c => [c.code, saved()[name]?.[c.code] || base[c.code]]))
  }
  const show = group => {
    now = group
    codes = group.codes
    map = group.map
    chosen = group.chosen
    render()
  }
  const load = name => {
    now.chosen = name && saved()[name] ? name : ''
    now.map = mapping(now.codes, now.chosen)
    show(now)
  }
  /** סריקה מחדש אחרי שינוי בקבצים. קבוצה שלא השתנתה שומרת את מה שכבר נקבע בה */
  const scan = () => {
    const before = groups,
      keyOf = f => (opts.apart ? f : roles.get(f) || ''),
      keys = [...new Set(order.list.map(keyOf))]
    groups = keys.map(key => {
      const list = order.list.filter(f => keyOf(f) === key),
        same = before.find(g => g.files.length === list.length && g.files.every(f => list.includes(f)))
      const title = opts.apart ? list[0].name : key ? sysName(key) : 'הטקסט'
      if (same) return Object.assign(same, { title })
      const found = scanCodes(
          list.map(f => read.get(f)),
          familiar()
        ),
        name = fitting(found) || ''
      return { title, files: list, codes: found, map: mapping(found, name), chosen: name }
    })
    renderNotes()
    if (groups.length) show(groups.includes(now) ? now : groups[0])
  }
  /** לכל סוג ביאור שנבחר: השם שלו, ואיפה עומד הציון */
  const renderNotes = () => {
    const used = [...new Set(order.list.flatMap(f => roles.get(f) || []))]
    notesRow.hidden = !used.length
    notesRow.replaceChildren(
      ...used.map(id => {
        const field = txt(names[id] || '', v => (names[id] = v), { placeholder: sysName(id) })
        field.addEventListener('input', () => (names[id] = field.value))
        return el('label', {}, 'שם הביאור (' + systems.find(s => s[0] === id)?.[1] + ') ', field)
      }),
      ...(used.length ? [chk(opts.before, v => (opts.before = v), 'הציון לפני המילה')] : [])
    )
  }
  const roleSel = f => {
    const s = sel([['', 'טקסט'], ...systems.map(([id, name]) => [id, 'ביאור: ' + name])], roles.get(f) || '', v => {
      if (v) roles.set(f, v)
      else roles.delete(f)
      scan()
    })
    s.setAttribute('aria-label', 'מה יש בקובץ ' + f.name)
    return s
  }

  const codeRow = c => {
    const act = map[c.code],
      kind = kindOf(act)
    const set = v => {
      map[c.code] = v
      const fresh = codeRow(c)
      line.replaceWith(fresh)
      fresh.querySelector('select')?.focus()
    }
    const what = sel(KINDS, kind, v =>
      set(
        v === 'style'
          ? 'style:' + (c.word || 'קוד ' + c.code)
          : v === 'note'
            ? 'note:s1'
            : v === 'variant'
              ? 'variant:s4'
              : v
      )
    )
    what.setAttribute('aria-label', 'מה מסמן ' + c.code)
    let more = null
    if (kind === 'style') {
      more = txt(valueOf(act), v => (map[c.code] = 'style:' + (v.trim() || 'קוד ' + c.code)), {
        'aria-label': 'שם הסגנון'
      })
      // לחיצה על "ייבוא" מיד אחרי ההקלדה
      more.addEventListener('input', () => (map[c.code] = 'style:' + (more.value.trim() || 'קוד ' + c.code)))
    } else if (kind === 'note' || kind === 'variant') {
      more = sel(systems, valueOf(act) || 's4', v => (map[c.code] = kind + ':' + v))
      more.setAttribute('aria-label', 'סוג ההערה')
    } else if (kind === 'end' && c.closes)
      more = el('span', { class: 'hint' }, 'סוגר את ', el('bdi', { dir: 'ltr' }, c.closes))
    const line = el(
      'tr',
      { 'data-code': c.code },
      el('td', {}, el('code', { dir: 'ltr' }, c.code)),
      el('td', { class: 'num' }, String(c.count)),
      el('td', { class: 'codes-sample', title: c.sample }, ...sampleOf(c)),
      el('td', {}, what),
      el('td', {}, more)
    )
    return line
  }
  const render = () => {
    const names = Object.keys(saved())
    const pick = sel([['', 'ההצעה של רושם'], ...names.map(n => [n, n])], chosen, load)
    pick.setAttribute('aria-label', 'התאמה')
    choice.replaceChildren(
      el('span', {}, 'התאמה:'),
      pick,
      el('button', { class: 'btn sm', onclick: store }, 'שמירת ההתאמה…'),
      ...(chosen ? [el('button', { class: 'btn sm', onclick: drop }, 'מחיקת ההתאמה')] : [])
    )
    choice.hidden = !codes.length
    which.hidden = groups.length < 2
    const tabs = sel(
      groups.map((g, i) => [String(i), g.title]),
      String(groups.indexOf(now)),
      i => show(groups[+i])
    )
    tabs.setAttribute('aria-label', 'הקודים של')
    which.replaceChildren(el('span', {}, 'הקודים של:'), tabs)
    table.replaceChildren(
      codes.length
        ? el(
            'table',
            { class: 'codes-table' },
            el(
              'thead',
              {},
              el('tr', {}, ...['קוד', 'פעמים', 'דוגמה', 'מה הוא מסמן', 'פרטים'].map(t => el('th', {}, t)))
            ),
            el('tbody', {}, ...codes.map(codeRow))
          )
        : el('p', {}, 'לא נמצאו קודים בקבצים האלה. לאיחוד קבצים רגילים: קובץ › איחוד מסמכי Word לחיבור אחד.')
    )
  }
  const store = async () => {
    const name = (await promptDlg('שמירת ההתאמה', 'שם ההתאמה, לשימוש חוזר בקבצים עם אותם קודים:', chosen))?.trim()
    if (!name) return
    // קודים מקבצים אחרים שכבר נשמרו באותו שם נשארים
    userPrefs.prefs.codeMaps = { ...saved(), [name]: { ...saved()[name], ...map } }
    userPrefs.savePrefs()
    now.chosen = name
    show(now)
  }
  const drop = async () => {
    if (
      !(await confirmDlg(
        'מחיקת ההתאמה',
        'למחוק את ההתאמה "' + chosen + '"? חיבורים שכבר יובאו לא ישתנו.',
        'מחיקה',
        true
      ))
    )
      return
    const rest = { ...saved() }
    delete rest[chosen]
    userPrefs.prefs.codeMaps = rest
    userPrefs.savePrefs()
    load('')
  }

  const order = fileOrder(files, scan, files.length > 1 ? roleSel : undefined)
  scan()
  dialog({
    title: 'ייבוא קבצים עם קודים',
    size: 'wide',
    body: el(
      'div',
      { class: 'codes-import' },
      el(
        'p',
        { class: 'hint' },
        'אלה הקודים שנמצאו בקבצים. קבעו מה כל קוד מסמן; הקוד עצמו יימחק, והטקסט יקבל את העיצוב. נוצר חיבור חדש, והקבצים לא משתנים.'
      ),
      ...(files.length > 1
        ? [
            order.node,
            el(
              'p',
              { class: 'hint' },
              'קובץ של ביאורים: בוחרים לידו את סוג ההערה, וכל ביאור ייכנס למקומו בטקסט לפי הסימן, הסעיף והדיבור המתחיל.'
            ),
            notesRow,
            chk(
              opts.apart,
              v => {
                opts.apart = v
                scan()
              },
              'התאמת קודים נפרדת לכל קובץ'
            ),
            which
          ]
        : []),
      choice,
      table,
      el(
        'div',
        { class: 'codes-opts' },
        chk(opts.clean, v => (opts.clean = v), 'בלי הגופנים, הגדלים והצבעים שבקובץ'),
        chk(!opts.empty, v => (opts.empty = !v), 'בלי פסקאות ריקות'),
        ...(files.length > 1 ? [chk(opts.pageBreak, v => (opts.pageBreak = v), 'כל קובץ מתחיל בעמוד חדש')] : [])
      ),
      el(
        'p',
        { class: 'hint' },
        'את הגופן והגודל של כל סגנון טקסט קובעים אחר כך בחלונית הסגנונות, וכל המקומות משתנים יחד.'
      )
    ),
    buttons: [
      {
        label: 'ייבוא',
        cls: 'pri',
        click: () => {
          if (!order.list.length) return false
          if (order.list.every(f => roles.has(f))) {
            toast('צריך לפחות קובץ אחד של טקסט, שהביאורים ייכנסו אליו')
            return false
          }
          const got = importCodes(parts(), map, { ...opts, names })
          addTab(makeTab(got.doc, got.meta, { dirty: true }))
          report(got)
        }
      },
      { label: 'ביטול' }
    ]
  })
}
