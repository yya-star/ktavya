// © רושם
// @ts-check
// מה שנקבע לכל מפרש לחוד, בטופס העיצוב: קבוצות באותו סדר כמו ברושם. מה שלא פועל במקום של המפרש לא מוצג

const RULES = 'rules' // כאן נכנסים סגנונות הקו של התוכנה
const AS = ['', 'כמו בתבנית']
const ALIGN = [
  ['justify', 'לשני הצדדים'],
  ['right', 'לימין'],
  ['center', 'למרכז'],
  ['left', 'לשמאל']
]
const percent = { show: v => Math.round(v * 1000) / 10, keep: v => Math.round(v * 10) / 1000 }

// [שם השדה, הכיתוב, סוג, פרטים]. מספר: [מהכי קטן, עד הכי גדול, קפיצה]
const LETTERS = [
    ['color', 'צבע הטקסט', 'color'],
    ['bold', 'אותיות מודגשות', 'flag'],
    [
      'points',
      'ניקוד וטעמים',
      'list',
      [
        ['', 'כמו שנכתב'],
        ['nikud', 'ניקוד בלי טעמים'],
        ['none', 'בלי ניקוד וטעמים']
      ]
    ],
    ['wordSpace', 'רווח בין מילים, באחוזים', 'number', [50, 300, 5]],
    ['track', 'רווח בין אותיות, באלפיות', 'number', [-100, 500, 5]]
  ],
  LINES = [
    ['lh', 'ריווח שורות', 'number', [0.8, 3, 0.05]],
    ['align', 'יישור', 'list', [AS, ...ALIGN]],
    ['firstIndent', 'הזחת שורה ראשונה', 'number', [-10, 10, 0.5]],
    ['noteGap', 'רווח בין הערה להערה, במ״מ', 'number', [0, 30, 0.5]],
    ['startLines', 'שורות לפחות בתחילת הערה, כשאפשר', 'number', [2, 8, 1]],
    ['joinSame', 'הערות על אותה מילה באות ברצף', 'flag'],
    ['lastCenter', 'שורה אחרונה במרכז', 'flag']
  ],
  OPENING = [
    ['leadSize', 'גודל דיבור המתחיל, באחוזים', 'number', [50, 300, 5]],
    ['leadFont', 'גופן דיבור המתחיל', 'font']
  ],
  TITLE = [
    [
      'titleAt',
      'השם בראש העמוד',
      'list',
      [
        ['', 'בלי'],
        ['text', 'במרכז הפירוש'],
        ['gap', 'במרכז הפירוש והרווח שלידו']
      ]
    ],
    ['titleFont', 'גופן השם', 'font'],
    ['titleSize', 'גודל השם', 'number', [5, 40, 0.5]],
    [
      'titleAlign',
      'מקום השם',
      'list',
      [
        ['', 'במרכז'],
        ['right', 'בצד ימין'],
        ['left', 'בצד שמאל']
      ]
    ]
  ],
  PLACE = [
    ['colGap', 'רווח בין הטורים, במ״מ', 'number', [1, 30, 0.5]],
    ['colRule', 'קו בין הטורים', 'flag'],
    ['sideW', 'רוחב הפירוש, באחוזים מהטקסט', 'number', [12, 42, 0.5], percent],
    ['sideGap', 'רווח בינו לבין הטקסט', 'number', [0, 30, 0.1]],
    ['crown', 'שורות פתיחה', 'number', [0, 10, 1]],
    ['sideLine', 'קו בינו לבין הטקסט', 'line'],
    ['soloWrap', 'משני הצדדים כשהפירוש השני חסר בעמוד', 'flag'],
    ['catchword', 'שומר דף בתחתית הפירוש', 'flag'],
    [
      'marginSide',
      'באיזה שול',
      'list',
      [
        ['', 'כמו שאר כותרות הצד'],
        ['inner', 'הפנימי'],
        ['outer', 'החיצוני'],
        ['right', 'הימני'],
        ['left', 'השמאלי']
      ]
    ],
    [
      'marginFlow',
      'הגובה בשול',
      'list',
      [
        ['', 'מראש העמוד, זו אחר זו'],
        ['line', 'מול השורה של הציון']
      ]
    ],
    ['sep', 'מה מעל המדור', 'list', [['', 'כלום'], ['name', 'רווח בלבד'], RULES]]
  ],
  SIDES = [
    ['sideWidth', 'רוחב הפירושים, באחוזים מהטקסט', 'number', [12, 42, 0.5], percent],
    ['crownLines', 'שורות פתיחה', 'number', [0, 10, 1]],
    ['crownGap', 'רווח בין שורות הפתיחה', 'number', [0, 30, 0.1]],
    ['crownAfter', 'שורות ריקות מתחתיהן', 'number', [0, 4, 0.5]],
    ['catchword', 'שומר דף לטקסט', 'flag'],
    ['opener', 'אות פתיחה בראש סימן, בשורות', 'number', [2, 4, 1]]
  ]

/** @param {any} ui הבונים של הטופס: el, field, select, check, font
 * @param {{ sectionOff: (field: string, sec: any, L: any) => string, shownChars: (stored: string) => string,
 *   storedChars: (typed: string) => string, RULE_STYLES: [string, string][], bodyOff?: (field: string, L: any) => string }} rules
 *   sectionOff – '' כשהשדה פועל במקום של המפרש; bodyOff – אותו דבר לשדות של שני הפירושים יחד */
export function createFields(
  { el, field, select, check, font },
  { sectionOff, shownChars, storedChars, RULE_STYLES, bodyOff = () => '' }
) {
  const amount = (value, usual, [min, max, step], { show, keep }, on) => {
    const i = el('input', {
      type: 'number',
      min,
      max,
      step: 'any',
      value: value === undefined ? '' : show(value),
      placeholder: usual === undefined ? 'רגיל' : String(show(usual))
    })
    i.step = step
    // ריק – חזרה למה שהתבנית קובעת. הקפיצה של החיצים אינה מגבלה על מה שמקלידים
    i.onchange = () => {
      const v = i.value.trim() === '' ? null : +i.value
      if (i.validity.badInput || (v !== null && !(v >= min && v <= max)))
        i.value = value === undefined ? '' : show(value)
      else on(v === null ? undefined : keep(v))
    }
    return i
  }
  const color = (value, on) => {
    const own = check(!!value, x => on(x ? pick.value : '')),
      pick = el('input', { type: 'color', value: value || '#7a1f1f', 'aria-label': 'הצבע' })
    pick.onchange = () => on(pick.value)
    own.setAttribute('aria-label', 'צבע משלו')
    return el('span', { class: 'own-color' }, own, value ? pick : null)
  }
  /** @param {any[]} list @param {any} now מה שמוצג בעימוד @param {any} own מה שנקבע ביד @param {(k: string, v: any) => void} on undefined – חזרה לתבנית */
  const build = (list, now, own, on) =>
    list.map(([k, name, kind, detail, unit = { show: v => v, keep: v => v }]) => {
      const set = v => on(k, v)
      if (kind === 'number') return field(name, amount(own[k], now[k], detail, unit, set))
      if (kind === 'flag') return field(name, check(!!now[k], set))
      if (kind === 'line')
        return field(
          name,
          check(now[k] !== false, x => set(x ? '' : false))
        )
      if (kind === 'font') return field(name, font(now[k] || '', 'כמו הפירוש', set))
      if (kind === 'color') return field(name, color(now[k], set))
      return field(
        name,
        select(
          now[k] === undefined ? '' : now[k],
          detail.flatMap(x => (x === RULES ? RULE_STYLES : [x])),
          set
        )
      )
    })

  /** @param {any} sec המדור בעימוד @param {any} L @param {any} own @param {(k: string, v: any) => void} on */
  const section = (sec, L, own, on) => {
    const at = { ...sec, lead: sec.lead === 'none' ? '' : sec.lead },
      works = ([k]) => sectionOff(k, at, L) === '',
      some = list => build(list.filter(works), sec, own, on)
    return {
      letters: some(LETTERS),
      lines: some(LINES),
      opening: [
        sec.lead === 'until' &&
          field(
            'עד אחד מהסימנים האלה',
            leadTo(sec.leadTo, v => on('leadTo', v))
          ),
        ...some(OPENING)
      ],
      title: some(TITLE),
      place: some(PLACE)
    }
  }
  const leadTo = (value, on) => {
    const i = el('input', {
      type: 'text',
      value: shownChars(value),
      maxLength: 12,
      dir: 'rtl',
      class: 'signs',
      title: 'נקודה, נקודתיים, פסיק, מקף, או כל סימן אחר'
    })
    i.onchange = () => on(storedChars(i.value))
    return i
  }
  /** מה שנקבע לשני הפירושים יחד */
  const sides = (L, own, on) =>
    build(
      SIDES.filter(([k]) => (k !== 'crownLines' || L.template === 'gemara') && !bodyOff(String(k), L)),
      L.body,
      own,
      on
    )
  return { section, sides }
}
