import { docState } from '../ctx/doc.js'
import { editorHooks } from '../ctx/editor.js'
import { stop } from '../ui/dialogs/actionForm.js'
import { def } from './registry.js'
import { pageSizeLimit } from '../word/wordmode/pageSize.js'
import { PAGE_SIZES } from '../doc/model.js'
import { pageSizeDialog } from '../ui/dialogs/pageSize.js'

function pageSetup() {
  const m = docState.meta
  if (m.leaflet) return stop('בעלון יש להשתמש בגודל עמוד בלשונית עלון.')
  const limit = pageSizeLimit(m.word)
  if (limit) return stop(limit)
  const p = m.layout.page
  return pageSizeDialog(p, !!m.word, (a, b) => {
    if (docState.meta !== m || docState.meta.layout.page !== p) return false
    if (
      a < 40 ||
      b < 40 ||
      a <= (p.inner || 0) + (p.outer || 0) + (p.gutter || 0) + 10 ||
      b <= (p.top || 0) + (p.bottom || 0) + 10
    )
      return stop('העמוד קטן מדי ביחס לשוליים.')
    if (a === p.w && b === p.h) return true
    const size =
      Object.entries(PAGE_SIZES).find(([, dims]) => dims[0] === a && dims[1] === b)?.[0] || a + '×' + b + ' מ״מ'
    if (m.word && [a, b].some(value => value < 70 || value > 600))
      return stop('במצב Word המידות הנתמכות הן 70 עד 600 מ״מ.')
    Object.assign(p, { w: a, h: b, size })
    if (m.word) m.word.resizePage = true
    editorHooks.metaChanged()
    return true
  })
}
def('page_setup', 'כיוון ומידות העמוד…', 'פריסה', pageSetup, { icon: '▭', short: 'הגדרת עמוד' })
