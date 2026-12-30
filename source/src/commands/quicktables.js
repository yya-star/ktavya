// @ts-check
// טבלאות מהירות: תבניות מוכנות שמתמלאות בטקסט לדוגמה או בתאריכים של החודש
import { docState } from '../ctx/doc.js'
import { gematriaG, newId } from '../util.js'
import { TABLE_ICONS } from '../ui/shell/ribbon/tableicons.js'
import { V, def } from './registry.js'
import { placeTable, tableNode } from './tableinsert.js'
import { canWrite } from './transaction.js'

const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']
const line = (schema, text, attrs = {}) =>
  schema.nodes.paragraph.create({ id: newId(), ...attrs }, text ? schema.text(text) : null)
const blank = columns => Array(columns).fill([])

const list = () => ({
  rows: [[['פריט'], ['פירוט']], ...Array.from({ length: 6 }, (_, i) => [[String(i + 1)], []])]
})
const week = () => ({
  rows: [
    ['שעה', ...DAYS.slice(0, 6)].map(name => [name]),
    ...Array.from({ length: 8 }, (_, i) => [[String(i + 8) + ':00'], ...blank(6)])
  ]
})

// לוח של החודש הנוכחי: בכל תא היום הלועזי, ומתחתיו היום העברי
function month(schema) {
  const now = new Date(),
    [year, at] = [now.getFullYear(), now.getMonth()],
    first = new Date(year, at, 1, 12),
    size = new Date(year, at + 1, 0).getDate()
  const hebrew = (date, part) =>
    new Intl.DateTimeFormat('he-IL-u-ca-hebrew-nu-latn', { [part]: part === 'day' ? 'numeric' : 'long' }).format(date)
  const last = new Date(year, at, size, 12)
  const months = [...new Set([hebrew(first, 'month'), hebrew(last, 'month')])].join('–')
  const cells = Array.from({ length: Math.ceil((first.getDay() + size) / 7) * 7 }, (_, i) => {
    const day = i - first.getDay() + 1
    if (day < 1 || day > size) return []
    const inHebrew = parseInt(hebrew(new Date(year, at, day, 12), 'day'), 10)
    return [String(day), gematriaG(inHebrew)]
  })
  const title = new Intl.DateTimeFormat('he-IL', { month: 'long', year: 'numeric' }).format(first)
  return {
    before: [line(schema, title + ' · ' + months, { align: 'center' })],
    height: 16,
    rows: [
      DAYS.map(name => [name]),
      ...Array.from({ length: cells.length / 7 }, (_, r) => cells.slice(r * 7, r * 7 + 7))
    ]
  }
}

/** @param {(schema: any) => { rows: any[][][], before?: any[], height?: number }} make */
const quick = make => () => {
  const v = V()
  if (!canWrite(v) || v !== docState.view) return false
  const { schema } = v.state,
    { rows, before, height } = make(schema)
  return placeTable(v, tableNode(schema, rows, { header: true, height }), before)
}

def('table_quick_list', 'טבלה מהירה: רשימה בשתי עמודות', 'הוספה', quick(list), {
  icon: TABLE_ICONS.quick,
  short: 'רשימה בשתי עמודות'
})
def('table_quick_week', 'טבלה מהירה: מערכת שעות שבועית', 'הוספה', quick(week), {
  icon: TABLE_ICONS.quick,
  short: 'מערכת שעות שבועית'
})
def('table_quick_month', 'טבלה מהירה: לוח החודש', 'הוספה', quick(month), {
  icon: TABLE_ICONS.quick,
  short: 'לוח החודש',
  desc: 'החודש הנוכחי, עם התאריך הלועזי והעברי בכל יום'
})
