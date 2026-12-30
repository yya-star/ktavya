// המצב הפשוט של יוצר התבניות: בכל נושא מעט שאלות, בציורים ובמילים רגילות. הערכים הם אותם שדות של המצב המלא
import { forBoth } from '../settings/commentary.js'
import { el } from '../../../util.js'
import { PAGE_SIZES, TEMPLATES } from '../../../doc/model.js'
import { COMMON_SIZES } from '../../../doc/papersizes.js'
import { mbPrint, mbLookOn } from '../../../doc/mblook.js'
import { clearZones } from '../../../doc/headers.js'
import { MARGINS, PAGE_NUMS, choice, question } from './parts.js'
import { sideWidth, simpleNotes } from './sections.js'
import { simpleBody } from './textcard.js'
import { places } from './places.js'
import { itemOff } from '../settings/layoutitems.js'

/** שאלה שהתשובה עליה משנה את הטיוטה. off – למה היא לא פועלת עכשיו (ואז היא לא נשאלת) */
const ask = (ctx, text, items, value, pick, off = '') =>
  off
    ? null
    : question(
        text,
        choice(items, value, v => {
          pick(v)
          ctx.changed()
          ctx.redraw()
        })
      )
const YES_NO = [
  [true, 'כן'],
  [false, 'לא']
]

function page(ctx) {
  const P = ctx.meta.layout.page
  const margin = MARGINS.find(([, , m]) => Object.entries(m).every(([k, v]) => P[k] === v))?.[0] || ''
  return [
    ask(
      ctx,
      'גודל הדף',
      COMMON_SIZES.map(k => [k, k]),
      P.size,
      k => Object.assign(P, { size: k, w: PAGE_SIZES[k][0], h: PAGE_SIZES[k][1] })
    ),
    PAGE_SIZES[P.size] ? null : el('p', { class: 'hint' }, 'גודל הדף עכשיו: ' + P.w + '×' + P.h + ' מ״מ.'),
    ask(
      ctx,
      'השוליים',
      MARGINS.map(([k, n]) => [k, n]),
      margin,
      k => Object.assign(P, MARGINS.find(m => m[0] === k)[2])
    ),
    margin ? null : el('p', { class: 'hint' }, 'השוליים עכשיו מותאמים אישית.'),
    ask(
      ctx,
      'הצד שליד הכריכה',
      [
        [true, 'מתחלף בין העמודים (כמו בספר)'],
        [false, 'תמיד באותו צד']
      ],
      P.mirror !== false,
      v => (P.mirror = v)
    )
  ]
}

function heads(ctx) {
  const P = ctx.meta.layout.page
  const head = P.hfZones ? 'zones' : P.header === false ? 'none' : P.headerText || 'auto'
  const items = [
    ['none', 'בלי'],
    ['auto', 'שם הפרק'],
    ['title', 'שם החיבור'],
    ['book', 'שם הספר מול שם הפרק']
  ]
  if (P.hfZones) items.unshift(['zones', 'מותאמת: שם, סימן ומספר העמוד'])
  return [
    ask(ctx, 'מה כתוב בראש העמוד?', items, head, v => {
      if (v === 'zones') return
      clearZones(P)
      delete P.hdrDiffOddEven
      P.header = v !== 'none'
      if (v !== 'none') P.headerText = v
    }),
    P.hfZones
      ? el('p', { class: 'hint' }, 'הכותרת הזאת כוללת גם את מספר העמוד. לבחירת מקום אחר למספר בוחרים כותרת אחרת.')
      : ask(ctx, 'איפה מספר העמוד?', PAGE_NUMS, P.pageNum === 'none' ? '' : P.pageNum || '', v => (P.pageNum = v)),
    ask(
      ctx,
      'מספר העמוד',
      [
        ['heb', 'באותיות: א, ב, ג'],
        ['num', 'בספרות: 1, 2, 3'],
        ['daf', 'דף ועמוד: ב. ב: ג.']
      ],
      P.pageNumFmt || 'heb',
      v => (P.pageNumFmt = v)
    )
  ]
}

function text(ctx) {
  const L = ctx.meta.layout
  return [
    simpleBody(ctx),
    ask(
      ctx,
      'הטקסט',
      [
        [1, 'בטור אחד'],
        [2, 'בשני טורים'],
        [3, 'בשלושה טורים']
      ],
      L.body.columns || 1,
      v => (L.body.columns = v),
      itemOff('columns', L)
    ),
    ask(
      ctx,
      'איפה מתחיל פרק חדש?',
      [
        ['none', 'בהמשך העמוד'],
        ['page', 'בעמוד חדש'],
        ['odd', 'בעמוד אי־זוגי, כמו פתיחת ספר']
      ],
      L.chapterStart?.mode || 'none',
      v => (L.chapterStart = { ...(L.chapterStart || {}), mode: v, level: L.chapterStart?.level || 1 }),
      itemOff('chapterStart', L)
    ),
    ask(
      ctx,
      'השורה האחרונה של כל פסקה',
      [
        [false, 'כרגיל'],
        [true, 'במרכז']
      ],
      !!L.body.lastCenter,
      v => (L.body.lastCenter = v),
      itemOff('lastCenter', L)
    )
  ]
}

function gaps(ctx) {
  const L = ctx.meta.layout
  return [
    ask(
      ctx,
      'מה מפריד בין הטקסט להערות?',
      [
        ['doc', 'לפי החיבור'],
        ['none', 'בלי קו'],
        ['short', 'קו קצר בצד'],
        ['center', 'קו קצר באמצע'],
        ['full', 'קו לכל הרוחב'],
        ['torah', 'קו ויהלום']
      ],
      L.marks?.toraniRule ?? 'doc',
      v => ctx.setMark('toraniRule', v === 'doc' ? undefined : v)
    ),
    ask(
      ctx,
      'הרווח בין הטקסט להערות',
      [
        [2, 'קטן'],
        [3, 'רגיל'],
        [6, 'גדול']
      ],
      L.notesGap,
      v => (L.notesGap = v)
    ),
    ask(
      ctx,
      'כשהעמוד לא מלא, ההערות',
      [
        ['page', 'בתחתית העמוד'],
        ['body', 'צמודות לטקסט']
      ],
      L.notesShort || 'page',
      v => (L.notesShort = v),
      itemOff('notesShort', L)
    )
  ]
}

function shape(ctx) {
  const L = ctx.meta.layout,
    B = L.body,
    out = [el('p', { class: 'hint' }, 'צורת הדף עכשיו: ' + TEMPLATES[L.template].name + '.')]
  if (L.template === 'mb')
    out.push(
      mbLookOn() && L.look === 'mb'
        ? ask(ctx, 'מראה כמו בדפוס, עם שמות גדולים מעל ההערות', YES_NO, !!B.print, v => mbPrint(L, v))
        : null,
      ask(
        ctx,
        'כשסוג הערות אחד נגמר, השני מתרחב מתחתיו',
        YES_NO,
        B.expand !== false,
        v => (B.expand = v),
        itemOff('mbExpand', L)
      ),
      ask(
        ctx,
        'רוחב הטורים של ההערות',
        [
          [0.4, 'הימני צר'],
          [0.5, 'שווים'],
          [0.6, 'הימני רחב']
        ],
        B.pairRatio || 0.5,
        v => (B.pairRatio = v),
        itemOff('pairRatio', L)
      )
    )
  else if (L.template === 'sa' || L.template === 'gemara') {
    out.push(sideWidth(ctx))
    if (L.template === 'gemara')
      out.push(
        ask(
          ctx,
          'שורות רחבות של הפירושים בראש הדף',
          [
            [0, 'בלי'],
            [2, 'שתיים'],
            [4, 'ארבע (רגיל)'],
            [6, 'שש']
          ],
          B.crownLines ?? 4,
          v => {
            forBoth(L, 'crown')
            B.crownLines = v
          },
          itemOff('crownLines', L)
        )
      )
  } else out.push(el('p', {}, 'לצורה הזאת אין הגדרות מיוחדות. אפשר לבחור צורה אחרת בנושא "התחלה".'))
  return out
}

export const SIMPLE = { page, heads, text, place: places, notes: simpleNotes, gaps, shape }
