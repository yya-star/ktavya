// ההגדרות שכל פירוש קובע לעצמו (doc/pagefields.js): פירוש שבצד הטקסט, מדור בשוליים וקבוצה בתחתית העמוד – ושורות העמוד
// שנוגעות להם. כל פקד מוחק את השדה כשהבחירה היא "כמו בתבנית", ולכן תבנית שלא נגעו בה נשארת כמו שהייתה
import { MARK_FORMATS, el } from '../../../util.js'
import { RULE_STYLES } from '../../../doc/notelook.js'
import { SIDE_WIDTH } from '../../../doc/pagefields.js'
import { chk, num, row, sel } from '../controls.js'
import { SYNC_LABEL } from '../gapsync.js'
import { TRACK } from '../../../doc/spacing.js'
import { wordSpaceField } from '../spacingfields.js'
import { SIDE } from './layoutitems.js'

const AS_TEMPLATE = 'כמו בתבנית'
const put = (o, k, v) => {
  if (v == null || v === '') delete o[k]
  else o[k] = v
}
const within = (v, min, max) => (v == null ? null : Math.max(min, Math.min(max, v)))
const textWidth = ({ page: P }) => P.w - P.inner - P.outer - (P.gutter || 0)
const unit = L => (L.body.gapUnit === 'pct' ? '%' : 'מ״מ')
const PCT = SIDE_WIDTH.map(v => Math.round(v * 100))

function colorField(value, set) {
  const own = el('input', { type: 'checkbox', checked: value ? true : null, 'aria-label': 'צבע משלו' }),
    color = el('input', { type: 'color', value: value || '#000000', 'aria-label': 'צבע הטקסט' })
  own.addEventListener('change', () => set(own.checked ? color.value : null))
  color.addEventListener('change', () => set(color.value))
  return el('div', { class: 'lm-flex' }, own, color)
}

/** הסימון של ההערות: צורת הציון, הגבהה והדגשה. נשמר בסוג ההערה עצמו @param {any[]} systems @param {() => void} done */
export function markFields(systems, done) {
  const [one] = systems
  if (!one) return {}
  const set = (k, v) => {
    for (const x of systems) x[k] = v
    done()
  }
  const flag = (k, name) =>
    el('input', {
      type: 'checkbox',
      checked: one[k] || null,
      'aria-label': name,
      onchange: e => set(k, e.target.checked)
    })
  return {
    markFmt: [
      'צורת הציון',
      sel(
        Object.entries(MARK_FORMATS).map(([k, f]) => [k, f.name]),
        one.markFmt || 'none',
        v => {
          for (const x of systems) x.labelFmt = v
          set('markFmt', v)
        }
      )
    ],
    raise: ['ציון מוגבה', flag('raise', 'ציון מוגבה')],
    markBold: ['ציון מודגש', flag('markBold', 'ציון מודגש')]
  }
}

/** השדות של פירוש אחד: { שדה: [שם, פקד] } @param {any} s המדור @param {any} L @param {() => void} done
 * @param {boolean} [synced] הרווח בין טורי ההערות כמו בגוף (doc/notecolgap.js) */
export function commentaryFields(s, L, done, synced = true) {
  const number = (k, step, min, max, empty = AS_TEMPLATE) => {
    const i = num(s[k], v => (put(s, k, within(v, min, max)), done()), step, min, max)
    i.placeholder = empty
    return i
  }
  const pick = (k, list, read = v => v) => sel(list, s[k] == null ? '' : s[k], v => (put(s, k, read(v)), done()))
  const flag = k =>
    el('input', {
      type: 'checkbox',
      checked: s[k] || null,
      onchange: e => (put(s, k, e.target.checked || null), done())
    })
  const width = num(
    s.sideW ? Math.round(s.sideW * 1000) / 10 : null,
    v => (put(s, 'sideW', v == null ? null : Math.round(within(v, ...PCT) * 10) / 1000), done()),
    0.5,
    ...PCT
  )
  width.placeholder = AS_TEMPLATE
  const lines = num(s.crown, v => (put(s, 'crown', v == null ? null : Math.round(within(v, 0, 10))), done()), 1, 0, 10)
  lines.placeholder = AS_TEMPLATE
  return {
    sideW: ['רוחב הפירוש (% מרוחב הטקסט)', width],
    sideGap: ['רווח בינו לבין הטקסט (' + unit(L) + ')', number('sideGap', 0.1, 0, 30)],
    crown: ['שורות פתיחה', lines],
    titleAt: [
      'השם בראש העמוד',
      pick('titleAt', [
        ['', AS_TEMPLATE],
        ['text', 'במרכז הפירוש'],
        ['gap', 'במרכז הפירוש והרווח שלידו']
      ])
    ],
    sideLine: [
      'קו בינו לבין הטקסט',
      sel(
        [
          ['', AS_TEMPLATE],
          ['no', 'בלי קו']
        ],
        s.sideLine === false ? 'no' : '',
        v => (put(s, 'sideLine', v ? false : null), done())
      )
    ],
    soloWrap: ['משני הצדדים כשהפירוש השני חסר בעמוד', flag('soloWrap')],
    catchword: ['שומר דף בתחתית הפירוש', flag('catchword')],
    marginSide: [
      'באיזה שול',
      pick('marginSide', [
        ['', 'כמו שאר כותרות הצד'],
        ['inner', 'השול הפנימי'],
        ['outer', 'השול החיצוני'],
        ['right', 'השול הימני'],
        ['left', 'השול השמאלי']
      ])
    ],
    marginFlow: [
      'הגובה בשוליים',
      pick('marginFlow', [
        ['', 'מראש העמוד, זה אחר זה'],
        ['line', 'מול השורה של הציון']
      ])
    ],
    sep: ['מה מעל המדור', pick('sep', [['', 'כלום'], ['name', 'רווח בלבד'], ...RULE_STYLES])],
    titleSize: ['גודל השם', number('titleSize', 0.5, 5, 40)],
    titleFont: ['גופן השם', sel('font-opt', s.titleFont || '', v => (put(s, 'titleFont', v), done()))],
    titleAlign: [
      'מקום השם',
      pick('titleAlign', [
        ['', 'במרכז'],
        ['right', 'בצד ימין'],
        ['left', 'בצד שמאל']
      ])
    ],
    color: ['צבע הטקסט', colorField(s.color, v => (put(s, 'color', v), done()))],
    bold: ['אותיות מודגשות', flag('bold')],
    points: [
      'ניקוד וטעמים',
      pick('points', [
        ['', 'כמו שנכתב'],
        ['nikud', 'ניקוד בלי טעמים'],
        ['none', 'בלי ניקוד וטעמים']
      ])
    ],
    firstIndent: ['הזחת שורה ראשונה (em)', number('firstIndent', 0.5, -10, 10, '0')],
    noteGap: ['רווח בין הערה להערה (מ״מ)', number('noteGap', 0.5, 0, 30)],
    startLines: ['שורות לפחות בתחילת הערה (כשאפשר)', number('startLines', 1, 2, 8, '2')],
    joinSame: ['הערות על אותה מילה באות ברצף', flag('joinSame')],
    colGap: [
      'רווח בין הטורים (מ״מ)',
      el(
        'span',
        { class: 'gap-sync' },
        chk(
          s.colGap == null,
          v => (put(s, 'colGap', v ? null : +L.body.colGap || 4), done()),
          synced ? SYNC_LABEL : 'כמו בשאר ההערות'
        ),
        s.colGap == null ? '' : number('colGap', 0.5, 1, 30)
      )
    ],
    colRule: ['קו בין הטורים', flag('colRule')],
    leadSize: ['גודל דיבור המתחיל (%)', number('leadSize', 5, 50, 300, '100')],
    wordSpace: ['רווח בין מילים (%)', wordSpaceField(s.wordSpace, v => (put(s, 'wordSpace', v), done()))],
    track: ['ריווח אותיות (אלפיות)', number('track', 5, ...TRACK, '0')],
    leadFont: ['גופן דיבור המתחיל', sel('font-opt', s.leadFont || '', v => (put(s, 'leadFont', v), done()))]
  }
}

/** רוחב אחד לשני הפירושים מבטל את הרוחב שנקבע לכל אחד @param {any} L @param {string} field */
export function forBoth(L, field) {
  for (const s of L.sections) if (SIDE.has(s.position)) delete s[field]
}

// הרווחים נשארים באותו גודל כשמחליפים יחידת מידה
function setUnit(L, pct) {
  const by = pct ? 100 / textWidth(L) : textWidth(L) / 100,
    turn = (o, k) => o[k] != null && (o[k] = Math.min(30, Math.round(o[k] * by * 100) / 100))
  turn(L.body, 'crownGap')
  for (const s of L.sections) turn(s, 'sideGap')
  put(L.body, 'gapUnit', pct ? 'pct' : null)
}

/** שורות העמוד: [מזהה בקטלוג, פקדים] @param {any} L @param {() => void} changed @param {() => void} redraw */
export function commentaryRows(L, changed, redraw) {
  const B = L.body
  const number = (k, step, max, name, empty) => {
    const i = num(B[k], v => (put(B, k, within(v, 0, max)), changed()), step, 0, max)
    i.placeholder = empty
    i.setAttribute('aria-label', name)
    return i
  }
  return {
    openGap: row(
      'שורות הפתיחה של שני הפירושים',
      el(
        'div',
        { class: 'lm-flex' },
        el('span', { class: 'hint' }, 'רווח ביניהם (' + unit(L) + ')'),
        number('crownGap', 0.1, 30, 'הרווח בין שורות הפתיחה', AS_TEMPLATE),
        el('span', { class: 'hint' }, 'שורות ריקות מתחתיהן'),
        number('crownAfter', 0.5, 4, 'שורות ריקות מתחת לשורות הפתיחה', '0')
      )
    ),
    gapUnit: row(
      'הרווחים שליד הפירושים נמדדים',
      sel(
        [
          ['', 'במילימטרים'],
          ['pct', 'באחוזים מרוחב הטקסט']
        ],
        B.gapUnit || '',
        v => {
          setUnit(L, v === 'pct')
          changed()
          redraw()
        }
      )
    ),
    catchBody: row(
      'שומר דף',
      chk(!!B.catchword, v => (put(B, 'catchword', v || null), changed()), 'המילה הראשונה של העמוד הבא, מתחת לטקסט')
    )
  }
}
