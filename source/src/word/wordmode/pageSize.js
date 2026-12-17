// A page command in the editor is document-wide. Never silently apply it to
// one of several sections, or to a draft whose source structure is unknown.
export function pageSizeLimit(word) {
  if (!word || word.canResizePage) return ''
  return 'שינוי כיוון וגודל עמוד זמין במסמך Word בעל מקטע יחיד עם מידות עמוד מזוהות. למסמך זה אפשר ליצור עותק כתביא.'
}

export function writePageSize(section, meta) {
  if (!meta.word?.resizePage) return section
  if (!meta.word.canResizePage) throw Error(pageSizeLimit(meta.word))
  const { w, h } = meta.layout.page
  if (![w, h].every(x => Number.isFinite(x) && x >= 70 && x <= 600))
    throw Error('מידות העמוד חורגות מטווח השמירה ב־Word.')
  const twips = mm => Math.round((mm * 1440) / 25.4)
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
