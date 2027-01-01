// מה אי אפשר לעשות במסמך Word פתוח, וההסבר שמוצג למשתמש
import { WORD_OFF } from '../word/wordmode.js'
import { usable } from '../doc/notetypes.js'
import { wordPagesOffered, wordPagesRefused } from '../ui/wordpages/index.js'
import { pageSizeLimit } from '../word/wordmode/pageSize.js'

// הדף והשוליים נכתבים חזרה כשמבנה המקטעים פשוט
const PAPER = new Set(['page_setup', 'standard_page', 'orient_portrait', 'orient_landscape'])
const structure = new Set([
  'table_row',
  'table_col',
  'table_row_before',
  'table_col_before',
  'table_delrow',
  'table_delcol',
  'table_split_table',
  'table_move_up',
  'table_move_down',
  'table_move_right',
  'table_move_left',
  'table_merge',
  'table_split'
])
export function wordCommandLimit(id, ctx) {
  if (!ctx.meta?.word) return ''
  if (PAPER.has(id)) return pageSizeLimit(ctx.meta.word)
  // התצוגה המקדימה במסמך Word היא העמודים של המנוע
  const noPreview = id === 'print_preview' && (!wordPagesOffered() || wordPagesRefused())
  if (noPreview || (id.startsWith('note:') ? !usable(ctx.meta, id.slice(5)) : WORD_OFF.has(id)))
    return 'האפשרות הזו אינה זמינה במסמך Word. להפעלת כל היכולות אפשר להמיר את המסמך לחיבור רושם.'
  if (!structure.has(id)) return ''
  const from = ctx.activeView()?.state.selection.$from
  for (let d = from?.depth; d > 0; d--) {
    const table = from.node(d)
    if (table.type.name !== 'table') continue
    if (id === 'table_merge' || id === 'table_split') return 'מיזוג ופיצול תאים זמינים לאחר המרה לחיבור רושם.'
    const ids = new Set()
    table.descendants(n => {
      if (n.attrs.id) ids.add(n.attrs.id)
    })
    for (const [first, t] of Object.entries(ctx.tab.wordPkg?.tables || {})) {
      if (!t.complex && t.rows[0]?.ids) continue
      if (ids.has(first) || t.rows.some(r => r.ids?.some(cell => cell.some(k => ids.has(k)))))
        return 'בטבלה זו אי אפשר לשנות את המבנה בלי לסכן את עיצוב המקור. אפשר להמיר לחיבור רושם.'
    }
    break
  }
  return ''
}
