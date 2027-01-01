// @ts-check
// רשימות החלפה: כמה החלפות בשם אחד, שמתבצעות על החיבור לפי הסדר ומתבטלות יחד. נשמרות לכל התוכנות (io/useritems.js)
import { clone, el, newId } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { canWrite } from '../../commands/transaction.js'
import { closeNote } from '../../editor/notes.js'
import { listItems, removeItem, saveItem } from '../../io/useritems.js'
import { allOptions, changeItem, newItem } from '../../shared/useritems.js'
import { PatternError } from '../../shared/findcodes.js'
import { confirmDlg, dialog, toast } from '../dom.js'
import { search } from '../shell/findMatches.js'
import { emptyLook } from '../shell/findlook.js'
import { patternProblem } from '../shell/findwords.js'
import { clipboardSlice, replaceHit, replaceHits, usesClipboard } from '../shell/findreplace.js'

/** @typedef {import('../../shared/useritems.js').Pair} Pair */
/** @typedef {import('../../io/useritems.js').Entry} Entry */

/** כל ההחלפות בעסקה אחת. skipped – שורות שלא בוצעו, והסיבה
 * @param {any} state @param {any} meta @param {Pair[]} pairs @param {any} clip */
export function runPairs(state, meta, pairs, clip = null) {
  let tr = state.tr,
    count = 0
  /** @type {string[]} */
  const skipped = []
  pairs.forEach((p, i) => {
    if (p.off || !p.find) return
    /** @type {Record<string, any>} */
    const o = { ...allOptions(p.options), full: true, notes: true, fmt: emptyLook().find }
    const skip = why => skipped.push(`שורה ${i + 1}: ${why}`),
      to = p.replace || ''
    // כמו בחלון החיפוש: ההחלפה הייתה מוחקת אותיות שימוש וסיומות
    if ((o.forms || o.sounds) && !o.wild) return skip('אי אפשר להחליף לפי צורות המילה או לפי הצליל')
    const problem = patternProblem(p.find, o)
    if (problem) return skip(problem)
    if (!clip && usesClipboard(to, o.wild)) return skip('אין בלוח מה להדביק')
    let hits
    try {
      hits = search(tr.doc, p.find, o, meta)
    } catch (e) {
      if (!(e instanceof PatternError)) throw e
      return skip(e.message)
    }
    if (hits.some(h => h.mark)) return skip('להערות מגיה יש חיפוש בלבד')
    tr = replaceHits(tr, hits, (tr, h) => {
      replaceHit(tr, h, to, { wild: o.wild, clip })
      return tr
    })
    count += hits.length
  })
  return { tr, count, skipped }
}

async function apply(pairs) {
  let clip = null
  if (pairs.some(p => !p.off && usesClipboard(p.replace || '', p.options?.wild === true)))
    clip = await clipboardSlice().catch(() => null)
  if (docState.activeInner) closeNote(docState.activeInner)
  const { view } = docState
  if (!canWrite(view)) return toast('אי אפשר לשנות את החיבור הזה')
  const { tr, count, skipped } = runPairs(view.state, docState.meta, pairs, clip)
  if (count) view.dispatch(tr.scrollIntoView())
  const done = count === 1 ? 'הוחלף מופע אחד' : count ? `הוחלפו ${count} מופעים` : 'לא נמצא מה להחליף'
  toast(
    done + (count ? ' (אפשר לבטל ב-Ctrl+Z)' : '') + (skipped.length ? '. לא בוצעו – ' + skipped.join('; ') : ''),
    [],
    skipped.length ? 12000 : 4500
  )
}

const CHECKS = [
  ['word', 'מילה שלמה'],
  ['nikud', 'התעלם מניקוד'],
  ['wild', 'תווים כלליים']
]
const emptyPair = () => ({ find: '', replace: '' })

const failed = e => {
  services.logError?.(e, 'רשימות החלפה')
  toast('לא ניתן לגשת לתיקייה של רשימות ההחלפה')
}

export async function replaceListsDialog() {
  let { entries, unread } = await listItems('replacements').catch(e => {
    failed(e)
    return { entries: [], unread: 0 }
  })
  /** @type {Entry | null} */
  let entry = null
  let name = '',
    /** @type {Pair[]} */
    pairs = [],
    saved = ''
  const now = () => JSON.stringify([name.trim(), filled()])
  const filled = () => pairs.filter(p => p.find || p.replace)
  const choose = e => {
    entry = e
    name = e ? e.item.name : ''
    pairs = e ? clone(e.item.data.pairs) : []
    if (!pairs.length) pairs.push(emptyPair())
    saved = now()
    draw()
  }
  const mayLeave = async () =>
    now() === saved || (await confirmDlg('להמשיך בלי לשמור?', 'השינויים ברשימה לא נשמרו.', 'בלי שמירה', true))

  const body = el('div', { class: 'rl' })
  const picker = el('select', { class: 'rsel', 'aria-label': 'רשימה' })
  picker.onchange = async () => {
    const to = entries.find(e => e.file === picker.value) || null
    if (await mayLeave()) choose(to)
    else picker.value = entry?.file || ''
  }
  const nameBox = el('input', {
    type: 'text',
    maxlength: 60,
    'aria-label': 'שם הרשימה',
    placeholder: 'שם הרשימה',
    oninput: e => (name = e.target.value)
  })
  const rows = el('div', { class: 'rl-rows' })

  function row(p, i) {
    const text = (key, label) =>
      el('input', {
        type: 'text',
        dir: 'auto',
        value: p[key] || '',
        'aria-label': `${label}, שורה ${i + 1}`,
        placeholder: label,
        oninput: e => (p[key] = e.target.value)
      })
    const check = ([key, label]) =>
      el(
        'label',
        {},
        el('input', {
          type: 'checkbox',
          checked: p.options?.[key] === true || null,
          onchange: e => {
            p.options = { ...p.options }
            if (e.target.checked) p.options[key] = true
            else delete p.options[key]
            if (!Object.keys(p.options).length) delete p.options
          }
        }),
        ' ' + label
      )
    const act = (sign, title, run) =>
      el(
        'button',
        { type: 'button', class: 'btn sm', title, 'aria-label': `${title}, שורה ${i + 1}`, onclick: run },
        sign
      )
    const on = el('input', {
      type: 'checkbox',
      checked: !p.off || null,
      title: 'לבצע את ההחלפה הזו',
      'aria-label': `לבצע, שורה ${i + 1}`,
      onchange: e => {
        if (e.target.checked) delete p.off
        else p.off = true
      }
    })
    return el(
      'div',
      { class: 'rl-row' },
      on,
      text('find', 'חיפוש'),
      text('replace', 'החלפה ב'),
      el('span', { class: 'rl-checks' }, ...CHECKS.map(check)),
      el(
        'span',
        { class: 'rl-acts' },
        i
          ? act('▲', 'הזזה למעלה', () => {
              pairs.splice(i - 1, 0, ...pairs.splice(i, 1))
              drawRows()
            })
          : null,
        act('✕', 'הסרת השורה', () => {
          pairs.splice(i, 1)
          if (!pairs.length) pairs.push(emptyPair())
          drawRows()
        })
      )
    )
  }
  const drawRows = () => rows.replaceChildren(...pairs.map(row))
  function draw() {
    picker.replaceChildren(
      el('option', { value: '' }, 'רשימה חדשה'),
      ...entries.map(e =>
        el(
          'option',
          { value: e.file, disabled: e.state !== 'ok' || null },
          e.item.name + (e.state === 'ok' ? '' : ' (נשמרה בגרסה חדשה יותר)')
        )
      )
    )
    picker.value = entry?.file || ''
    nameBox.value = name
    drop.hidden = !entry
    drawRows()
  }
  const drop = el(
    'button',
    {
      type: 'button',
      class: 'btn sm',
      onclick: async () => {
        const text = `"${entry?.item.name}" תימחק מכל התוכנות של רושם במחשב.`
        if (!entry || !(await confirmDlg('למחוק את הרשימה?', text, 'מחיקה', true))) return
        const gone = await removeItem(entry).catch(failed)
        if (gone === undefined) return
        if (!gone) toast('הרשימה השתנתה בינתיים בתוכנה אחרת, ולכן לא נמחקה')
        ;({ entries, unread } = await listItems('replacements'))
        choose(null)
      }
    },
    'מחיקת הרשימה'
  )
  async function save() {
    if (!name.trim()) {
      nameBox.focus()
      return toast('כתבו שם לרשימה')
    }
    const data = { pairs: filled() }
    const item = entry
      ? changeItem(entry.item, { name: name.trim(), data })
      : newItem('replacements', newId('u'), name.trim(), data)
    try {
      const done = await saveItem(entry, item)
      ;({ entries, unread } = await listItems('replacements'))
      choose(entries.find(e => e.file === done.file) || null)
      toast(
        done.copied
          ? 'הרשימה השתנתה בינתיים בתוכנה אחרת. השינוי שלכם נשמר לצידה, עם "(עותק)" בשם'
          : 'הרשימה נשמרה: ' + done.item.name
      )
    } catch (e) {
      failed(e)
    }
  }
  body.append(
    el('div', { class: 'rl-top' }, picker, nameBox, drop),
    el('p', { class: 'hint' }, 'ההחלפות מתבצעות לפי הסדר, בגוף ובביאורים, וכל אחת על התוצאה של הקודמת.'),
    rows,
    el(
      'button',
      {
        type: 'button',
        class: 'btn sm',
        onclick: () => {
          pairs.push(emptyPair())
          drawRows()
          rows.lastElementChild?.querySelector('input[type=text]')?.focus()
        }
      },
      'הוספת שורה'
    )
  )
  if (unread) body.append(el('p', { class: 'hint' }, `עוד ${unread} קבצים בתיקייה לא הוצגו.`))
  choose(entries.find(e => e.state === 'ok') || null)
  return dialog({
    title: 'רשימות החלפה',
    size: 'wide',
    body,
    beforeClose: mayLeave,
    buttons: [
      { label: 'החלפה בחיבור', cls: 'pri', close: false, click: () => apply(filled()) },
      { label: 'שמירת הרשימה', close: false, click: save },
      { label: 'סגירה', close: false, click: close => close(null) }
    ]
  })
}
