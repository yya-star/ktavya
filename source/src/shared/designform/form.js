// © רושם
// @ts-check
// טופס העיצוב, לצד העמודים: לשונית לכל נושא, ובכל אחת מה שמשתמשים בו הרבה, והשאר תחת "עוד אפשרויות".
// מה שאין לו משמעות בתבנית הנוכחית לא מוצג.
// הרשימות והפונקציות של המנוע ושל ההגדרות נכנסות כפרמטר (parts), ולכן הטופס לא מייבא אותם ולא מכיר אף עורך.
// parts ו־settings מתוארים ב־docs/shared-libs.md
import { builder, select as choice } from './dom.js'

/** השדות של הטופס, במסמך שהוא עומד בו @param {Document} document */
function controls(document) {
  const el = builder(document)
  const field = (label, input) =>
    el('label', { class: input.type === 'checkbox' ? 'check' : '' }, el('span', {}, label), input)
  const select = (value, options, on) => {
    const s = choice(el, options, value)
    s.onchange = () => on(s.value)
    return s
  }
  const number = (value, min, max, step, on) => {
    const i = el('input', { type: 'number', min, max, step, value })
    i.onchange = () => {
      // שדה ריק או מחוץ לתחום חוזר למה שהיה
      if (i.value !== '' && i.validity.valid) on(+i.value)
      else i.value = String(value)
    }
    return i
  }
  const check = (value, on) => {
    const i = el('input', { type: 'checkbox', checked: value })
    i.onchange = () => on(i.checked)
    return i
  }
  const pairs = (...fields) => el('div', { class: 'pairs' }, fields.flat())
  const part = (name, ...fields) => el('section', {}, el('h3', {}, name), fields)
  return { el, field, select, number, check, pairs, part }
}

const COLS = [
  [1, 'טור אחד'],
  [2, 'שני טורים'],
  [3, 'שלושה טורים']
]
const LEADS = [
  ['', 'בלי הדגשה'],
  ['1', 'מילה ראשונה'],
  ['2', 'שתי מילים'],
  ['3', 'שלוש מילים'],
  ['until', 'עד הנקודה או הנקודתיים']
]
const RESETS = [
  ['none', 'ברצף בכל החיבור'],
  ['h1', 'מחדש בכל כותרת ראשית'],
  ['h2', 'מחדש גם בכותרת משנה'],
  ['h3', 'מחדש גם ברמה 3']
]
const ALIGNS = [
  ['', 'כמו בתבנית'],
  ['right', 'בימין'],
  ['center', 'במרכז'],
  ['left', 'בשמאל']
]
const COVERS = [
  ['', 'בלי'],
  ['plain', 'פשוט'],
  ['frame', 'במסגרת'],
  ['gate', 'שער מצויר'],
  ['full', 'שער מלא'],
  ['dedication', 'הקדשה'],
  ['memorial', 'לעילוי נשמת']
]
const HEADERS = [
  ['doc', 'מהמסמך'],
  ['auto', 'הפרק הנוכחי'],
  ['title', 'שם המסמך'],
  ['', 'בלי']
]
const PAGE_NUMS = [
  ['bottom-center', 'למטה במרכז'],
  ['bottom-outer', 'למטה בצד החיצוני'],
  ['top-outer', 'למעלה'],
  ['', 'בלי']
]
const NUM_FORMS = [
  ['doc', 'כמו במסמך'],
  ['heb', 'אותיות'],
  ['num', 'ספרות'],
  ['daf', 'דף ועמוד']
]
const TABS = [
  ['page', 'דף'],
  ['text', 'טקסט'],
  ['heads', 'כותרות'],
  ['notes', 'הערות'],
  ['refs', 'תוכן ומפתח']
]

export const title = s => (s.main ? 'הערות שוליים' : s.name.replace(/^רושם – /, ''))

// מה שפתוח בטופס נשאר פתוח גם כשהוא נבנה שוב
let tab = 'page',
  level = 1,
  system = ''
const opened = new Set()

/**
 * @param {HTMLElement} root @param {any} settings @param {any} book @param {any} picker בורר הגופנים @param {any} parts
 * @param {{ changed: (again?: boolean) => void, close: () => void }} on changed(true) – גם הטופס עצמו השתנה
 */
export function buildForm(root, settings, book, picker, parts, { changed, close }) {
  const {
    PAPERS,
    SPACING,
    HEAD,
    MARKS,
    HEAD_NUMS,
    PARA_NUMS,
    DECOS,
    RULE_STYLES,
    SIDE_PLACES,
    SIDE_LOOKS,
    SIDE_ALIGN,
    SIDE_COLORS,
    SIDE_HEIGHTS,
    STARTS
  } = parts
  const { el, field: plain, select, number, check, pairs, part } = controls(root.ownerDocument)
  const v = settings.values,
    free = ['regular', 'classic'].includes(v.template),
    // direct – ההגדרות הן של החיבור עצמו, ולכן אין "כמו במסמך"
    zones = v.extra?.zones && v.extra.base === v.template,
    asDoc = list => (parts.direct ? list.filter(([k]) => k !== 'doc') : list)
  /** key – לתוכנה שאין בה מקבילה לשדה (hidden), או שהוא נקבע בה במקום אחר (locked – ההסבר) */
  const field = (label, input, key = '') => {
    if (parts.hidden?.includes(key)) return null
    const f = plain(label, input),
      why = key && parts.locked?.(key, system)
    if (why) {
      input.disabled = true
      f.title = why
    }
    return f
  }
  const set = (k, again) => x => {
    settings.set(k, x)
    changed(again)
  }
  const font = (value, empty, on) => picker.field(value, empty, on)
  const redraw = () => buildForm(root, settings, book, picker, parts, { changed, close })
  const more = (...fields) => {
    const own = fields.flat().filter(Boolean)
    if (!own.length) return null
    const d = el('details', { open: opened.has(tab) }, el('summary', {}, 'עוד אפשרויות'), own)
    d.ontoggle = () => (d.open ? opened.add(tab) : opened.delete(tab))
    return d
  }
  /** כפתורי בחירה של מה שמוצג: רמת כותרת, או מערכת */
  const pick = (name, options, value, on) =>
    el(
      'div',
      { class: 'pick', role: 'group', 'aria-label': name },
      options.map(([k, text, color]) => {
        const b = el('button', { type: 'button', 'aria-pressed': String(k === value) }, text)
        if (color) b.style.boxShadow = 'inset 0 -3px ' + color
        b.onclick = () => {
          on(k)
          redraw()
        }
        return b
      })
    )

  const page = () => [
    field(
      'גודל',
      select(
        v.paper,
        asDoc([['doc', 'כמו במסמך'], ...Object.keys(PAPERS).map(p => [p, p]), ['own', 'מידה אחרת']]),
        x => {
          const [w, h] = settings.paper(book.page)
          settings.assign({ paper: x, ...(x === 'own' && { w, h }) })
          changed(true)
        }
      )
    ),
    v.paper === 'own' &&
      pairs(field('רוחב', number(v.w, 50, 600, 1, set('w'))), field('גובה', number(v.h, 50, 900, 1, set('h')))),
    !parts.direct &&
      field(
        'שוליים',
        select(
          v.margin ? 'own' : 'doc',
          [
            ['doc', 'כמו במסמך'],
            ['own', 'לפי מידה']
          ],
          x => {
            const p = book.page,
              own = x === 'own'
            settings.assign({
              margin: own ? 20 : 0,
              top: own && p ? p.top : 0,
              bottom: own && p ? p.bottom : 0,
              inner: own && p ? p.right : 0,
              outer: own && p ? p.left : 0
            })
            changed(true)
          }
        )
      ),
    parts.direct && el('p', { class: 'hint' }, 'שוליים, במ״מ'),
    (parts.direct || v.margin > 0) && [
      pairs(
        [
          ['top', 'למעלה'],
          ['bottom', 'למטה'],
          ['inner', v.mirror ? 'בפנים' : 'בימין'],
          ['outer', v.mirror ? 'בחוץ' : 'בשמאל']
        ].map(([k, name]) =>
          field(name, number(v[k] || v.margin, parts.direct ? 0 : 5, 90, parts.direct ? 0.5 : 1, set(k)))
        )
      ),
      field('מתחלפים בין ימין לשמאל', check(v.mirror, set('mirror', true)), 'mirror')
    ],
    field(
      'כותרת עליונה',
      select(
        v.header,
        parts.HEADERS || asDoc(zones ? [HEADERS[0], ['zones', 'של התבנית'], ...HEADERS.slice(1)] : HEADERS),
        set('header')
      ),
      'header'
    ),
    field('מספר העמוד', select(v.pageNum, parts.PAGE_NUMS || PAGE_NUMS, set('pageNum')), 'pageNum'),
    field(
      'צורת המספר',
      select(v.pageNumFmt, parts.NUM_FORMS || asDoc(NUM_FORMS), set('pageNumFmt', true)),
      'pageNumFmt'
    ),
    v.pageNumFmt === 'daf' && field('הדף הראשון', number(v.firstDaf, 2, 400, 1, set('firstDaf'))),
    field('דף שער', select(v.cover, COVERS, set('cover', true)), 'cover'),
    v.cover && el('p', { class: 'hint' }, 'השער הוא מה שכתוב לפני מעבר העמוד הראשון במסמך')
  ]

  const text = () => {
    const spacing = Object.keys(SPACING).find(k => Object.entries(SPACING[k][1]).every(([x, y]) => v[x] === y)) || '',
      several = free && (v.cols || Math.max(1, ...(book.page?.sections || []).map(s => s.cols))) > 1,
      beside =
        several ||
        v.template === 'mb' ||
        [...book.systems].sort((a, b) => a.main - b.main).some((s, i) => settings.of(s, i).cols > 1)
    return [
      field('גופן', font(v.font, parts.direct ? null : 'כמו בכתיבה', set('font'))),
      field('גודל', number(v.size || book.base.size || 12, 6, 40, 0.5, set('size'))),
      field(
        'צפיפות',
        select(
          spacing,
          [...(spacing ? [] : [['', 'לפי מידה']]), ...Object.entries(SPACING).map(([k, x]) => [k, x[0]])],
          k => {
            if (SPACING[k]) settings.assign(SPACING[k][1])
            changed(true)
          }
        )
      ),
      parts.textHint && el('p', { class: 'hint' }, parts.textHint),
      free &&
        field(
          'טורים',
          select(v.cols, parts.direct ? COLS : [[0, 'כמו במסמך'], ...COLS], x => set('cols', true)(+x))
        ),
      several && field('שורות הטורים זו מול זו', check(v.colGrid, set('colGrid', true)), 'colGrid'),
      more(
        field('ריווח שורות', number(v.lh, 0.8, 3, 0.05, set('lh', true))),
        field('רווח בין פסקאות', number(v.gap, 0, 40, 1, set('gap', true))),
        field('מספור הפסקאות', select(v.paraNum, PARA_NUMS, set('paraNum'))),
        field('שורה אחרונה במרכז', check(v.lastCenter, set('lastCenter')), 'lastCenter'),
        field('להצר רווחים כשמילה כמעט נכנסת', check(v.shrink, set('shrink')), 'shrink'),
        several && field('קו בין הטורים', check(v.colRule, set('colRule'))),
        beside &&
          !(several && v.colGrid) &&
          field('סוף הטורים באותו גובה', check(v.alignCols, set('alignCols')), 'alignCols'),
        several && field('כותרות בתוך הטור', check(v.headIn, set('headIn')), 'headIn')
      )
    ]
  }

  const heads = () => {
    const h = { ...HEAD, ...v.heads[level] }
    const own = (k, again) => x => {
      settings.setHead(level, k, x)
      changed(again)
    }
    const nums = h.num === 'custom' ? [...HEAD_NUMS, ['custom', parts.CUSTOM_NUM || 'מהתבנית']] : HEAD_NUMS,
      // direct – כל רמה היא סגנון שלם, ואין ממה לקחת מה שלא נקבע בה
      orElse = (name, list) => (parts.direct ? list : [['', name], ...list])
    const levels = [
      pick(
        'רמת כותרת',
        [1, 2, 3, 4].map(n => [n, 'כותרת ' + n]),
        level,
        n => (level = n)
      ),
      field('גופן', font(h.font, parts.direct ? null : 'כמו בתבנית', own('font'))),
      field('גודל', number(h.size || '', 6, 60, 0.5, own('size'))),
      field('מספור', select(h.num, nums, own('num')), 'headNum'),
      field('עיטור', select(h.deco, orElse('כמו בכולן', DECOS), own('deco'))),
      more(
        field('יישור', select(h.align, parts.HEAD_ALIGNS || ALIGNS, own('align'))),
        field('מתחילה', select(h.start, orElse('בהמשך העמוד', STARTS), own('start', true))),
        (parts.direct ? h.start !== 'none' : h.start) &&
          field('נמוך מראש העמוד במ״מ', number(h.drop, 0, 150, parts.direct ? 0.5 : 5, own('drop')))
      )
    ]
    if (parts.direct) return levels
    return [
      part(
        'כל הכותרות',
        field('עיטור', select(v.deco, [['', 'כמו בתבנית'], ...DECOS], set('deco'))),
        field('גופן, גודל ויישור כמו במסמך', check(v.docHeads, set('docHeads')))
      ),
      part('רמה אחת', ...levels)
    ]
  }

  const notes = () => {
    const fields = parts.createFields({ el, field, select, check, font })
    // המקום ברשימה קובע את ברירת המחדל של המערכת, ולכן הסדר כאן זהה לזה של העימוד (buildMeta)
    const list = [...book.systems].sort((a, b) => a.main - b.main)
    if (!list.some(s => s.id === system)) system = (list.find(s => s.count) || list[0])?.id
    const i = list.findIndex(s => s.id === system),
      s = list[i]
    if (!s) return []
    const c = settings.of(s, i)
    const own = (k, again) => x => {
      settings.setSystem(s, k, x)
      changed(again)
    }
    const beside = (name, k, options) =>
      field(
        name,
        select(v.side[k], options, x => {
          settings.setSide(k, x)
          changed()
        }),
        'sideHead'
      )
    const L = parts.layoutOf(book, settings),
      sec = L.sections.find(x => x.systems[0] === s.id),
      margin = c.place === 'margin',
      bottom = c.place === 'bottom',
      plain = v.template !== 'parallel', // שם המנוע מסדר בעצמו
      fine = fields.section(sec, L, settings.values.systems[settings.key(s)] || {}, (k, x) => {
        if (x === undefined) settings.clearSystem(s, k)
        else settings.setSystem(s, k, x)
        changed(true)
      }),
      extra = plain ? fine : { letters: [], lines: [], opening: [], title: [], place: [] }
    const group = (name, ...list) => {
      const own = list.flat().filter(Boolean)
      if (!own.length) return null
      const d = el('details', { class: 'group', open: opened.has(name) }, el('summary', {}, name), own)
      d.ontoggle = () => (d.open ? opened.add(name) : opened.delete(name))
      return d
    }
    const places = () => {
      const keys = parts.keysOf(list),
        of = sec => list.find(x => x.id === sec.systems[0]) || null
      return parts.buildPlaces(
        el,
        L,
        sec => (of(sec) ? { name: title(of(sec)), color: of(sec).color || '#777' } : null),
        sec?.id,
        {
          choose: sec => {
            system = sec.systems[0]
            redraw()
          },
          done: () => {
            settings.arrange(
              parts.pageOf(L, keys),
              L.sections
                .filter(of)
                .map(x => [
                  of(x),
                  x.position === 'hidden'
                    ? { show: false }
                    : { show: true, place: x.position, ...(x.marginSide && { marginSide: x.marginSide }) }
                ])
            )
            changed(true)
          }
        }
      )
    }
    return [
      plain &&
        !parts.hidden?.includes('places') &&
        (list.length > 1 || ['gemara', 'sa'].includes(v.template)) &&
        group('מי עומד איפה', places()),
      list.length > 1 &&
        pick(
          'מערכת',
          list.map(x => [x.id, title(x), x.color]),
          system,
          id => (system = id)
        ),
      parts.noteHint && el('p', { class: 'hint' }, parts.noteHint),
      field('מוצגת בעימוד', check(c.show, own('show', true)), 'noteShow'),
      c.show && [
        field('מקום', select(c.place, parts.placesOf(v.template), own('place', true)), 'notePlace'),
        field('ציון', select(c.mark, MARKS, own('mark', true)), 'noteMark'),
        field('גופן', font(c.font, parts.direct ? null : 'כמו בכתיבה', own('font')), 'noteFont'),
        field('גודל', number(c.size, 5, 30, 0.5, own('size')), 'noteSize'),
        bottom &&
          v.template !== 'mb' &&
          field(
            'טורים',
            select(sec.columns, COLS, x => own('cols', true)(+x)),
            'noteCols'
          ),
        margin && !sec.marginSide && [beside('צד', 'side', SIDE_PLACES), beside('מראה', 'look', SIDE_LOOKS)],
        group('אותיות', extra.letters),
        group(
          'שורות ופסקאות',
          (!margin || sec.marginSide) &&
            field('הערות זו אחר זו באותה שורה', check(c.runIn, own('runIn', true)), 'runIn'),
          extra.lines
        ),
        group(
          'פתיחה ושם',
          field('תחילת ההערה', select(c.lead, LEADS, own('lead', true)), 'lead'),
          extra.opening,
          (!margin || sec.marginSide) &&
            field('שם המערכת מעל ההערות', check(sec.showTitle, own('title', true)), 'noteTitle'),
          extra.title
        ),
        c.mark !== 'none' &&
          group(
            'מספור',
            field('מספור', select(c.reset, parts.RESETS || RESETS, own('reset')), 'noteMark'),
            field('ציון בצבע המערכת', check(c.ink, own('ink')), 'noteMark')
          ),
        group(
          'טורים ומקום',
          margin &&
            !sec.marginSide && [
              beside('יישור', 'align', SIDE_ALIGN),
              beside('צבע', 'color', SIDE_COLORS),
              beside('גובה', 'at', SIDE_HEIGHTS),
              field(
                'מודגש',
                check(v.side.bold, x => {
                  settings.setSide('bold', x)
                  changed()
                }),
                'sideHead'
              )
            ],
          extra.place,
          bottom &&
            field('קו לפני המערכת הזו', select(c.rule, [['', 'כמו בכולן'], ...RULE_STYLES], own('rule')), 'noteRule')
        )
      ],
      ['gemara', 'sa'].includes(v.template) &&
        part(
          'שני הפירושים שבצדדים',
          ...fields.sides(L, v.pages[v.template]?.sides || {}, (k, x) => {
            const { [k]: _, ...sides } = v.pages[v.template]?.sides || {}
            settings.setPage({ sides: x === undefined ? sides : { ...sides, [k]: x } })
            changed(true)
          })
        ),
      part(
        'כל ההערות',
        field(
          'קו בין הטקסט להערות',
          select(v.rule, parts.direct ? RULE_STYLES : [['', 'כמו בתבנית'], ...RULE_STYLES], set('rule'))
        ),
        // תוכנה שיש בה קו אחד בדפי הכתיבה וקו אחר בעימוד הספר
        parts.BOOK_RULES && field('קו בעימוד הספר', select(v.bookRule, parts.BOOK_RULES, set('bookRule')))
      )
    ]
  }

  const refs = () => [
    field(
      'תוכן עניינים',
      select(
        v.toc,
        asDoc([
          ['doc', 'כמו במסמך'],
          // הוכנס ביד במקום אחר בחיבור
          ...(v.toc === 'here' ? [['here', 'במקום שבו הוא עומד']] : []),
          ['start', 'בתחילת החיבור'],
          ['end', 'בסוף החיבור'],
          ['', 'בלי']
        ]),
        set('toc', true)
      ),
      'toc'
    ),
    ['start', 'end', 'here'].includes(v.toc) && field('עד רמה', number(v.tocDepth, 1, 4, 1, set('tocDepth')), 'toc'),
    book.marked.size
      ? field('מפתח עניינים בסוף', check(v.index, set('index')), 'index')
      : el('p', { class: 'hint' }, parts.indexHint),
    field('מפתח מקורות בסוף', check(v.sources, set('sources')), 'sources'),
    v.sources &&
      el(
        'p',
        { class: 'hint' },
        'הפסוקים, הדפים והסימנים שכתובים בחיבור, לפי סדר הספרים, עם מספרי העמודים. נאסף רק מה שכתוב במפורש, למשל: בראשית א, ב; ברכות ב ע״א; או״ח סימן א'
      )
  ]

  const tabs = parts.TABS ? TABS.filter(t => parts.TABS.includes(t[0])) : TABS
  if (!tabs.some(t => t[0] === tab)) tab = tabs[0][0]
  const names = el(
    'div',
    { class: 'tabs', role: 'tablist' },
    tabs.map(([id, name]) => {
      const b = el(
        'button',
        {
          type: 'button',
          role: 'tab',
          id: 'tab-' + id,
          tabIndex: id === tab ? 0 : -1,
          'aria-selected': String(id === tab),
          'aria-controls': 'fields'
        },
        name
      )
      b.dataset.tab = id
      b.onclick = () => {
        tab = id
        redraw()
      }
      return b
    })
  )
  names.onkeydown = e => {
    const by = { ArrowLeft: 1, ArrowRight: -1 }[e.key] // מימין לשמאל: הבאה היא משמאל
    if (!by) return
    e.preventDefault()
    tab = tabs[(tabs.findIndex(t => t[0] === tab) + by + tabs.length) % tabs.length][0]
    redraw()
    const now = /** @type {HTMLElement} */ (root.querySelector('[aria-selected=true]'))
    now.focus()
  }
  const reset = el('button', { type: 'button', title: 'כל ההגדרות, בכל הלשוניות' }, 'חזרה לברירת המחדל')
  reset.onclick = () => {
    settings.reset()
    changed(true)
  }
  const end = el('button', { type: 'button', class: 'done' }, 'סגירה')
  end.onclick = close

  // הטופס נבנה שוב אחרי כל בחירה שמשנה אותו; מי שעובד במקלדת נשאר באותו שדה
  const old = /** @type {HTMLElement | null} */ (root.querySelector('#fields')),
    same = old?.dataset.tab === tab,
    all = () =>
      /** @type {HTMLElement[]} */ ([...root.querySelectorAll('#fields :is(input, select, button, summary)')]),
    at = same ? all().findIndex(x => x === root.ownerDocument.activeElement) : -1,
    scroll = same ? old.scrollTop : 0
  const body = el(
    'div',
    { id: 'fields', role: 'tabpanel', 'aria-labelledby': 'tab-' + tab },
    { page, text, heads, notes, refs }[tab]().flat(3)
  )
  body.dataset.tab = tab
  root.replaceChildren(
    ...(tabs.length > 1 ? [names] : []),
    body,
    ...(parts.direct ? [] : [el('footer', {}, reset, end)])
  )
  body.scrollTop = scroll
  if (at >= 0) all()[at]?.focus()
}
