// @ts-check
// שינוי שם, סידור, העברה ומחיקה במחברת: התפריטים, הגרירה, וההודעה שאומרת מה קרה לקובץ עם אפשרות ביטול
import { confirmDlg, menu, promptDlg, toast } from '../dom.js'
import { fileNameFor } from '../../io/fileops/rename.js'
import * as files from '../../notebooks/files.js'
import * as model from '../../notebooks/model.js'
import { fixLinks, moveBack, moveFile, moveFolder, trashFile, Unsaved } from '../../notebooks/moves.js'

/** @typedef {import('./pane.js').NotebookPane} Pane */
const UNDO_MS = 12000
const nameOf = path => path.replace(/^.*[\\/]/, '')
const folderName = path => path.split(/[\\/]/).at(-2) || path

/** @param {Pane} pane @param {string} where @param {() => Promise<unknown>} act */
async function safely(pane, where, act) {
  try {
    await act()
  } catch (e) {
    if (e instanceof Unsaved)
      toast('יש בקובץ שינויים שעוד לא נשמרו, ולכן הוא נשאר במקומו ובשמו. שמרו אותו ונסו שוב.', [], 8000)
    else pane.fail(e, where)
    await pane.load()
  }
}

/** הקובץ זז. מכאן והלאה מעדכנים את הסדר ואת הקישורים, ומציעים ביטול
 * @param {Pane} pane @param {files.Place & { token: string }} place @param {string} from
 * @param {(order: model.Order) => void} edit @param {string} message */
async function moved(pane, place, from, edit, message) {
  const { root } = pane.view,
    before = pane.view.meta
  await pane.change(order => {
    edit(order)
    model.followMove(order, root, from, place.path)
  })
  const after = pane.view.stamp
  await fixLinks(from, place.path, root)
  await pane.load()
  const undo = () =>
    safely(pane, 'ביטול', async () => {
      await moveBack(place.path, place.token)
      // הסדר חוזר רק אם לא השתנה מאז. אחרת רק הקישורים חוזרים למקום הנכון
      const same = pane.view.root === root && pane.view.stamp === after,
        old = same && model.readOrder(before)
      if (pane.view.root === root)
        await pane.change(order =>
          old ? Object.assign(order, old) : void model.followMove(order, root, place.path, from)
        )
      await fixLinks(place.path, from, root)
      await pane.load()
      toast('בוטל. הקובץ חזר למקומו ולשמו הקודם.')
    })
  toast(message, [{ label: 'ביטול', run: undo }], UNDO_MS)
}

// ---------- דפים ----------
/** @param {Pane} pane @param {model.Page} page */
async function renamePage(pane, page) {
  const section = pane.current,
    asked = await promptDlg('שינוי שם הדף', 'שם הדף (זה גם שם הקובץ במחשב)', page.title),
    base = asked && fileNameFor(asked)
  if (!base || base === page.title) return
  const old = nameOf(page.path),
    name = base + old.match(/\.\w+$/)[0]
  await safely(pane, 'שינוי שם', async () => {
    const place = await moveFile(page.path, pane.view.root, section.id, name)
    await moved(
      pane,
      place,
      page.path,
      order => {
        const list = order.pages[section.id]
        if (list) order.pages[section.id] = list.map(n => (n === old ? place.name : n))
      },
      'שם הקובץ הוא עכשיו ״' + model.titleOf(place.name) + '״.' + (place.name === name ? '' : ' השם שנבחר היה תפוס.')
    )
  })
}

/** @param {Pane} pane @param {model.Page} page @param {model.Section} to */
const movePage = (pane, page, to) =>
  safely(pane, 'העברה', async () => {
    const place = await moveFile(page.path, pane.view.root, to.id)
    await moved(
      pane,
      place,
      page.path,
      order => {
        model.placePage(order, to, place.path, null)
        // קישור שכבר היה במקטע אל אותו דף מיותר עכשיו, כשהדף עצמו נמצא בו
        model.dropLink(order, pane.view.root, to.id, page.path)
      },
      'הקובץ ״' + model.titleOf(place.name) + '״ עבר לתיקייה ״' + to.title + '״.'
    )
  })

/** @param {Pane} pane @param {{ path: string, title: string }} page @param {model.Section} to */
const linkPage = (pane, page, to) =>
  safely(pane, 'קישור', async () => {
    await pane.change(order => model.addLink(order, pane.view.root, to.id, page.path))
    await pane.load()
    toast('נוסף קישור ב״' + to.title + '״. הקובץ ״' + page.title + '״ נשאר במקומו.')
  })

/** @param {Pane} pane @param {model.Link} link @param {model.Section} from @param {model.Section} to */
const moveLink = (pane, link, from, to) =>
  safely(pane, 'קישור', async () => {
    await pane.change(order => {
      model.dropLink(order, pane.view.root, from.id, link.path)
      model.addLink(order, pane.view.root, to.id, link.path)
    })
    await pane.load()
    toast('הקישור עבר ל״' + to.title + '״. הקובץ עצמו נשאר במקומו.')
  })

const others = (pane, run) =>
  pane.sections.filter(s => s !== pane.current).map(s => ({ label: s.title, run: () => run(s) }))

/** @param {Pane} pane @param {HTMLElement} row @param {model.Page} page */
export function pageMenu(pane, row, page) {
  const many = pane.sections.length > 1
  menu(row, [
    { label: 'פתיחה', run: () => pane.open(page.path) },
    { label: 'שינוי שם הקובץ…', run: () => renamePage(pane, page) },
    '-',
    many && { label: 'העברת הקובץ למקטע', sub: others(pane, s => movePage(pane, page, s)) },
    many && { label: 'קישור במקטע אחר (הקובץ נשאר כאן)', sub: others(pane, s => linkPage(pane, page, s)) },
    '-',
    { label: 'מחיקה מהמחשב (לסל המיחזור)', run: () => deletePage(pane, page) }
  ])
}

/** @param {Pane} pane @param {model.Page} page */
const deletePage = (pane, page) =>
  safely(pane, 'מחיקה', async () => {
    const { root } = pane.view,
      { token, wasOpen } = await trashFile(page.path)
    await pane.load()
    const undo = () =>
      safely(pane, 'ביטול', async () => {
        const place = await files.restore(token)
        // השם נתפס בינתיים: הקובץ חזר בשם אחר, והקישורים אליו הולכים אחריו
        if (!model.samePath(place.path, page.path)) {
          if (pane.view.root === root)
            await pane.change(order => void model.followMove(order, root, page.path, place.path))
          await fixLinks(page.path, place.path, root)
        }
        await pane.load()
        if (wasOpen) await pane.open(place.path)
        toast('בוטל. הקובץ ״' + model.titleOf(place.name) + '״ חזר לתיקייה.')
      })
    toast('הקובץ ״' + page.title + '״ נמצא עכשיו בסל המיחזור.', [{ label: 'ביטול', run: undo }], UNDO_MS)
  })

/** הקובץ המקושר עצמו עובר לתיקייה של המקטע @param {Pane} pane @param {model.Link} link */
export async function bringFile(pane, link) {
  const section = pane.current,
    here = section.id ? section.title : pane.view.name
  const sure = await confirmDlg(
    'העברת הקובץ למחברת',
    `הקובץ ״${link.title}״ יעבור מהתיקייה ״${folderName(link.path)}״ לתיקייה ״${here}״ שבמחברת. במקום הקודם הוא לא יופיע יותר.`,
    'העברת הקובץ'
  )
  if (!sure) return
  await safely(pane, 'העברה', async () => {
    const place = await moveFile(link.path, pane.view.root, section.id)
    await moved(
      pane,
      place,
      link.path,
      order => {
        model.dropLink(order, pane.view.root, section.id, link.path)
        model.placePage(order, section, place.path, null)
      },
      'הקובץ עבר לתיקייה ״' + here + '״, והוא עכשיו דף במחברת.'
    )
  })
}

// ---------- מקטעים ומחברת ----------
/** @param {Pane} pane @param {string} section ריק – המחברת עצמה @param {string} name */
async function renameTo(pane, section, name) {
  const { root } = pane.view,
    { from, to } = await moveFolder(pane.view, section, name),
    last = section.split('/')
  last[last.length - 1] = name
  const now = section && last.join('/')
  if (section) {
    await pane.change(order => {
      model.renameSection(order, section, now)
      model.followMove(order, root, from, to)
    })
    if (pane.section === section || pane.section.startsWith(section + '/'))
      pane.section = now + pane.section.slice(section.length)
  }
  await fixLinks(from, to, section ? root : '')
  await pane.load(section ? root : to)
  return now
}

/** @param {Pane} pane @param {string} section ריק – המחברת עצמה */
export async function renameFolder(pane, section) {
  const old = section ? section.split('/').at(-1) : pane.view.name,
    asked = await promptDlg(section ? 'שינוי שם המקטע' : 'שינוי שם המחברת', 'השם החדש (זה גם שם התיקייה במחשב)', old),
    name = asked && fileNameFor(asked)
  if (!name || name === old) return
  await safely(pane, 'שינוי שם', async () => {
    const now = await renameTo(pane, section, name)
    toast(
      'שם התיקייה הוא עכשיו ״' + name + '״.',
      [{ label: 'ביטול', run: () => safely(pane, 'ביטול', () => renameTo(pane, now, old)) }],
      UNDO_MS
    )
  })
}

/** @param {Pane} pane @param {HTMLElement} tab @param {model.Section} section */
export function sectionMenu(pane, tab, section) {
  if (section.id) menu(tab, [{ label: 'שינוי שם המקטע…', run: () => renameFolder(pane, section.id) }])
}

// ---------- גרירה ----------
// סוג משלנו, כדי ששורה שנגררת אל חלון הכתיבה לא תיכנס לטקסט
const TYPE = 'application/x-roshem-page'
/** @type {{ page?: model.Page, link?: model.Link, section?: model.Section, from: model.Section } | null} */
let drag = null

/** @param {HTMLElement} node @param {NonNullable<typeof drag>} what */
export function draggable(node, what) {
  node.draggable = true
  node.addEventListener('dragstart', e => {
    drag = what
    e.dataTransfer.setData(TYPE, '1')
    e.dataTransfer.effectAllowed = 'move'
  })
  node.addEventListener('dragend', () => {
    drag = null
    document.querySelectorAll('.nb-over').forEach(x => x.classList.remove('nb-over'))
  })
}

/** @param {HTMLElement} node @param {() => boolean} fits @param {(what: NonNullable<typeof drag>) => void} drop */
function target(node, fits, drop) {
  node.addEventListener('dragover', e => {
    if (!drag || !fits()) return
    e.preventDefault()
    node.classList.add('nb-over')
  })
  node.addEventListener('dragleave', () => node.classList.remove('nb-over'))
  node.addEventListener('drop', e => {
    if (!drag || !fits()) return
    e.preventDefault()
    e.stopPropagation()
    node.classList.remove('nb-over')
    const what = drag
    drag = null
    drop(what)
  })
}

/** דף שנגרר אל דף אחר נכנס לפניו. רק הסדר במחברת משתנה
 * @param {Pane} pane @param {HTMLElement} row @param {model.Page} page */
export function orderTarget(pane, row, page) {
  const section = pane.current
  target(
    row,
    () => !!drag.page && drag.from === section && drag.page !== page,
    what =>
      safely(pane, 'סדר', async () => {
        await pane.change(order => model.placePage(order, section, what.page.path, page.path))
        await pane.load()
      })
  )
}

/** דף שנגרר אל לשונית של מקטע: שואלים אם להעביר את הקובץ או רק לקשר. לשונית שנגררת משנה את הסדר
 * @param {Pane} pane @param {HTMLElement} tab @param {model.Section} section */
export function sectionTarget(pane, tab, section) {
  target(
    tab,
    () => (drag.section ? drag.section !== section : drag.from !== section),
    what => {
      if (what.link) return void moveLink(pane, what.link, what.from, section)
      if (what.page)
        return menu(tab, [
          { label: 'להעביר לכאן את הקובץ', run: () => movePage(pane, what.page, section) },
          { label: 'רק לקשר (הקובץ נשאר במקומו)', run: () => linkPage(pane, what.page, section) }
        ])
      safely(pane, 'סדר', async () => {
        const ids = pane.sections.map(s => s.id).filter(id => id !== what.section.id)
        ids.splice(ids.indexOf(section.id), 0, what.section.id)
        await pane.change(order => (order.sections = ids))
        await pane.load()
      })
    }
  )
}
