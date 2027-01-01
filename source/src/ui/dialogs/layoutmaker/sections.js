// נושא "ההערות" ביוצר התבניות: לכל סוג הערות – איפה הוא עומד ואיך הוא נראה, ובמצב המלא כל שדות המדור
import { bodyStyle } from '../../../doc/bodylook.js'
import { el } from '../../../util.js'
import { RULE_STYLES } from '../../../doc/notelook.js'
import { gapSyncRow, templateGap } from '../gapsync.js'
import { linkGrid, sel } from '../controls.js'
import { sectionAccordion } from '../settings/sectiongroups.js'
import { noteSections } from '../settings/noteSections.js'
import { forBoth } from '../settings/commentary.js'
import { bottomGroups } from '../settings/notegroups.js'
import { groupsOff, sectionOff, underPair } from '../settings/layoutitems.js'
import { groupsOf, holderOf, placeFor, setPosition } from '../../../doc/notegroups.js'
import { SECTION_PLACES } from '../settings/sectiongroups.js'
import { leadChars } from '../../styles/leadfield.js'
import { PICTURES, LEAD_CHOICES, leadOfSection, setLeadTo, setSectionLead } from '../../styles/bodynotes.js'
import { PLACES, SIDE, SIZES, choice, question, sizeOf } from './parts.js'

const inGroups = L => !groupsOff(L) && !!groupsOf(L)
const shown = L => L.sections.filter(s => s.systems?.length)

// בתחתית העמוד מספר הטורים אחד לכל המדורים, ולכן בוחרים אותו פעם אחת. במשנה ברורה הזוג עומד תמיד בשני טורים
function bottomColumns(ctx) {
  const L = ctx.meta.layout,
    list = shown(L).filter(s => s.position === 'bottom')
  if (inGroups(L)) return null
  if (!list.length || L.body.engine === 'classic' || L.template === 'mb' || L.template === 'parallel') return null
  return question(
    'טורים להערות שבתחתית העמוד',
    choice(
      [
        [1, 'טור אחד'],
        [2, 'שני טורים'],
        [3, 'שלושה טורים']
      ],
      Math.min(...list.map(s => s.columns || 1)),
      v => {
        for (const s of L.sections)
          if (s.position === 'bottom') {
            s.columns = v
            s.colsManual = true
          }
        ctx.changed()
        ctx.redraw()
      }
    ),
    el('div', { class: 'frm' }, ...gapSyncRow(templateGap(ctx.meta), () => ctx.changed()))
  )
}

function setTitle(s, L, on) {
  s.showTitle = on
  // מתחת לזוג של משנה ברורה השם מוצג רק עם מפריד
  if (on && underPair(s, L) && !s.sep && !inGroups(L)) s.sep = 'name'
}

// מי עומד בצד שמסומן ב־⇄, ולאן הוא יעבור אם יבחרו בו
function takenSides(s, { meta: { layout: L }, nameOf }) {
  return ['inner', 'outer'].flatMap(id => {
    const holder = holderOf(L, s, id)
    if (!holder) return []
    const text = `${SECTION_PLACES[id]}: שם עומד "${nameOf(holder)}". בחירה בצד הזה תעביר אותו ל${SECTION_PLACES[placeFor(L, s, id)]}.`
    return [el('div', { class: 'hint' }, text)]
  })
}

function card(s, ctx) {
  const L = ctx.meta.layout
  const set = fn => v => {
    fn(v)
    ctx.changed()
    ctx.redraw()
  }
  const toggle = (field, label) =>
    el(
      'button',
      {
        type: 'button',
        class: 'bn-toggle' + (s[field] ? ' on' : ''),
        'aria-pressed': String(!!s[field]),
        onclick: set(() => {
          if (s[field]) delete s[field]
          else s[field] = true
        })
      },
      el('span', { class: 'bn-pic', html: PICTURES[field] }),
      el('span', {}, label)
    )
  const line = (label, ...rest) => el('div', { class: 'lw-row' }, el('span', { class: 'lw-lbl' }, label), ...rest)
  const lead = sel(
    LEAD_CHOICES,
    leadOfSection(s),
    set(v => setSectionLead(s, v))
  )
  lead.setAttribute('aria-label', 'דיבור המתחיל')
  const chars = leadChars(
    lead,
    s.leadTo,
    set(v => setLeadTo(s, v))
  )
  const dot = el('i', { class: 'lw-dot' })
  dot.style.background = ctx.colorOf(s) || 'var(--muted)'
  const out = [
    el('div', { class: 'lw-sec-name' }, dot, ctx.nameOf(s)),
    line(
      'איפה?',
      choice(
        PLACES.map(([id, name, pic]) => [id, holderOf(L, s, id) ? name + ' ⇄' : name, pic]),
        s.position,
        set(v => setPosition(L, s, v)),
        'places'
      )
    ),
    ...takenSides(s, ctx)
  ]
  if (s.position !== 'hidden') {
    const noTitle = sectionOff('showTitle', s, L)
    out.push(
      line(
        'האותיות',
        choice(
          SIZES.map(([k, n]) => [k, n]),
          sizeOf(s),
          set(k => (s.fontSize = SIZES.find(x => x[0] === k)[2]))
        )
      ),
      line(
        'הסידור',
        choice(
          [
            [true, 'ברצף, זו אחר זו'],
            [false, 'כל הערה בשורה חדשה']
          ],
          s.runIn !== false,
          set(v => (s.runIn = v))
        )
      ),
      noTitle
        ? null
        : line(
            'שם מעל',
            choice(
              [
                [true, 'כן'],
                [false, 'לא']
              ],
              !!s.showTitle,
              set(v => setTitle(s, L, v))
            ),
            s.showTitle
              ? el('input', {
                  type: 'text',
                  value: s.title || '',
                  maxlength: 40,
                  'aria-label': 'השם שמעל ההערות',
                  onchange: e => {
                    const name = e.target.value.trim()
                    if (name) Object.assign(s, { title: name, titleSet: true })
                    ctx.changed()
                    ctx.redraw()
                  }
                })
              : null
          ),
      ...place(s, L, set, line),
      el(
        'div',
        { class: 'lw-row lw-three' },
        toggle('indent2', 'הזחת שורה שנייה'),
        el('label', { class: 'bn-cell' }, el('span', { class: 'bn-pic', html: PICTURES.lead }), lead, chars),
        toggle('lastCenter', 'שורה אחרונה במרכז')
      )
    )
  }
  return el('div', { class: 'lw-sec' }, ...out)
}

// מה שכל פירוש קובע לעצמו לפי המקום שלו; שאר האפשרויות במצב המלא (settings/commentary.js)
function place(s, L, set, line) {
  const works = field => !sectionOff(field, s, L),
    pick = (field, list, now, read = v => v) =>
      choice(
        list,
        now,
        set(v => {
          const value = read(v)
          if (value == null) delete s[field]
          else s[field] = value
        })
      ),
    all = L.template === 'gemara' ? (L.body.crownLines ?? 4) : 0,
    width = Math.round((s.sideW || L.body.sideWidth || 0.26) * 100)
  const near = (list, v) => list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a))
  return [
    works('sideW') &&
      line(
        'הרוחב שלו',
        pick(
          'sideW',
          [20, 25, 30, 35].map(v => [v, v + '%']),
          near([20, 25, 30, 35], width),
          v => v / 100
        )
      ),
    works('crown') &&
      line(
        'שורות פתיחה',
        pick(
          'crown',
          [
            [0, 'בלי'],
            [2, 'שתיים'],
            [4, 'ארבע'],
            [6, 'שש']
          ],
          near([0, 2, 4, 6], s.crown ?? all)
        )
      ),
    works('titleAt') &&
      line(
        'שם בראש העמוד',
        pick(
          'titleAt',
          [
            ['gap', 'כן'],
            ['', 'לא']
          ],
          s.titleAt ? 'gap' : '',
          v => v || null
        )
      ),
    works('marginSide') &&
      line(
        'באיזה שול',
        pick(
          'marginSide',
          [
            ['', 'כמו כותרות הצד'],
            ['inner', 'הפנימי'],
            ['outer', 'החיצוני']
          ],
          s.marginSide || '',
          v => v || null
        )
      )
  ].filter(Boolean)
}

const NOTE_FONTS = [
  ['Noto Rashi Hebrew', 'כתב רש״י'],
  ['Frank Ruhl Libre', 'אותיות מרובעות']
]
const PARTS = [65, 75, 85, 100]
// האותיות של כל המפרשים בבת אחת; בכרטיס של כל אחד אפשר לשנות אחר כך. כותרות צד נשארות כמו שהן
function allNotes(ctx) {
  const list = shown(ctx.meta.layout).filter(s => s.position !== 'hidden' && s.position !== 'margin')
  if (list.length < 2) return null
  const body = bodyStyle(ctx.meta).size,
    same = f => (list.every(s => f(s) === f(list[0])) ? f(list[0]) : null),
    part = s =>
      PARTS.reduce((a, b) =>
        Math.abs(b - (s.fontSize / body) * 100) < Math.abs(a - (s.fontSize / body) * 100) ? b : a
      )
  const put = fn => v => {
    for (const s of list) fn(s, v)
    ctx.changed()
    ctx.redraw()
  }
  return el(
    'div',
    { class: 'lw-all' },
    question(
      'האותיות של כל המפרשים',
      choice(
        NOTE_FONTS,
        same(s => s.font),
        put((s, v) => (s.font = v))
      )
    ),
    question(
      'הגודל שלהם לעומת הטקסט',
      choice(
        PARTS.map(v => [v, v + '%']),
        same(part),
        put((s, v) => (s.fontSize = Math.max(5, Math.round((body * v) / 50) / 2)))
      )
    )
  )
}

export function sideWidth(ctx) {
  const L = ctx.meta.layout
  if (!shown(L).some(s => SIDE.has(s.position))) return null
  const now = Math.round((L.body.sideWidth || 0.26) * 100),
    out = el('output', {}, now + '%')
  const range = el('input', { type: 'range', min: 15, max: 42, value: now, 'aria-label': 'רוחב הפירושים שבצד' })
  range.addEventListener('input', () => {
    forBoth(L, 'sideW')
    L.body.sideWidth = +range.value / 100
    out.textContent = range.value + '%'
    ctx.paint()
  })
  range.addEventListener('change', () => ctx.changed())
  return question('רוחב הפירושים שבצד', el('div', { class: 'lw-row' }, range, out))
}

export function simpleNotes(ctx) {
  const sections = shown(ctx.meta.layout).filter(ctx.asks)
  if (!ctx.organized || sections.length < 2)
    return [
      allNotes(ctx),
      sideWidth(ctx),
      bottomGroups(ctx.meta.layout, ctx),
      bottomColumns(ctx),
      ...sections.map(s => card(s, ctx))
    ]
  const accordion = sectionAccordion(ctx.meta, sections)
  return [
    allNotes(ctx),
    sideWidth(ctx),
    bottomGroups(ctx.meta.layout, ctx),
    bottomColumns(ctx),
    el(
      'div',
      { class: 'sec-list sec-accordion' },
      ...sections.map(s => accordion.card(s, [card(s, ctx)], true).details)
    )
  ]
}

// העיצוב שמועתק ממדור למדור: איך ההערות נראות, בלי המקום, השם והמערכות
const LOOK =
  'font fontSize lh align runIn lead leadN leadTo leadSize leadFont indent2 lastCenter labelBold contMark'.split(' ')
function copyLook(ctx) {
  const L = ctx.meta.layout,
    list = shown(L).filter(s => s.position !== 'hidden')
  if (list.length < 2) return null
  const from = sel(
    list.map(s => [s.id, ctx.nameOf(s)]),
    list[0].id,
    () => {}
  )
  from.setAttribute('aria-label', 'המדור שממנו מעתיקים')
  const go = el(
    'button',
    {
      type: 'button',
      class: 'btn sm',
      onclick: () => {
        const src = list.find(s => s.id === from.value)
        for (const s of list)
          if (s !== src && s.position !== 'margin')
            for (const k of LOOK)
              if (src[k] === undefined) delete s[k]
              else s[k] = src[k]
        ctx.changed()
        ctx.redraw()
      }
    },
    'העתקה לשאר המדורים'
  )
  return el('div', { class: 'lw-row' }, 'להעתיק את העיצוב של ', from, go)
}

export function fullNotes(ctx) {
  const L = ctx.meta.layout,
    host = el('div')
  noteSections(host, ctx.redraw, {
    ...ctx,
    draft: true,
    off: (field, s) => sectionOff(field, s, L)
  })
  // מפריד משלו למדור: רק מתחת לזוג של משנה ברורה
  const own = inGroups(L) ? [] : L.sections.filter(s => s.systems?.length && underPair(s, L))
  const seps = own.length
    ? el(
        'div',
        {},
        el('h4', {}, 'מה מעל כל מדור שמתחת לזוג'),
        linkGrid(
          el(
            'div',
            { class: 'sec-grid' },
            ...own.flatMap(s => [
              el('label', {}, ctx.nameOf(s)),
              sel([['', 'כלום'], ['name', 'השם בלבד'], ...RULE_STYLES], s.sep || '', v => {
                if (v) s.sep = v
                else delete s.sep
                ctx.changed()
              })
            ])
          )
        )
      )
    : null
  return [allNotes(ctx), bottomColumns(ctx), copyLook(ctx), host, seps]
}
