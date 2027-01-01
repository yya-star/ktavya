// יוצר תבניות העימוד בחלון אחד: נושאים בצד, הגדרות באמצע, ושני עמודים שמתעדכנים מיד.
// שני מצבים לאותה טיוטה: "פשוט" – מעט שאלות (layoutmaker/simple.js), ו"כל ההגדרות" – כל מה שיש בחלון
// "הגדרות עימוד" ועוד (layoutmaker/full.js). החיבור הפתוח לא משתנה עד השמירה (layoutmaker/draft.js).
import { el } from '../../util.js'
import { userPrefs } from '../../ctx/prefs.js'
import { officeRibbon } from '../shell/ribbon/places.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { shownTemplates } from './templatelist.js'
import { MINE } from '../../doc/mylayout.js'
import { lookOf } from '../../doc/looks.js'
import { exportMyLayout, myLayouts } from '../../io/layoutstore.js'
import { confirmDlg, dialog, toast } from '../dom.js'
import { coverOf } from './mylayouts.js'
import { layoutSketch } from './layoutsketch.js'
import { realPreview } from './layoutreal.js'
import { makeDraft } from './layoutmaker/draft.js'
import { FULL, makerRows, rowNodes } from './layoutmaker/full.js'
import { SIMPLE } from './layoutmaker/simple.js'
import { choice, fits, question, saveDraft } from './layoutmaker/parts.js'

const TOPICS = [
  ['start', 'התחלה', 'מאיזה עימוד מתחילים', 'בוחרים עימוד שדומה למה שרוצים, ואחר כך משנים אותו.'],
  ['page', 'העמוד', 'גודל, שוליים, כריכה', 'גודל הדף והרווח שמסביב לטקסט.'],
  ['heads', 'כותרות ומספרי עמודים', 'מה כתוב למעלה ולמטה', 'מספר העמוד, והשורה שבראש כל עמוד.'],
  ['text', 'הטקסט והפרקים', 'טורים, פתיחת פרק', 'איך הטקסט מסודר, ואיפה מתחיל פרק חדש.'],
  ['place', 'מי עומד איפה', 'איזה מפרש בכל מקום', 'בוחרים את צורת הדף, ולכל מקום בדף – איזה מפרש יעמוד בו.'],
  ['notes', 'ההערות', 'מקום ומראה לכל סוג', 'איפה עומד כל סוג הערות, ואיך הוא נראה.'],
  ['gaps', 'מפרידים ורווחים', 'בין הטקסט להערות', 'הקו והרווח בין הטקסט להערות, וכותרות הצד.'],
  ['shape', 'צורת הדף', 'משנה ברורה, שולחן ערוך, גמרא', 'הגדרות שקיימות רק בצורת הדף שבחרתם.'],
  ['save', 'שם ושמירה', 'שמירה והחלה על החיבור', 'התבנית נשמרת ברשימת התבניות שלכם.']
]
// המצב שנבחר בפעם הקודמת, עד סגירת התוכנה
let lastMode = 'simple'

/** סוגי ההערות שיש להם הערות בחיבור, גם בתוך הערה אחרת */
function kindsIn(doc) {
  const used = new Set()
  doc.descendants(n => {
    if (n.type.name === 'note') used.add(n.attrs.sys)
  })
  return used
}

/** @param {string | null} [editId] תבנית שמורה שמתחילים ממנה
 * @param {{ own?: boolean }} [opts] own – התבנית של המסמך הנוכחי: שואלים רק על סוגי ההערות שיש בו, והיא חלה עליו */
export function layoutMaker(editId = null, { own = false } = {}) {
  const source = docState.meta
  if (!source || source.word || source.leaflet) return toast('יוצר התבניות פועל בחיבור רושם רגיל.')
  const kinds = own ? kindsIn(docState.view.state.doc) : null,
    draft = makeDraft(source, editId, own),
    { meta, st } = draft,
    { systems } = meta
  let topic = own ? 'place' : 'start',
    mode = lastMode,
    query = '',
    real = null,
    apply = true,
    toFile = false,
    saved = false
  const sysOf = id => systems.find(s => s.id === id)
  const nav = el('div', { class: 'set-nav', role: 'tablist', 'aria-label': 'נושאי התבנית' }),
    content = el('div', { class: 'set-content' }),
    modeBox = el('div', { class: 'lm-mode' }),
    previewModes = el('div', { class: 'lw-modes' }),
    sheet = el('div', { class: 'lm-sheet' }),
    preview = el('div', { class: 'ly-preview lm-preview' }, previewModes, sheet)
  const search = el('input', {
    type: 'search',
    class: 'lm-search',
    placeholder: 'חיפוש הגדרה',
    'aria-label': 'חיפוש הגדרה'
  })
  const stepBtn = (text, title, act) => el('button', { type: 'button', class: 'btn sm', title, onclick: act }, text)
  const undoBtn = stepBtn('ביטול שינוי', 'ביטול השינוי האחרון (Ctrl+Z)', () => draft.undo() && draw()),
    redoBtn = stepBtn('חזרה', 'חזרה על השינוי שבוטל (Ctrl+Y)', () => draft.redo() && draw())

  const ctx = {
    meta,
    // חיבור שעוד אין בו הערות – שואלים על כולן
    asks: s => !kinds?.size || s.systems.some(id => kinds.has(id)),
    picked: null,
    listOpen: false,
    organized: userPrefs.prefs.visualSettings !== false && officeRibbon(userPrefs.prefs),
    nameOf: s =>
      s.systems
        .map(id => sysOf(id)?.name)
        .filter(Boolean)
        .join(' + ') || s.title,
    colorOf: s => sysOf(s.systems[0])?.color || '',
    changed() {
      draft.commit()
      paint()
    },
    paint,
    redraw: () => draw(),
    /** המפריד וכותרות הצד נשמרים בתבנית רק אם נקבעו בה */
    setMark(key, value) {
      const M = { ...meta.layout.marks }
      if (value === undefined) delete M[key]
      else M[key] = value
      // העיצוב הנפרד לעמודים זוגיים ואי־זוגיים לא מוצג ביוצר, והיה מסתיר את מה שנבחר כאן
      if (key === 'sideHead') {
        delete M.sideHeadOdd
        delete M.sideHeadEven
      }
      if (Object.keys(M).length) meta.layout.marks = M
      else delete meta.layout.marks
    }
  }

  const shownLayout = () => {
    const L = meta.layout
    return { ...L, sections: L.sections.filter(s => s.systems?.length && ctx.asks(s)) }
  }
  function paint() {
    undoBtn.disabled = !draft.canUndo()
    redoBtn.disabled = !draft.canRedo()
    previewModes.replaceChildren(
      choice(
        [
          ['sketch', 'ציור'],
          ['real', 'תצוגה אמיתית']
        ],
        real ? 'real' : 'sketch',
        v => {
          if (v === 'real' && !real) real = realPreview()
          else if (v === 'sketch' && real) {
            real.dispose()
            real = null
          }
          paint()
        },
        'sm'
      )
    )
    if (!fits(meta.layout.page))
      return sheet.replaceChildren(el('p', { class: 'lm-warn' }, 'השוליים גדולים מדי לגודל הדף הזה.'))
    if (!real) return sheet.replaceChildren(layoutSketch(shownLayout(), ctx.nameOf, ctx.colorOf))
    if (sheet.firstChild !== real.el) sheet.replaceChildren(real.el)
    // כשהמראה לא נשמר בתבנית, הטקסט נראה כמו בחיבור
    real.update(meta.layout, undefined, st.styled ? lookOf(meta) : null)
  }

  function startTopic() {
    const cards = [['doc', 'העימוד של החיבור הזה', 'כמו שהוא עכשיו']]
    for (const [k, t] of shownTemplates()) cards.push([k, t.name, t.desc])
    for (const r of myLayouts()) cards.push([MINE + r.id, r.name, 'מהתבניות שלי'])
    const go = async key => {
      const ask = 'השינויים שעשיתם יוחלפו בעימוד שבחרתם. אפשר לחזור אליהם בכפתור "ביטול שינוי".'
      if (draft.changed() && !(await confirmDlg('להתחיל מעימוד אחר?', ask, 'להתחיל מחדש'))) return
      draft.start(key)
      draw()
    }
    return [
      el(
        'div',
        { class: 'lw-cards' },
        ...cards.map(([k, name, about]) =>
          el(
            'button',
            {
              type: 'button',
              class: 'lw-card' + (k === st.base ? ' on' : ''),
              'aria-pressed': String(k === st.base),
              onclick: () => go(k)
            },
            el('b', {}, name),
            el('span', {}, about)
          )
        )
      ),
      el('p', { class: 'hint' }, 'התבניות הקבועות לא משתנות, והחיבור הפתוח לא משתנה עד השמירה.')
    ]
  }

  function saveTopic() {
    const name = el('input', {
      type: 'text',
      value: st.name,
      maxlength: 60,
      'aria-label': 'שם התבנית',
      oninput: e => {
        st.name = e.target.value
        draft.commit(name)
        undoBtn.disabled = !draft.canUndo()
        redoBtn.disabled = !draft.canRedo()
      }
    })
    const box = (on, label, set) =>
      el(
        'label',
        { class: 'lw-chk' },
        el('input', { type: 'checkbox', checked: on, onchange: e => set(e.target.checked) }),
        label
      )
    return [
      question('איך לקרוא לתבנית?', name),
      box(st.styled, 'לשמור גם את המראה: גופנים, כותרות וצורת הציונים', v => {
        st.styled = v
        ctx.changed()
      }),
      own ? null : box(apply, 'להחיל אותה עכשיו על החיבור הפתוח', v => (apply = v)),
      box(toFile, 'לשמור גם קובץ, כדי להעביר לאחרים', v => (toFile = v)),
      el(
        'p',
        { class: 'hint' },
        (own ? 'התבנית תחול על המסמך הזה, ותישמר גם ברשימת תבניות העימוד. ' : '') +
          'תבנית שכבר שמורה לא משתנה: בכל שמירה נוספת תבנית חדשה. היא תופיע בהגדרות העימוד וב"מסמך חדש".'
      ),
      el('button', { type: 'button', class: 'btn pri', onclick: () => save() }, 'שמירת התבנית')
    ]
  }

  function results() {
    const words = query.split(/\s+/)
    const hits = makerRows(ctx).filter(r => {
      const text = r.nodes.map(n => n.textContent + ' ' + (n.getAttribute('aria-label') || '')).join(' ')
      return words.every(w => text.includes(w))
    })
    const out = [el('h2', { class: 'set-title' }, 'תוצאות החיפוש')]
    for (const [id, name] of TOPICS) {
      const rows = hits.filter(r => r.topic === id)
      if (rows.length) out.push(el('h4', {}, name), el('div', { class: 'frm' }, ...rows.flatMap(rowNodes)))
    }
    // השדות של המדורים חוזרים בכל מדור, ולכן מוצג נושא אחד ולא כל השדות
    const host = el('div', {}, ...FULL.notes(ctx).filter(Boolean))
    const inNotes = [...host.querySelectorAll('.sec-grid label')].some(l => words.every(w => l.textContent.includes(w)))
    if (inNotes)
      out.push(
        el('h4', {}, 'ההערות'),
        el(
          'button',
          {
            type: 'button',
            class: 'btn',
            onclick: () => {
              mode = lastMode = 'full'
              open('notes')
            }
          },
          'ההגדרה נמצאת בכל אחד מסוגי ההערות'
        )
      )
    if (out.length === 1) out.push(el('p', {}, 'לא נמצאה הגדרה כזאת. אפשר לנסות מילה אחרת.'))
    return out
  }

  function open(id) {
    topic = id
    query = search.value = ''
    draw()
    content.scrollTop = 0
  }

  function draw() {
    const y = content.scrollTop
    modeBox.replaceChildren(
      choice(
        [
          ['simple', 'פשוט'],
          ['full', 'כל ההגדרות']
        ],
        mode,
        v => {
          mode = lastMode = v
          draw()
        }
      )
    )
    nav.replaceChildren(
      ...TOPICS.map(([id, name, sub]) => {
        const on = id === topic && !query
        return el(
          'button',
          {
            type: 'button',
            class: 'tab2' + (on ? ' active' : ''),
            role: 'tab',
            'aria-selected': String(on),
            tabindex: id === topic ? '0' : '-1',
            'data-sub': sub,
            'data-topic': id,
            onclick: () => open(id)
          },
          name
        )
      })
    )
    if (query) content.replaceChildren(...results())
    else {
      const [, name, , about] = TOPICS.find(t => t[0] === topic)
      const build = { start: startTopic, save: saveTopic }[topic] || (mode === 'full' ? FULL : SIMPLE)[topic]
      content.replaceChildren(
        el('h2', { class: 'set-title' }, name),
        el('p', { class: 'set-about' }, about),
        el('div', { class: 'set-topic lm-topic' }, ...build(ctx).filter(Boolean))
      )
    }
    content.scrollTop = y
    paint()
  }

  async function save() {
    const rec = await saveDraft(systems, meta.layout, st.name, st.styled ? lookOf(meta) : null, coverOf())
    if (!rec) return
    saved = true
    if (toFile) exportMyLayout(rec.id)
    d.close()
    // הטורים נבחרו כאן, ולכן הם של התבנית גם בפריסת הדפסה
    if (apply) services.ui.setTemplate(MINE + rec.id, { ownCols: true })
    else toast('התבנית "' + rec.name + '" נשמרה.')
  }

  nav.addEventListener('keydown', e => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const i = TOPICS.findIndex(t => t[0] === topic)
    open(TOPICS[(i + step + TOPICS.length) % TOPICS.length][0])
    nav.querySelector('.active').focus()
  })
  search.addEventListener('input', () => {
    query = search.value.trim()
    draw()
  })

  const body = el(
    'div',
    { class: 'lm' },
    el('div', { class: 'lm-bar' }, modeBox, search, undoBtn, redoBtn),
    el('div', { class: 'set-grid ly-grid lm-grid' }, nav, content, preview)
  )
  // בתוך שדה Ctrl+Z מבטל את ההקלדה, ומחוצה לו – את השינוי האחרון בתבנית
  body.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return
    if (e.target.matches('input:not([type=checkbox]):not([type=range])')) return
    const back = e.code === 'KeyZ' && !e.shiftKey,
      again = e.code === 'KeyY' || (e.code === 'KeyZ' && e.shiftKey)
    if (!back && !again) return
    e.preventDefault()
    e.stopPropagation()
    if (back ? draft.undo() : draft.redo()) draw()
  })
  const d = dialog({
    title: own ? 'התבנית של המסמך הנוכחי' : 'יוצר תבניות',
    size: 'settings layout-dlg maker-dlg',
    focus: () => nav.querySelector('.active'),
    onClose: () => real?.dispose(),
    beforeClose: () =>
      saved || !draft.changed()
        ? true
        : confirmDlg('לסגור בלי לשמור?', 'השינויים בתבנית לא נשמרו.', 'סגירה בלי שמירה', true),
    body,
    buttons: [
      {
        label: 'שמירת התבנית…',
        cls: 'pri',
        close: false,
        click: () => (topic === 'save' && !query ? save() : open('save'))
      },
      { label: 'ביטול', close: false, click: close => close(null) }
    ]
  })
  draw()
  return d
}
