// כרטיסי הטקסט והכותרות ביוצר התבניות: אותן קבוצות ואותו סדר כמו בכרטיס של כל מפרש (settings/sectiongroups.js).
// הערכים נכתבים לסגנונות של הטיוטה, ונשמרים בתבנית עם המראה שלה (doc/looks.js)
import { bodyStyle } from '../../../doc/bodylook.js'
import { el } from '../../../util.js'
import { capInk, headInk } from '../../../ornaments/looks.js'
import { capLooks, headLooks, lookField } from '../../looks/lookgrid.js'
import { HEADING_LH } from '../../../doc/docstyles.js'
import { TRACK, linePoints } from '../../../doc/spacing.js'
import { chk, linkGrid, num, sel } from '../controls.js'
import { gapField, gapUnits, wordSpaceField } from '../spacingfields.js'
import { specialIndentCtl } from '../paragraph.js'
import { cardGroup } from '../settings/sectiongroups.js'
import { leadChars } from '../../styles/leadfield.js'
import { LEAD_CHOICES, leadOfStyle } from '../../styles/bodynotes.js'
import { SIZES, choice } from './parts.js'
import { itemOff } from '../settings/layoutitems.js'

const ALIGN = [
  ['justify', 'לשני הצדדים'],
  ['right', 'לימין'],
  ['center', 'למרכז'],
  ['left', 'לשמאל']
]
const usual = v => v ?? null
const put = (st, k, v) => {
  if (v == null) delete st[k]
  else st[k] = v
}

/** משנה את הטקסט הראשי, ואיתו את הסגנונות של פסקה וסעיף שהיו שווים לו באותו שדה
 * @param {any} P @param {string} k @param {any} v @param {any} [body] סגנון הגוף, כשאין בחיבור "גוף" (bodyStyle) */
export function setBody(P, k, v, body = P.body) {
  const was = usual(body[k])
  for (const st of [body, P.dibur, P.seif]) if (st && (st === body || usual(st[k]) === was)) put(st, k, v)
}

const grid = rows => {
  const g = el('div', { class: 'sec-grid sec-field-grid' })
  for (const [name, ctrl] of rows) {
    if (!ctrl.getAttribute('aria-label')) ctrl.setAttribute('aria-label', name)
    g.append(el('label', { class: 'l' }, name), ctrl)
  }
  return linkGrid(g)
}
const limit = (v, min, max) => (v == null ? null : Math.max(min, Math.min(max, v)))

/** שדות האותיות והשורות של סגנון אחד. set(שדה, ערך) @param {any} st @param {(k: string, v: any) => void} set @param {{ lh: number }} base */
function letters(st, set) {
  const size = num(st.size, v => set('size', limit(v, 5, 96) ?? st.size), 0.5, 5, 96)
  return [
    ['גופן', sel('font-req', st.font, v => set('font', v))],
    ['גודל (נק׳)', size],
    ['רווח בין מילים (%)', wordSpaceField(st.wordSpace, v => set('wordSpace', v))],
    ['ריווח אותיות (אלפיות)', num(st.track, v => set('track', limit(v, ...TRACK) || null), 5, ...TRACK)]
  ]
}
function gaps(st, set, lh) {
  const units = gapUnits(),
    line = () => linePoints({ size: st.size, lh: st.lh || lh })
  const one = (k, name) => {
    const f = gapField(st[k], v => set(k, limit(v, 0, 144)), line, units)
    f.setAttribute('aria-label', name)
    return f
  }
  const before = one('spaceBefore', 'רווח לפני'),
    after = one('spaceAfter', 'רווח אחרי')
  return el('div', { class: 'lm-flex', 'aria-label': 'רווח לפני ואחרי' }, 'לפני', before, 'אחרי', after, units)
}

/** כרטיס הטקסט הראשי במצב המלא @param {any} ctx */
export function bodyCard(ctx) {
  const P = ctx.meta.styles.para,
    st = bodyStyle(ctx.meta)
  const set = (k, v) => {
    setBody(P, k, v, st)
    ctx.changed()
  }
  const lead = leadOfStyle(st),
    leads = LEAD_CHOICES.some(([k]) => k === lead) ? LEAD_CHOICES : [...LEAD_CHOICES, [lead, lead + ' מילים']]
  const leadSel = sel(leads, lead, v => {
    setBody(P, 'leadEnd', v === 'until' ? '.' : null, st)
    set('lead', +v || 0)
    ctx.redraw()
  })
  const indent = specialIndentCtl(
    { firstIndent: st.firstIndent, indent2: st.indent2 },
    ch => {
      setBody(P, 'firstIndent', ch.firstIndent || null, st)
      // בהזחה תלויה שאר השורות נכנסות פנימה, והראשונה נשארת בתחילת הטור
      if (ch.hang && !st.indent) setBody(P, 'indent', ch.hang, st)
      setBody(P, 'indent2', ch.indent2 || false, st)
      ctx.changed()
    },
    false
  )
  const B = ctx.meta.layout.body,
    opener = sel(
      [
        ['', 'בלי'],
        ['2', 'בגובה שתי שורות'],
        ['3', 'בגובה שלוש שורות'],
        ['4', 'בגובה ארבע שורות']
      ],
      String(B.opener || ''),
      v => {
        if (v) B.opener = +v
        else delete B.opener
        ctx.changed()
      }
    ),
    openerLook = lookField(
      () => capLooks({ lines: B.opener || 3, color: capInk(ctx.meta) }),
      B.openerLook || '',
      v => {
        if (v) B.openerLook = v
        else delete B.openerLook
        ctx.changed()
      },
      'מסגרת לאות הפתיחה'
    )
  opener.title = itemOff('opener', ctx.meta.layout)
  opener.disabled = !!opener.title
  const em = k => num(st[k], v => set(k, limit(v, 0, 40) || null), 0.5, 0, 40)
  return el(
    'div',
    { class: 'sec-card sec-card-body tc', 'data-card': 'body' },
    el('h4', {}, 'הטקסט'),
    cardGroup('letters', grid(letters(st, set)), true),
    cardGroup(
      'lines',
      grid([
        ['ריווח שורות', num(st.lh, v => set('lh', limit(v, 0.8, 4) ?? st.lh), 0.05, 0.8, 4)],
        ['יישור', sel(ALIGN, st.align || 'justify', v => set('align', v))],
        ['רווח בין פסקאות', gaps(st, set, 1.4)],
        ['הזחה מיוחדת', indent],
        ['הזחה מההתחלה (em)', em('indent')],
        ['הזחה מהסוף (em)', em('indentEnd')],
        ['שורה אחרונה במרכז', chk(!!st.lastCenter, v => set('lastCenter', v))]
      ]),
      true
    ),
    cardGroup(
      'opening',
      grid([
        ['דיבור המתחיל', leadSel],
        ...(lead === 'until' ? [['עד אילו תווים', leadChars(leadSel, st.leadEnd, v => set('leadEnd', v))]] : []),
        ['אות פתיחה בראש סימן', opener],
        ...(opener.disabled ? [] : [['מסגרת לאות הפתיחה', openerLook]])
      ])
    )
  )
}

/** כרטיס לכל רמה של כותרת @param {any} ctx */
export function headingCards(ctx) {
  const H = ctx.meta.styles.heading
  return el(
    'div',
    { class: 'sec-card sec-card-body tc', 'data-card': 'headings' },
    el('h4', {}, 'הכותרות'),
    ...Object.entries(H).map(([level, st]) => {
      const set = (k, v) => {
        put(st, k, v)
        ctx.changed()
      }
      return el(
        'details',
        { class: 'sec-extra', 'data-heading': level },
        el('summary', {}, 'כותרת ' + level),
        grid([
          ...letters(st, set),
          ['יישור', sel(ALIGN.slice(1), st.align || 'center', v => set('align', v))],
          ['ריווח שורות', num(st.lh || HEADING_LH, v => set('lh', limit(v, 0.8, 4)), 0.05, 0.8, 4)],
          ['רווח לפני ואחרי', gaps(st, set, HEADING_LH)],
          [
            'צורת הכותרת',
            lookField(
              () => headLooks(headInk(st)),
              st.deco || 'plain',
              v => set('deco', v),
              'צורת הכותרת'
            )
          ]
        ])
      )
    })
  )
}

const LINES = [
  [1.25, 'צפוף'],
  [1.4, 'רגיל'],
  [1.6, 'מרווח']
]
const nearest = (list, v) => list.reduce((a, b) => (Math.abs(b[0] - v) < Math.abs(a[0] - v) ? b : a))[0]
/** הטקסט במצב הפשוט @param {any} ctx */
export function simpleBody(ctx) {
  const P = ctx.meta.styles.para,
    st = bodyStyle(ctx.meta)
  const set = k => v => {
    setBody(P, k, v, st)
    ctx.changed()
    ctx.redraw()
  }
  const sizes = SIZES.map(([, name, v]) => [v + 2, name]),
    line = (label, ctrl) => el('div', { class: 'lw-row' }, el('span', { class: 'lw-lbl' }, label), ctrl),
    font = sel('font-req', st.font, set('font'))
  font.setAttribute('aria-label', 'הגופן של הטקסט')
  return el(
    'div',
    { class: 'lw-sec tc' },
    el('div', { class: 'lw-sec-name' }, 'הטקסט'),
    line('הגופן', font),
    line('האותיות', choice(sizes, nearest(sizes, st.size), set('size'))),
    line('השורות', choice(LINES, nearest(LINES, st.lh), set('lh'))),
    line('היישור', choice(ALIGN.slice(0, 3), st.align || 'justify', set('align')))
  )
}
