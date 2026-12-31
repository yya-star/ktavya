// @ts-check
// חלון "תיקון אוטומטי": טבלת ההחלפות (editor/typing/prefs.js) ומתגי העיצוב בזמן ההקלדה. כל שינוי נשמר מיד.
import { el } from '../../util.js'
import { userPrefs } from '../../ctx/prefs.js'
import { downloadText, pickFileInput } from '../../io/storage.js'
import {
  MAX_KEY,
  corrections,
  correctionsText,
  parseCorrections,
  saveCorrections,
  saveTyping,
  typingOn
} from '../../editor/typing/prefs.js'
import { confirmDlg, dialog, toast } from '../dom.js'
import { innerTabs } from './innertabs.js'
import { exceptionLists } from './typingexceptions.js'

/** מתג עם הסבר @param {any} key @param {string} label @param {string} [hint] */
const toggle = (key, label, hint = '') => switchLine(label, hint, typingOn(key), on => saveTyping({ [key]: on }), key)
function switchLine(label, hint, on, change, key) {
  return el(
    'label',
    { class: 'chk-line typing-switch' },
    el('input', { type: 'checkbox', checked: on || null, 'data-typing': key, onchange: e => change(e.target.checked) }),
    el('span', {}, label, hint ? el('span', { class: 'hint' }, hint) : '')
  )
}

export function autoCorrectDialog() {
  dialog({
    title: 'תיקון אוטומטי',
    size: 'autocorrect-dlg',
    body: innerTabs(
      [
        ['החלפת טקסט', [correctionTable()]],
        ['עיצוב בזמן ההקלדה', [formatSwitches()]],
        ['חריגים', [exceptionLists()]]
      ],
      'autocorrect'
    ),
    buttons: [{ label: 'סגירה' }]
  })
}

function correctionTable() {
  const field = (label, attrs) => el('input', { type: 'text', 'aria-label': label, ...attrs })
  const from = field('מה מקלידים', { placeholder: 'מה מקלידים', maxlength: MAX_KEY }),
    to = field('במה להחליף', { placeholder: 'במה להחליף' }),
    search = field('חיפוש ברשימה', { role: 'searchbox', placeholder: 'חיפוש ברשימה', oninput: () => draw() })
  const rows = el('tbody', {}),
    count = el('span', { class: 'hint', role: 'status' })
  const table = () => new Map(corrections())
  let editing = '' // המפתח של השורה שנערכת

  const add = el('button', { type: 'button', class: 'btn pri', onclick: () => save() }, 'הוספה')
  const cancel = el('button', { type: 'button', class: 'btn', hidden: true, onclick: () => edit('') }, 'ביטול')
  const edit = key => {
    editing = key
    from.value = key
    to.value = key ? table().get(key) || '' : ''
    add.textContent = key ? 'שמירה' : 'הוספה'
    cancel.hidden = !key
    ;(key ? to : from).focus()
    draw()
  }
  const save = () => {
    const key = from.value.trim(),
      value = to.value
    if (!key || !value.trim()) {
      toast('יש למלא את שני השדות: מה מקלידים, ובמה להחליף.')
      ;(key ? to : from).focus()
      return
    }
    if (key === value) return toast('שני השדות זהים, ואין מה להחליף.')
    const next = table()
    if (editing) next.delete(editing)
    next.set(key, value)
    saveCorrections([...next])
    search.value = ''
    edit('')
    ;[...rows.children].find(r => r.dataset.key === key)?.scrollIntoView({ block: 'nearest' })
  }
  const remove = key => {
    const next = table()
    next.delete(key)
    saveCorrections([...next])
    if (editing === key) edit('')
    else draw()
  }
  const action = (label, run) => el('button', { type: 'button', class: 'btn sm', onclick: run }, label)
  const draw = () => {
    const query = search.value.trim().toLowerCase(),
      all = corrections(),
      list = all.filter(([key, value]) => (key + ' ' + value).toLowerCase().includes(query))
    rows.replaceChildren(
      ...list.map(([key, value]) =>
        el(
          'tr',
          { 'data-key': key, class: key === editing ? 'on' : '' },
          // סימנים בלבד: לפי סדר ההקלדה, כדי ש־--> לא יתהפך
          el('td', {}, el('bdi', { dir: /\p{L}/u.test(key) ? 'auto' : 'ltr' }, key)),
          el('td', {}, el('bdi', {}, value)),
          el(
            'td',
            {},
            action('עריכה', () => edit(key)),
            action('מחיקה', () => remove(key))
          )
        )
      )
    )
    count.textContent = query ? list.length + ' מתוך ' + all.length : all.length + ' החלפות'
  }
  for (const input of [from, to])
    input.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return
      e.preventDefault()
      save()
    })
  const importText = async () => {
    const file = await pickFileInput('.txt,.csv,.tsv')
    if (!file) return
    const list = parseCorrections(await file.text())
    if (!list.length) return toast('לא נמצאו החלפות בקובץ. בכל שורה צריכים להיות מה שמקלידים, טאב, ומה שנכנס במקומו.')
    saveCorrections([...new Map([...corrections(), ...list])])
    draw()
    toast('נטענו ' + list.length + ' החלפות')
  }
  const exportText = () => downloadText('תיקון אוטומטי.txt', '\ufeff' + correctionsText(), 'text/plain')
  const reset = async () => {
    if (!(await confirmDlg('חזרה לרשימה המובנית', 'ההחלפות שהוספתם או מחקתם יתבטלו.', 'חזרה לרשימה המובנית'))) return
    saveTyping({ added: {}, removed: [] })
    edit('')
  }
  draw()
  return el(
    'div',
    { class: 'corrections' },
    toggle(
      'correct',
      'להחליף טקסט בזמן ההקלדה',
      'אחרי רווח, סימן פיסוק או Enter. לחיצה על Ctrl+Z מיד אחרי ההחלפה מחזירה את מה שהוקלד.'
    ),
    el('div', { class: 'cor-new' }, from, el('span', { 'aria-hidden': 'true' }, '←'), to, add, cancel),
    el('div', { class: 'cor-find' }, search, count),
    el(
      'div',
      { class: 'cor-list' },
      el(
        'table',
        {},
        el('thead', {}, el('tr', {}, el('th', {}, 'מה מקלידים'), el('th', {}, 'מה נכנס'), el('th', {}, ''))),
        rows
      )
    ),
    el(
      'div',
      { class: 'cor-tools' },
      action('טעינה מקובץ…', importText),
      action('שמירה לקובץ', exportText),
      action('חזרה לרשימה המובנית…', reset)
    )
  )
}

function formatSwitches() {
  return el(
    'div',
    { class: 'typing-switches' },
    el('p', { class: 'hint' }, 'כל שינוי כזה הוא צעד ביטול משלו: Ctrl+Z מיד אחריו מחזיר את מה שהוקלד.'),
    toggle('link', 'כתובת אתר או דוא״ל הופכת לקישור', 'אחרי רווח או Enter'),
    toggle('rule', 'קו מפריד', 'שלושה מקפים --- ואחריהם Enter. שלושה סימני שוויון === נותנים קו כפול'),
    toggle('dash', 'מקף בין רווחים הופך לקו אמצעי', 'מילה - מילה ← מילה – מילה'),
    toggle('fractions', 'שברים', '1/2 ← ½, 1/4 ← ¼, 3/4 ← ¾'),
    toggle('quotes', 'מירכאות אנגליות מעוגלות', 'רק סביב טקסט לועזי: במקום "word" נכנס “word”'),
    switchLine(
      'רשימה ממוספרת או תבליטים',
      '"1." או "א." ורווח בתחילת פסקה; "-" ורווח לתבליטים',
      userPrefs.prefs.autoList !== false,
      on => {
        userPrefs.prefs.autoList = on
        userPrefs.savePrefs()
      },
      'autoList'
    ),
    el('h4', { class: 'frm-sec' }, 'אותיות לועזיות'),
    toggle('caps2', 'תיקון שתי אותיות גדולות בתחילת מילה', 'במקום THe נכנס The'),
    toggle('capsLock', 'תיקון מילה שהוקלדה כש־Caps Lock דלוק', 'במקום hELLO נכנס Hello'),
    toggle('sentence', 'אות גדולה בתחילת משפט', 'חוץ ממה שברשימת החריגים'),
    el('h4', { class: 'frm-sec' }, 'מקש Insert'),
    toggle('insertKey', 'המקש Insert מחליף בין הוספה לדריסה', 'המצב מוצג בשורה שבתחתית החלון')
  )
}
