// יוצר תבניות העימוד: חלון בשלבים – מאיפה מתחילים, העמוד, הביאורים, שם ושמירה.
// בכל שלב שאלה פשוטה, ובצד ציור של שני עמודים שמתעדכן מיד (layoutsketch.js).
// התוצאה – תבנית עימוד אישית (doc/mylayout.js) שאפשר להחיל מיד על החיבור.
import { el, clone } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { TEMPLATES, PAGE_SIZES, templateLayout, ensureSystemsAssigned } from '../../doc/model.js'
import { MINE, layoutFromRecord, layoutToRecord } from '../../doc/mylayout.js'
import { myLayouts, myLayoutById, saveMyLayout, deleteMyLayout } from '../../io/layoutstore.js'
import { dialog, confirmDlg, toast } from '../dom.js'
import { layoutSketch } from './layoutsketch.js'
import { realPreview } from './layoutreal.js'
import { PICTURES, LEAD_CHOICES, leadOfSection, setSectionLead } from '../styles/bodynotes.js'

const SIDE = new Set(['inner', 'outer', 'right', 'left'])
const MARGINS = [
  ['narrow', 'צרים', { top: 15, bottom: 15, inner: 17, outer: 13 }],
  ['normal', 'רגילים', { top: 20, bottom: 20, inner: 22, outer: 18 }],
  ['wide', 'רחבים', { top: 25, bottom: 25, inner: 28, outer: 22 }]
]
const PAGE_NUMS = [
  ['bottom-center', 'למטה במרכז'],
  ['bottom-outer', 'למטה בצד החיצוני'],
  ['top-outer', 'למעלה בכותרת'],
  ['', 'בלי מספר']
]
const SIZES = [
  ['small', 'קטנות', 9],
  ['normal', 'רגילות', 10.5],
  ['big', 'גדולות', 12]
]
// מקום המדור: [ערך, שם, ציור – איפה האזור הצבוע בדף]
const zonePic = (x, y, w, h) =>
  `<svg viewBox="0 0 22 28" width="22" height="28" aria-hidden="true"><rect x=".5" y=".5" width="21" height="27" rx="1.5" fill="none" stroke="currentColor" opacity=".5"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1" fill="var(--acc)"/></svg>`
const PLACES = [
  ['bottom', 'למטה', zonePic(3, 18, 16, 7)],
  ['inner', 'בצד הפנימי', zonePic(14, 3, 5, 14)],
  ['outer', 'בצד החיצוני', zonePic(3, 3, 5, 14)],
  ['margin', 'בשוליים', zonePic(0.8, 3, 1.8, 14)],
  ['end', 'בסוף החיבור', zonePic(3, 10, 16, 2)],
  ['hidden', 'לא מודפס', zonePic(0, 0, 0, 0)]
]

/** סוג המנוע מתאים למקומות המדורים: פירוש בצד – שולחן ערוך (או גמרא אם התחילו ממנה); בלי צד – משנה ברורה או רגיל */
export function fitKind(L) {
  const sides = L.sections.some(s => SIDE.has(s.position) && s.systems?.length)
  if (sides) return L.template === 'gemara' ? 'gemara' : 'sa'
  return L.template === 'sa' || L.template === 'gemara' ? 'mb' : L.template
}

function choice(items, value, onPick, cls = '') {
  return el(
    'div',
    { class: 'lw-choice ' + cls, role: 'radiogroup' },
    ...items.map(([k, name, pic]) =>
      el(
        'button',
        {
          type: 'button',
          role: 'radio',
          class: k === value ? 'on' : '',
          'aria-checked': String(k === value),
          onclick: () => onPick(k)
        },
        pic ? el('span', { class: 'lw-pic', html: pic }) : null,
        el('span', {}, name)
      )
    )
  )
}
const question = (text, ...rest) => el('div', { class: 'lw-q' }, el('div', { class: 'lw-qt' }, text), ...rest)

export function layoutWizard(editId = null) {
  const meta = docState.meta
  if (!meta || meta.word || meta.leaflet) return toast('יוצר התבניות פועל בחיבור רושם רגיל.')
  const systems = meta.systems
  let draft = null
  let baseKey = null
  let step = 0
  let name = ''
  let applyNow = true
  const sysOf = id => systems.find(s => s.id === id)
  const nameOf = s =>
    s.systems
      .map(id => sysOf(id)?.name)
      .filter(Boolean)
      .join(' + ') || s.title
  const colorOf = s => sysOf(s.systems[0])?.color || ''

  function start(key) {
    baseKey = key
    if (key === 'doc') draft = clone(meta.layout)
    else if (key.startsWith(MINE)) draft = layoutFromRecord(myLayoutById(key.slice(MINE.length)), systems)
    else {
      draft = templateLayout(key, systems)
      draft.page = { ...draft.page, ...pick(meta.layout.page, ['size', 'w', 'h']) }
    }
    const m = { systems, layout: draft }
    ensureSystemsAssigned(m)
    draft = m.layout
    name = draft.mine?.name || (key === 'doc' ? 'העימוד שלי' : (TEMPLATES[key]?.name || '') + ' – שלי')
  }
  const pick = (o, keys) => Object.fromEntries(keys.filter(k => o[k] != null).map(k => [k, o[k]]))
  start(
    editId ? MINE + editId : meta.layout.mine && myLayoutById(meta.layout.mine.id) ? MINE + meta.layout.mine.id : 'doc'
  )

  const left = el('div', { class: 'lw-step' })
  const right = el('div', { class: 'lw-sketch' })
  // בצד: ציור (מיידי) או תצוגה אמיתית – עימוד במנוע של רושם
  let real = null
  const view = el('div', { class: 'lw-view' })
  const modes = el('div', { class: 'lw-modes' })
  function paint() {
    draft.template = fitKind(draft)
    modes.replaceChildren(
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
    if (real) {
      if (right.firstChild !== real.el) right.replaceChildren(real.el)
      real.update(draft)
    } else right.replaceChildren(layoutSketch(draft, nameOf, colorOf))
  }
  view.append(modes, right)
  const steps = el('ol', { class: 'lw-steps' })
  const STEPS = ['מאיפה מתחילים', 'העמוד', 'הביאורים', 'שם ושמירה']
  let prevBtn, nextBtn

  function redraw() {
    steps.replaceChildren(
      ...STEPS.map((t, i) =>
        el(
          'li',
          {
            class: i === step ? 'on' : i < step ? 'done' : '',
            onclick: () => {
              step = i
              redraw()
            }
          },
          t
        )
      )
    )
    left.replaceChildren(...[stepBase, stepPage, stepNotes, stepSave][step]())
    paint()
    if (prevBtn) prevBtn.hidden = step === 0
    if (nextBtn) nextBtn.textContent = step === STEPS.length - 1 ? 'שמירה' : 'הבא ›'
  }

  function stepBase() {
    const cards = [['doc', 'העימוד של החיבור הזה', 'כמו שהוא עכשיו']]
    for (const [k, t] of Object.entries(TEMPLATES)) cards.push([k, t.name, t.desc])
    for (const r of myLayouts()) cards.push([MINE + r.id, r.name, 'מהתבניות שלי'])
    return [
      question(
        'מאיפה מתחילים?',
        el(
          'div',
          { class: 'lw-cards' },
          ...cards.map(([k, n, d]) =>
            el(
              'button',
              {
                type: 'button',
                class: 'lw-card' + (k === baseKey ? ' on' : ''),
                onclick: () => {
                  start(k)
                  redraw()
                }
              },
              el('b', {}, n),
              el('span', {}, d)
            )
          )
        )
      ),
      el('p', { class: 'hint' }, 'אחר כך משנים מה שרוצים. התבניות הקבועות עצמן לא משתנות.')
    ]
  }

  function stepPage() {
    const P = draft.page
    const margin = MARGINS.find(([, , m]) => Object.entries(m).every(([k, v]) => P[k] === v))?.[0] || ''
    const set = fn => v => {
      fn(v)
      redraw()
    }
    return [
      question(
        'גודל הדף',
        choice(
          Object.keys(PAGE_SIZES).map(k => [k, k]),
          P.size,
          set(k => Object.assign(P, { size: k, w: PAGE_SIZES[k][0], h: PAGE_SIZES[k][1] }))
        )
      ),
      question(
        'השוליים',
        choice(
          MARGINS.map(([k, n]) => [k, n]),
          margin,
          set(k => Object.assign(P, MARGINS.find(m => m[0] === k)[2]))
        ),
        margin ? null : el('div', { class: 'hint' }, 'השוליים עכשיו מותאמים אישית.')
      ),
      question(
        'הצד שליד הכריכה',
        choice(
          [
            [true, 'רחב יותר (כמו בספר)'],
            [false, 'שווה לצד החיצוני']
          ],
          P.mirror !== false,
          set(v => (P.mirror = v))
        )
      ),
      question(
        'כותרת בראש כל עמוד',
        choice(
          [
            [true, 'כן'],
            [false, 'לא']
          ],
          P.header !== false,
          set(v => (P.header = v))
        )
      ),
      question(
        'מספר העמוד',
        choice(
          PAGE_NUMS,
          P.pageNum || '',
          set(v => (P.pageNum = v))
        )
      )
    ]
  }

  function sectionCard(s) {
    const set = fn => v => {
      fn(v)
      redraw()
    }
    const size = SIZES.reduce((a, b) =>
      Math.abs(b[2] - (s.fontSize || 10.5)) < Math.abs(a[2] - (s.fontSize || 10.5)) ? b : a
    )
    const toggle = (field, label) =>
      el(
        'button',
        {
          type: 'button',
          class: 'bn-toggle' + (s[field] ? ' on' : ''),
          'aria-pressed': String(!!s[field]),
          onclick: () => {
            if (s[field]) delete s[field]
            else s[field] = true
            redraw()
          }
        },
        el('span', { class: 'bn-pic', html: PICTURES[field] }),
        el('span', {}, label)
      )
    const leadSel = el(
      'select',
      { 'aria-label': 'דיבור המתחיל', onchange: () => (setSectionLead(s, leadSel.value), redraw()) },
      ...LEAD_CHOICES.map(([k, n]) => el('option', { value: k, selected: leadOfSection(s) === k }, n))
    )
    const bottom = s.position === 'bottom'
    const more = el(
      'details',
      { class: 'lw-more' },
      el('summary', {}, 'אפשרויות נוספות'),
      el(
        'label',
        { class: 'lw-chk' },
        el('input', {
          type: 'checkbox',
          checked: s.runIn !== false,
          onchange: e => ((s.runIn = e.target.checked), redraw())
        }),
        'הביאורים ברצף, בלי שורה חדשה לכל ביאור'
      ),
      el(
        'label',
        { class: 'lw-chk' },
        el('input', {
          type: 'checkbox',
          checked: !!s.showTitle,
          onchange: e => ((s.showTitle = e.target.checked), redraw())
        }),
        'כותרת מעל: ',
        el('input', {
          type: 'text',
          value: s.title || '',
          maxlength: 40,
          onchange: e => (s.title = e.target.value.trim() || s.title)
        })
      ),
      el(
        'label',
        { class: 'lw-chk' },
        el('input', {
          type: 'checkbox',
          checked: s.rule !== false,
          onchange: e => ((s.rule = e.target.checked), redraw())
        }),
        'קו דק מעל'
      ),
      bottom
        ? el(
            'label',
            { class: 'lw-chk' },
            el('input', {
              type: 'checkbox',
              checked: !!s.colRule,
              onchange: e => ((s.colRule = e.target.checked), redraw())
            }),
            'קו בין הטורים'
          )
        : null,
      el(
        'div',
        { class: 'lw-row' },
        'צד קבוע: ',
        choice(
          [
            ['right', 'תמיד מימין'],
            ['left', 'תמיד משמאל']
          ],
          s.position,
          set(v => (s.position = v)),
          'sm'
        )
      )
    )
    if (s.lead && s.lead !== 'none') leadSel.value = leadOfSection(s)
    const dot = el('i', { class: 'lw-dot' })
    dot.style.background = colorOf(s) || 'var(--muted)'
    return el(
      'div',
      { class: 'lw-sec' },
      el('div', { class: 'lw-sec-name' }, dot, nameOf(s)),
      el(
        'div',
        { class: 'lw-row' },
        el('span', { class: 'lw-lbl' }, 'איפה?'),
        choice(
          PLACES,
          s.position,
          set(v => (s.position = v)),
          'places'
        )
      ),
      bottom
        ? el(
            'div',
            { class: 'lw-row' },
            el('span', { class: 'lw-lbl' }, 'טורים'),
            choice(
              [
                [1, 'אחד'],
                [2, 'שניים'],
                [3, 'שלושה']
              ],
              s.columns || 1,
              set(v => {
                s.columns = v
                s.colsManual = true
              })
            )
          )
        : null,
      s.position === 'hidden'
        ? null
        : el(
            'div',
            { class: 'lw-row' },
            el('span', { class: 'lw-lbl' }, 'האותיות'),
            choice(
              SIZES.map(([k, n]) => [k, n]),
              size[0],
              set(k => (s.fontSize = SIZES.find(x => x[0] === k)[2]))
            )
          ),
      s.position === 'hidden'
        ? null
        : el(
            'div',
            { class: 'lw-row lw-three' },
            toggle('indent2', 'הזחת שורה שנייה'),
            el('label', { class: 'bn-cell' }, el('span', { class: 'bn-pic', html: PICTURES.lead }), leadSel),
            toggle('lastCenter', 'שורה אחרונה במרכז')
          ),
      s.position === 'hidden' ? null : more
    )
  }

  function stepNotes() {
    const secs = draft.sections.filter(s => s.systems?.length)
    const hasSide = secs.some(s => SIDE.has(s.position))
    const out = [question('איפה יופיע כל סוג ביאור, ואיך?')]
    if (hasSide) {
      const val = Math.round((draft.body.sideWidth || 0.26) * 100)
      const out2 = el('output', {}, val + '%')
      out.push(
        question(
          'רוחב הפירושים שבצד',
          el(
            'div',
            { class: 'lw-row' },
            el('input', {
              type: 'range',
              min: 15,
              max: 45,
              value: val,
              'aria-label': 'רוחב הפירושים שבצד',
              oninput: e => {
                draft.body.sideWidth = +e.target.value / 100
                out2.textContent = e.target.value + '%'
                paint()
              }
            }),
            out2
          )
        )
      )
    }
    out.push(...secs.map(sectionCard))
    return out
  }

  function stepSave() {
    const inp = el('input', { type: 'text', value: name, maxlength: 60, oninput: e => (name = e.target.value) })
    return [
      question('איך לקרוא לתבנית?', inp),
      el(
        'label',
        { class: 'lw-chk' },
        el('input', { type: 'checkbox', checked: applyNow, onchange: e => (applyNow = e.target.checked) }),
        'להחיל אותה עכשיו על החיבור הפתוח'
      ),
      el(
        'p',
        { class: 'hint' },
        'התבנית תופיע בהגדרות העימוד, ברשימת התבניות וב"מסמך חדש". אפשר לייצא אותה לקובץ ולשלוח לאחרים.'
      )
    ]
  }

  async function save(close) {
    const n = name.trim()
    if (!n) return toast('צריך שם לתבנית.')
    draft.template = fitKind(draft)
    // אותו שם כמו התבנית שממנה התחילו – עדכון שלה; שם אחר – תבנית חדשה
    if (draft.mine && (draft.mine.name !== n || myLayoutById(draft.mine.id)?.plugin)) delete draft.mine
    const clash = myLayouts().find(r => r.name === n && !r.plugin && r.id !== draft.mine?.id)
    if (clash) {
      if (!(await confirmDlg('שמירת תבנית', 'כבר יש תבנית בשם "' + n + '". להחליף אותה?', 'החלפה', true))) return
      deleteMyLayout(clash.id)
    }
    const rec = layoutToRecord({ systems, layout: draft }, n, 'מבוססת על ' + (TEMPLATES[draft.template]?.name || ''))
    try {
      saveMyLayout(rec)
    } catch (e) {
      return toast(e.message)
    }
    close()
    if (applyNow) services.ui.setTemplate(MINE + rec.id)
    else toast('התבנית "' + n + '" נשמרה.')
  }

  const d = dialog({
    title: 'יוצר תבניות עימוד',
    size: 'wide',
    onClose: () => real?.dispose(),
    body: el('div', { class: 'lw' }, steps, el('div', { class: 'lw-main' }, left, view)),
    buttons: [
      { label: '‹ הקודם', cls: 'lw-prev', close: false, click: () => ((step = Math.max(0, step - 1)), redraw()) },
      {
        label: 'הבא ›',
        cls: 'pri lw-next',
        close: false,
        click: close => {
          if (step < STEPS.length - 1) {
            step++
            redraw()
          } else save(close)
        }
      },
      { label: 'ביטול' }
    ]
  })
  prevBtn = d.box.querySelector('.lw-prev')
  nextBtn = d.box.querySelector('.lw-next')
  redraw()
  return d
}
