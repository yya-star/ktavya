// הגדרת העמוד: החלון, כיוון וגודל בלחיצה, והטורים של החיבור
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { sizeName } from '../doc/papersizes.js'
import { PAGE_ICONS } from '../ui/pageicons.js'
import { pageSizeLimit } from '../word/wordmode/pageSize.js'
import { def } from './registry.js'
import { applyScoped, currentSection, hasSections } from './sectionscope.js'
import { setWordColumns, wordSectionNow } from './wordsections.js'

const setup = tab => () => {
  import('../ui/dialogs/pagesetup.js').then(m => m.pageSetupDialog(tab))
  return true
}
def('page_setup', 'הגדרת עמוד…', 'פריסה', setup('paper'), {
  icon: '▭',
  short: 'הגדרת עמוד',
  desc: 'שוליים, נייר, כיוון ופריסה: לכל החיבור, למקטע או מכאן והלאה'
})
def('standard_page', 'מידות עמוד ושוליים…', 'עימוד', setup('margins'), { icon: '▭', short: 'שוליים' })

/** מידות הדף שבו הסמן @returns {{ w: number, h: number }} */
export function paperNow() {
  const P = docState.meta.layout.page,
    own = docState.meta.word ? null : currentSection()?.node.attrs
  return own?.w && own.h ? { w: own.w, h: own.h } : { w: P.w, h: P.h }
}
/** דף אחר: במקטע שבו הסמן כשיש בחיבור מקטעים, כמו ב־Word, ואחרת בכל החיבור @param {number} w @param {number} h */
export function setPaper(w, h) {
  const { meta } = docState,
    P = meta.layout.page,
    limit = meta.leaflet ? 'בעלון יש להשתמש בגודל עמוד בלשונית עלון.' : pageSizeLimit(meta.word)
  const scoped = !meta.word && hasSections(),
    own = (scoped && currentSection()?.node.attrs) || {},
    of = k => own[k] ?? P[k] ?? 0
  if (limit) services.toast(limit)
  else if (w - of('inner') - of('outer') - (P.gutter || 0) < 30 || h - of('top') - of('bottom') < 35)
    services.toast('הדף קטן מדי ביחס לשוליים. אפשר לשנות את שניהם יחד ב"הגדרת עמוד".')
  else {
    const same = scoped && P.w === w && P.h === h
    return applyScoped(scoped ? 'section' : 'doc', { w: same ? null : w, h: same ? null : h }, m => {
      Object.assign(m.layout.page, { w, h, size: sizeName(w, h) })
      if (m.word) m.word.resizePage = true
    })
  }
  return false
}
for (const [id, name, wide, icon] of [
  ['orient_portrait', 'לאורך', false, PAGE_ICONS.portrait],
  ['orient_landscape', 'לרוחב', true, PAGE_ICONS.landscape]
])
  def(
    id,
    'כיוון העמוד: ' + name,
    'פריסה',
    () => {
      const { w, h } = paperNow()
      return w > h === wide || setPaper(h, w)
    },
    {
      icon,
      short: name,
      active: () => {
        const { w, h } = paperNow()
        return w > h === wide
      },
      desc: wide
        ? 'הדף שוכב. בחיבור שיש בו מקטעים – רק המקטע שבו הסמן'
        : 'הדף עומד. בחיבור שיש בו מקטעים – רק המקטע שבו הסמן'
    }
  )

const columnsNow = () => (docState.meta?.word ? wordSectionNow().columns.n : docState.meta?.layout.body.columns || 1)
for (const [cols, name, icon] of [
  [1, 'טור אחד', PAGE_ICONS.columns1],
  [2, 'שני טורים', PAGE_ICONS.columns2],
  [3, 'שלושה טורים', PAGE_ICONS.columns3]
])
  def(
    'doc_cols_' + cols,
    'טורים לחיבור: ' + name,
    'פריסה',
    () => {
      if (docState.meta.word) return setWordColumns({ n: cols })
      import('../ui/dialogs/columns.js').then(m => {
        const { colGap, colRule } = docState.meta.layout.body
        m.applyColumns({ scope: 'doc', cols, gap: colGap, rule: colRule })
      })
      return true
    },
    { icon, short: name, active: () => columnsNow() === cols }
  )
