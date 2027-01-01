// המצב המלא של יוצר התבניות: שורות ההגדרה של חלון "הגדרות עימוד" על הטיוטה, ושורות שקיימות רק כאן.
// שורה שלא פועלת בצורת הדף שנבחרה מוצגת נעולה, עם הסבר
import { el } from '../../../util.js'
import { PAGE_SIZES } from '../../../doc/model.js'
import {
  RULE_STYLES,
  SIDE_ALIGN,
  SIDE_COLORS,
  SIDE_DEFAULT,
  SIDE_HEIGHTS,
  SIDE_LOOKS,
  SIDE_PLACES
} from '../../../doc/notelook.js'
import { clearZones } from '../../../doc/headers.js'
import { toast } from '../../dom.js'
import { chk, num, row, sel } from '../controls.js'
import { gapSyncRow, templateGap } from '../gapsync.js'
import { headersDialog } from '../headers.js'
import { layoutRows } from '../settings/layout.js'
import { LAYOUT_ITEMS, itemOff } from '../settings/layoutitems.js'
import { fits } from './parts.js'
import { fullNotes } from './sections.js'
import { bodyCard, headingCards } from './textcard.js'
import { places } from './places.js'

// במקומן יש כאן שורות משלהן: אלה פותחות חלון של החיבור הפתוח או כותבות להגדרות שלו
const REPLACED = new Set(['pageSize', 'noteRule', 'toraniRule', 'sideHeads'])
const flex = (...kids) => el('div', { class: 'lm-flex' }, ...kids)
const topicOf = id => LAYOUT_ITEMS[id].make || (LAYOUT_ITEMS[id].topic === 'notes' ? 'gaps' : LAYOUT_ITEMS[id].topic)

function pageSize(ctx) {
  const P = ctx.meta.layout.page
  const put = (w, h) => {
    if (!fits({ ...P, w, h })) {
      toast('הדף קטן מדי ביחס לשוליים.')
      return ctx.redraw()
    }
    const known = Object.entries(PAGE_SIZES).find(([, d]) => d[0] === w && d[1] === h)?.[0]
    Object.assign(P, { w, h, size: known || w + '×' + h + ' מ״מ' })
    ctx.changed()
    ctx.redraw()
  }
  const side = (k, name) => {
    const i = num(P[k], v => put(k === 'w' ? v || P.w : P.w, k === 'h' ? v || P.h : P.h), 1, 40, 1000)
    i.setAttribute('aria-label', name)
    return i
  }
  const options = Object.keys(PAGE_SIZES).map(k => [k, k])
  if (!PAGE_SIZES[P.size]) options.push([P.size, P.size])
  return row(
    'גודל הדף',
    flex(
      sel(options, P.size, k => PAGE_SIZES[k] && put(...PAGE_SIZES[k])),
      side('w', 'רוחב במ״מ'),
      '×',
      side('h', 'גובה במ״מ'),
      el('button', { type: 'button', class: 'btn sm', onclick: () => put(P.h, P.w) }, 'סיבוב הדף')
    )
  )
}

function headZones(ctx) {
  const P = ctx.meta.layout.page
  const done = () => {
    ctx.changed()
    ctx.redraw()
  }
  return row(
    'כותרת בשלושה אזורים',
    flex(
      el('button', { type: 'button', class: 'btn sm', onclick: () => headersDialog(P, done) }, 'ימין, מרכז ושמאל…'),
      P.hfZones
        ? el(
            'button',
            {
              type: 'button',
              class: 'btn sm',
              onclick: () => {
                clearZones(P)
                for (const k of ['hdrOdd', 'hdrEven', 'hdrDiffOddEven', 'hdrFirst']) delete P[k]
                done()
              }
            },
            'חזרה לכותרת הרגילה'
          )
        : null
    )
  )
}

function bodyCols(ctx) {
  const B = ctx.meta.layout.body
  const box = (k, label) =>
    chk(
      !!B[k],
      v => {
        if (v) B[k] = true
        else delete B[k]
        ctx.changed()
      },
      label
    )
  return [
    ...row(
      'רווח בין הטורים (מ״מ)',
      num(
        B.colGap || 4,
        v => {
          B.colGap = Math.max(1, Math.min(40, v || 4))
          ctx.changed()
        },
        0.5,
        1,
        40
      )
    ),
    ...gapSyncRow(templateGap(ctx.meta), ctx.changed),
    ...row('בין הטורים', flex(box('colRule', 'קו בין הטורים'), box('headInCols', 'גם הכותרות בתוך הטורים')))
  ]
}

function sideGap(ctx) {
  const B = ctx.meta.layout.body
  return row(
    'רווח בין הטקסט לפירוש שבצד (מ״מ)',
    num(
      B.sideGap ?? 5,
      v => {
        B.sideGap = Math.max(0, Math.min(30, v ?? 5))
        ctx.changed()
      },
      0.5,
      0,
      30
    )
  )
}

const RULES = [
  ['doc', 'לפי מה שנקבע בחיבור'],
  ['', 'אוטומטי (במשנה ברורה, בשולחן ערוך ובגמרא – בלי קו)'],
  ...RULE_STYLES
]
function rule(ctx) {
  return row(
    'מפריד בין הטקסט להערות',
    sel(RULES, ctx.meta.layout.marks?.toraniRule ?? 'doc', v => {
      ctx.setMark('toraniRule', v === 'doc' ? undefined : v)
      ctx.changed()
    })
  )
}

function sideHeads(ctx) {
  const own = ctx.meta.layout.marks?.sideHead
  const change = (k, v) => {
    ctx.setMark('sideHead', { ...ctx.meta.layout.marks.sideHead, [k]: v })
    ctx.changed()
  }
  const pick = (k, list, name) => {
    const s = sel(list, own[k] ?? '', v => {
      change(k, v)
    })
    s.setAttribute('aria-label', name)
    return s
  }
  const flag = (k, label) =>
    chk(
      !!own[k],
      v => {
        change(k, v)
      },
      label
    )
  const rows = row(
    'כותרות הצד',
    sel(
      [
        ['doc', 'לפי מה שנקבע בחיבור'],
        ['own', 'התבנית קובעת']
      ],
      own ? 'own' : 'doc',
      v => {
        ctx.setMark('sideHead', v === 'own' ? { ...SIDE_DEFAULT, mirror: false, at: 'line' } : undefined)
        ctx.changed()
        ctx.redraw()
      }
    )
  )
  if (!own) return rows
  return [
    ...rows,
    ...row('כותרות הצד: מקום', flex(pick('side', SIDE_PLACES, 'צד'), pick('at', SIDE_HEIGHTS, 'גובה'))),
    ...row(
      'כותרות הצד: מראה',
      flex(
        pick('look', SIDE_LOOKS, 'צורה'),
        pick('align', SIDE_ALIGN, 'יישור'),
        pick('color', SIDE_COLORS, 'צבע'),
        flag('bold', 'מודגש'),
        flag('mirror', 'בעמודים הזוגיים בצד השני')
      )
    ),
    ...row(
      'כותרות הצד: גופן וגודל',
      flex(
        sel('font-opt', own.font || '', v => {
          change('font', v)
        }),
        num(
          own.size || null,
          v => {
            change('size', v ? Math.max(5, Math.min(40, v)) : 0)
          },
          0.5,
          5,
          40
        )
      )
    )
  ]
}

const OWN = { pageSize, headZones, bodyCols, sideGap, toraniRule: rule, sideHeads }
// איפה להכניס את השורות של היוצר: אחרי השורה הזאת, או בראש הנושא
const AFTER = { headZones: 'header', bodyCols: 'columns', sideGap: 'sideWidth', toraniRule: 'notesGap' }

// כשהכותרת בשלושה אזורים, היא קובעת מה כתוב ואיפה המספר. צורת המספר, המספר הראשון והקו נשארים בשורות האלה
const ZONED = { pageNum: 1, header: 2 }
function lockZoned(r) {
  const why = 'המקום והתוכן נקבעים בכותרת שבשלושה אזורים'
  const at = r.nodes.at(-1)
  for (const s of [...at.querySelectorAll('select')].slice(0, ZONED[r.id])) {
    s.disabled = true
    s.title = why
  }
  r.nodes.push(el('div', { class: 'lm-why' }, why))
}

/** כל שורות ההגדרה: { id, topic, off, nodes }. off – למה השורה לא פועלת עכשיו */
export function makerRows(ctx) {
  const L = ctx.meta.layout,
    list = layoutRows({ meta: ctx.meta, changed: ctx.changed, draft: true }, ctx.redraw).filter(
      r => !REPLACED.has(r.id)
    )
  for (const [id, build] of Object.entries(OWN)) {
    const at = AFTER[id] ? list.findIndex(r => r.id === AFTER[id]) + 1 : id === 'pageSize' ? 0 : list.length
    list.splice(at, 0, { id, nodes: build(ctx) })
  }
  if (L.page.hfZones) for (const r of list) if (ZONED[r.id]) lockZoned(r)
  return list.map(({ id, nodes }) => ({ id, topic: topicOf(id), off: itemOff(id, L), nodes }))
}

/** שורה בחלון: נעולה ועם הסבר, אם היא לא פועלת */
export function rowNodes(r) {
  if (!r.off) return r.nodes
  for (const n of r.nodes) {
    n.classList.add('lm-off')
    n.inert = true
  }
  return [...r.nodes, el('div', { class: 'lm-why' }, r.off)]
}

function topic(id, ctx) {
  const rows = makerRows(ctx).filter(r => r.topic === id),
    on = rows.filter(r => !r.off),
    off = rows.filter(r => r.off)
  return [
    el('div', { class: 'frm' }, ...on.flatMap(rowNodes)),
    off.length ? el('h4', { class: 'lm-off-title' }, 'לא פועל בבחירה הנוכחית') : null,
    off.length ? el('div', { class: 'frm' }, ...off.flatMap(rowNodes)) : null
  ]
}

export const FULL = {
  page: ctx => topic('page', ctx),
  heads: ctx => topic('heads', ctx),
  text: ctx => [bodyCard(ctx), headingCards(ctx), ...topic('text', ctx)],
  place: places,
  notes: fullNotes,
  gaps: ctx => topic('gaps', ctx),
  shape: ctx => topic('shape', ctx)
}
