// @ts-check
// הלשונית "הערות" של טופס העיצוב המשותף. בעימוד הספר השורה היא מדור של התבנית (layout.sections), ובפריסת הדפסה סוג הערה
// (systems), כי שם המדורים לא פועלים. כל שדה נכתב ישירות, ולכן פתיחה של הטופס לא כותבת דבר
import { shownChars, storedChars } from '../../../doc/leadto.js'
import { noteColsOf, readyLayout } from '../../../doc/model.js'
import * as groups from '../../../doc/notegroups.js'
import * as look from '../../../doc/notelook.js'
import { RESETS } from '../../../doc/notenumbers.js'
import { createFields } from '../../../shared/designform/fields.js'
import { buildPlaces } from '../../../shared/designform/places.js'
import { MARK_FORMATS } from '../../../util.js'
import { plBasic, plPrintPages } from '../../pages/printlayout.js'
import { leadOfSection, setLeadTo, setNoteOption, setSectionLead } from '../../styles/bodynotes.js'
import { itemOff, sectionOff } from '../settings/layoutitems.js'
import { SECTION_PLACES } from '../settings/sectiongroups.js'

const SIDED = ['gemara', 'sa']
/** שדה של שני הפירושים ב־layout.body ← השורה שלו בקטלוג ההגדרות (settings/layoutitems.js) @type {Record<string, string>} */
const BODY = {
  ...{ sideWidth: 'sideWidth', crownLines: 'crownLines', crownGap: 'openGap', crownAfter: 'openGap' },
  ...{ catchword: 'catchBody', opener: 'opener' }
}
const SHARED = 'במדור הזה כמה סוגי הערות, והציון נקבע לכל סוג בהגדרות',
  VARIED = 'כותרות הצד נקבעו לחוד לעמודים ימניים ולשמאליים'

/** @param {any} meta @param {Map<string, number>} counts כמה הערות יש מכל סוג */
export function notesTab(meta, counts) {
  const plain = () => plPrintPages(meta) || plBasic(meta),
    system = (/** @type {string} */ id) => meta.systems.find(s => s.id === id),
    section = (/** @type {string} */ id) => meta.layout.sections.find(s => s.id === id),
    usual = (/** @type {string} */ id) => {
      const L = meta.layout
      return readyLayout(L.preset || L.template, meta.systems).sections.find(s => s.id === id) || {}
    }
  /** איפה עמד מדור לפני שהוסתר @type {Map<string, string>} */
  const before = new Map()

  /** השורות: מדור, או סוג הערה @returns {any[]} */
  const list = () => {
    const row = (/** @type {any} */ one, /** @type {any[]} */ all) => ({
      ...{ id: all[0].id, one, all, main: false, color: all[0].color, name: all.map(s => s.name).join(' + ') },
      count: all.reduce((n, s) => n + (counts.get(s.id) || 0), 0)
    })
    const mine = meta.systems.filter(s => s.role !== 'review')
    if (plain()) return mine.map(s => row(s, [s]))
    return meta.layout.sections
      .map(sec => [sec, mine.filter(s => sec.systems?.includes(s.id))])
      .filter(([, all]) => all.length)
      .map(([sec, all]) => row(sec, all))
  }

  /** עותק לתצוגה: מה שהעימוד מקבל @returns {any} */
  const shown = () => {
    if (plain())
      return {
        ...{ template: 'regular', body: {} },
        sections: list().map(({ id, one }) => ({
          ...{ id, systems: [id], columns: noteColsOf(meta, one) },
          position: one.role === 'side' ? 'margin' : one.role === 'end' ? 'end' : 'bottom'
        }))
      }
    const L = structuredClone(meta.layout)
    for (const { id, one, all } of list()) {
      const sec = L.sections.find(s => s.id === one.id)
      sec.systems = [id, ...all.slice(1).map(s => s.id)]
      sec.lastCenter = !!sec.lastCenter || all.some(s => s.lastCenter)
    }
    return L
  }

  /** @type {Record<string, (row: any, x: any) => void>} */
  const write = {
    show({ one }, x) {
      if (!x) {
        before.set(one.id, one.position)
        one.position = 'hidden'
        return
      }
      const at = before.get(one.id) || usual(one.id).position
      // מי שעבר בינתיים לצד שלו נשאר שם
      one.position = !at || at === 'hidden' || groups.holderOf(meta.layout, one, at) ? 'bottom' : at
    },
    place: ({ one }, x) => groups.setPosition(meta.layout, one, x),
    mark({ all: [sys] }, x) {
      // המספר שבראש ההערה הולך עם הציון, אלא אם נבחרה לו צורה אחרת
      if ((sys.labelFmt || sys.markFmt) === sys.markFmt) sys.labelFmt = x
      sys.markFmt = x
    },
    font: ({ one }, x) => void (one.font = x),
    size: ({ one }, x) => void (one.fontSize = x),
    cols({ one }, n) {
      if (plain()) {
        one.pwCols = n
        // הערות שוליים: אותו מספר גם בקובץ Word
        if (one.role !== 'foot') return
        if (n > 1) meta.settings.footCols = n
        else delete meta.settings.footCols
      } else if (groups.groupsOf(meta.layout)) Object.assign(one, { columns: n, colsManual: true })
      // בלי קבוצות מספר הטורים אחד לכל התחתית (doc/notegroups.js)
      else for (const s of meta.layout.sections) if (s.position === 'bottom') s.columns = n
    },
    runIn({ one }, x) {
      if (!plain()) one.runIn = x
      else if (x) one.pwRunIn = true
      else delete one.pwRunIn
    },
    lead: ({ one }, x) => setSectionLead(plain() ? owner(one) : one, x || 'none'),
    title: ({ one }, x) => void (one.showTitle = x),
    reset: ({ all: [sys] }, x) => void (sys.reset = x),
    ink: ({ all: [sys] }, x) => void (sys.markColor = x ? 'system' : 'text'),
    rule: ({ one }, x) => look.setRuleStyle(meta, x, one.id),
    leadTo: ({ one }, x) => setLeadTo(one, x),
    lastCenter({ one, all }, x) {
      for (const sys of all)
        setNoteOption(meta, sys, 'layout', 'lastCenter', x && (one.runIn && !one.indent2 ? 'run' : true))
    }
  }
  /** למה שדה נעול בשורה שמוצגת @param {string} k @param {any} row */
  const why = (k, { one, all }) => {
    if (k === 'noteMark' && all.length > 1) return SHARED
    if (k === 'noteTitle') return sectionOff('showTitle', one, meta.layout)
    if (k === 'noteCols' && !plain() && meta.layout.template === 'parallel')
      return sectionOff('columns', one, meta.layout)
    if (k !== 'sideHead') return ''
    const S = look.markSettings(meta)
    if (S.sideHeadOdd || S.sideHeadEven) return VARIED
    return look.noteSide(all[0]) ? 'הערת צד ממוספרת נכתבת כטקסט רגיל, בצד שלה' : ''
  }
  const owner = (/** @type {any} */ sys) => meta.layout.sections.find(s => s.systems?.includes(sys.id))

  return {
    get systems() {
      return list()
    },
    get values() {
      const { body, template } = meta.layout,
        sides = Object.fromEntries(
          Object.keys(BODY)
            .filter(k => body[k] !== undefined)
            .map(k => [k, body[k]])
        )
      return {
        side: look.sideConf(meta),
        rule: look.ruleStyle(meta),
        bookRule: look.markSettings(meta).toraniRule || '',
        pages: { [template]: { sides } },
        systems: Object.fromEntries(list().map(s => [s.id, s.one]))
      }
    },
    /** @param {Record<string, any>} values */
    assign(values) {
      if ('rule' in values) look.setRuleStyle(meta, values.rule)
      if ('bookRule' in values) look.setToraniRule(meta, values.bookRule)
    },
    actions: {
      /** @param {any} row */
      of({ one, all: [sys] }) {
        const sec = plain() ? owner(one) : one,
          lead = leadOfSection(sec)
        return {
          show: plain() || one.position !== 'hidden',
          place: plain() ? shown().sections.find(s => s.id === one.id).position : one.position,
          ...{ mark: sys.markFmt || 'none', reset: sys.reset || 'none', ink: sys.markColor === 'system' },
          ...{
            font: one.font || '',
            size: one.fontSize || 10,
            cols: plain() ? noteColsOf(meta, one) : one.columns,
            lead: lead === 'none' ? '' : lead
          },
          ...{ runIn: plain() ? !!one.pwRunIn : one.runIn !== false, rule: sys.separator || '' }
        }
      },
      /** @param {any} s */
      key: s => s.id,
      /** @param {any} row @param {string} k @param {any} x */
      setSystem(row, k, x) {
        if (Object.hasOwn(write, k)) return write[k](row, x)
        // סימון שהוסר ובחירה ריקה: כמו בתבנית, אלא אם היא עצמה קובעת אחרת
        if (x === '' || (x === false && k !== 'sideLine' && usual(row.one.id)[k] === undefined)) delete row.one[k]
        else row.one[k] = x
      },
      /** @param {any} row @param {string} k */
      clearSystem({ one }, k) {
        const x = usual(one.id)[k]
        if (x === undefined) delete one[k]
        else one[k] = x
      },
      /** @param {string} k @param {any} x */
      setSide(k, x) {
        const from = look.sideSource(meta)
        from.sideHead = { ...from.sideHead, [k]: x }
      },
      /** @param {{ sides: Record<string, any> }} change */
      setPage({ sides }) {
        const { body, preset, template } = meta.layout
        for (const k of Object.keys(BODY)) {
          if (k in sides && sides[k] !== false) body[k] = sides[k]
          else if (k in body) {
            const x = readyLayout(preset || template, meta.systems).body[k]
            if (x === undefined) delete body[k]
            else body[k] = x
          }
        }
      },
      /** @param {any} L העותק, אחרי הסידור */
      arrange(L) {
        const { layout } = meta
        layout.sections = L.sections.map(now => {
          const sec = section(now.id)
          for (const k of ['position', 'marginSide', 'columns', 'showTitle', 'pair'])
            if (k in now) sec[k] = now[k]
            else delete sec[k]
          return sec
        })
        if (L.groups) layout.groups = L.groups
        if ('laneBySection' in L.body) layout.body.laneBySection = L.body.laneBySection
      }
    },
    get parts() {
      const P = plain(),
        L = meta.layout,
        rows = list(),
        used = new Set(rows.map(s => s.one.position)),
        own = !P && SIDED.includes(L.template) ? ['inner', 'outer'] : [],
        places = ['bottom', ...own, 'margin', 'end', 'right', 'left', 'inline']
      return {
        MARKS: Object.entries(MARK_FORMATS).map(([k, f]) => [k, f.name]),
        RESETS,
        RULE_STYLES: look.RULE_STYLES,
        ...(P ? null : { BOOK_RULES: look.TORANI_RULES }),
        ...{ SIDE_PLACES: look.SIDE_PLACES, SIDE_LOOKS: look.SIDE_LOOKS, SIDE_ALIGN: look.SIDE_ALIGN },
        ...{ SIDE_COLORS: look.SIDE_COLORS, SIDE_HEIGHTS: look.SIDE_HEIGHTS },
        placesOf: () => places.filter((k, i) => i < 3 + own.length || used.has(k)).map(k => [k, SECTION_PLACES[k]]),
        layoutOf: shown,
        keysOf: () => null,
        pageOf: (/** @type {any} */ now) => now,
        createFields: (/** @type {any} */ ui) => {
          const fields = createFields(
            ui,
            /** @type {any} */ ({
              ...{ sectionOff, shownChars, storedChars, RULE_STYLES: look.RULE_STYLES },
              bodyOff: (/** @type {string} */ k, /** @type {any} */ now) => itemOff(BODY[k], now)
            })
          )
          return P
            ? { ...fields, section: () => ({ letters: [], lines: [], opening: [], title: [], place: [] }) }
            : fields
        },
        buildPlaces: (/** @type {[any, any, any, any, any]} */ ...args) => buildPlaces(groups, ...args),
        noteHint: P
          ? 'בפריסת הדפסה, הגופן והגודל של ההערות הם של הסגנון "גוף הערה". המקום והצורה של כל סוג פועלים בעימוד הספר.'
          : groups.groupsOf(L) || ['mb', 'parallel'].includes(L.template)
            ? ''
            : 'מספר הטורים אחד לכל ההערות שבתחתית העמוד, עד שמסדרים אותן ב"מי עומד איפה".',
        hidden: P
          ? [
              ...['places', 'noteShow', 'notePlace', 'noteFont', 'noteSize', 'noteTitle'],
              ...(plBasic(meta) ? [] : ['runIn', 'lead'])
            ]
          : ['noteRule'],
        /** @param {string} k @param {string} id השורה שמוצגת */
        locked(k, id) {
          const row = rows.find(s => s.id === id)
          return row ? why(k, row) : ''
        }
      }
    }
  }
}
