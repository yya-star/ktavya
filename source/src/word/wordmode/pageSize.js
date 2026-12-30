// A page command in the editor is document-wide. Never silently apply it to
// one of several sections, or to a draft whose source structure is unknown.
export function pageSizeLimit(word) {
  if (!word || word.canResizePage) return ''
  return 'שינוי כיוון וגודל עמוד זמין במסמך Word בעל מקטע יחיד עם מידות עמוד מזוהות. למסמך זה אפשר ליצור עותק רושם.'
}

export function writePageSize(section, meta) {
  const { resizePage, movedMargins, canResizePage } = meta.word || {}
  if (!resizePage && !movedMargins) return section
  if (!canResizePage) throw Error(pageSizeLimit(meta.word))
  const sized = resizePage ? writeSize(section, meta) : section
  return movedMargins ? writeMargins(sized, meta.layout.page) : sized
}
const twips = mm => Math.round((mm * 1440) / 25.4)

/** השוליים והמרחק של הכותרות מהקצה. שאר מה שיש בתג נשאר כמו במקור */
function writeMargins(section, P) {
  const values = {
    top: P.top,
    bottom: P.bottom,
    right: P.mirror ? P.outer : P.inner,
    left: P.mirror ? P.inner : P.outer,
    gutter: P.gutter || 0,
    header: P.headerEdge,
    footer: P.footerEdge
  }
  const tag = /<w:pgMar\b[^>]*>/
  if (!tag.test(section)) throw Error('שולי המקטע לא נמצאו. מסמך המקור לא שונה.')
  return section.replace(tag, original =>
    Object.entries(values).reduce((xml, [k, v]) => {
      if (!(Number.isFinite(v) && v >= 0 && v <= 300)) return xml
      const own = new RegExp(`(\\sw:${k}\\s*=\\s*)(?:"([^"]*)"|'([^']*)')`),
        [, , a, b] = own.exec(xml) || [],
        was = a ?? b
      // מה שלא השתנה נשאר כמו במקור, גם כשהעיגול למילימטרים שונה
      if (was != null && Math.abs(+was - twips(v)) <= 3) return xml
      return was == null
        ? xml.replace('<w:pgMar', `<w:pgMar w:${k}="${twips(v)}"`)
        : xml.replace(own, `$1"${twips(v)}"`)
    }, original)
  )
}

function writeSize(section, meta) {
  const { w, h } = meta.layout.page
  if (![w, h].every(x => Number.isFinite(x) && x >= 70 && x <= 600))
    throw Error('מידות העמוד חורגות מטווח השמירה ב־Word.')
  const orientation = w > h ? 'landscape' : 'portrait'
  const tag = /<w:pgSz\b[^>]*>/
  if (!tag.test(section)) throw Error('מידות המקטע לא נמצאו. מסמך המקור לא שונה.')
  return section.replace(tag, original => {
    const start = original.replace(/\s+w:(?:w|h|orient)\s*=\s*(?:"[^"]*"|'[^']*')/g, '')
    return start.replace(
      '<w:pgSz',
      '<w:pgSz w:w="' + twips(w) + '" w:h="' + twips(h) + '" w:orient="' + orientation + '"'
    )
  })
}
