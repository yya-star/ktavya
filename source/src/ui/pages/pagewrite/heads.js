// כותרת רצה ומספר עמוד בדפי הכתיבה בפריסת הדפסה – לפי אותן הגדרות עמוד שהעימוד התורני משתמש בהן
// (layout.page: header, headerText, headerRule, pageNum, pageNumFmt, firstPage, ובכותרות מותאמות – doc/headers.js),
// כך שמה שמודפס מדפי הכתיבה תואם להגדרות "הגדרת עמוד" ולשמירה ל־Word.
import { customHeaders, headerTemplate, fillHeader } from '../../../doc/headers.js'
import { pageNumText } from '../../../layout/engine/pages.js'

// הכותרות (רמה 1–2) בגוף, עם הטקסט כפי שהוא מוצג (כולל המספור האוטומטי)
function headingsOf(view) {
  const out = []
  view.state.doc.forEach((node, pos) => {
    if (node.type.name !== 'heading' || node.attrs.level > 2) return
    const dom = view.nodeDOM(pos)
    const hn = dom?.querySelector?.('.hnum')?.textContent?.trim()
    out.push({ pos, text: (hn ? hn + ' ' : '') + node.textContent })
  })
  return out
}

/** לכל עמוד k: { text, num, rule } או null (אין כותרת בעמוד) */
export function runningHeads(pages, meta, view) {
  const P = meta.layout.page,
    custom = customHeaders(P)
  if (!P.header && !custom) return pages.map(() => null)
  const heads = headingsOf(view)
  const starts = pages.map((p, k) => (k === 0 ? 0 : (pages[k - 1].brk?.pos ?? 0)))
  let current = null,
    hi = 0
  return pages.map((pg, k) => {
    const from = starts[k],
      to = pg.brk ? pg.brk.pos : Infinity
    while (hi < heads.length && heads[hi].pos < from) current = heads[hi++].text
    const on = []
    for (let j = hi; j < heads.length && heads[j].pos < to; j++) on.push(heads[j])
    // פרק שמתחיל ממש בראש העמוד גובר על הקודם (כמו layout/flow/pagefinish.js)
    const atTop = on[0] && on[0].pos <= from + 1
    const chapter = atTop ? on[0].text : current || on[0]?.text || ''
    const odd = (k + (P.firstPage || 1)) % 2 === 1
    const first = k === 0 || pages[k - 1].brk?.forced
    let text
    if (custom) text = fillHeader(headerTemplate(P, { odd, first }), { chapter, title: meta.title })
    else if (P.headerText && !['auto', 'book', 'title'].includes(P.headerText)) text = P.headerText
    else if (P.headerText === 'title') text = meta.title
    else if (P.headerText === 'book') text = odd ? chapter || meta.title : meta.title
    else text = chapter || meta.title
    if (text == null || (custom && P.hdrFirst && first)) return null
    const num = P.pageNum && P.pageNum.startsWith('top') ? pageNumText(meta, k) : ''
    return { text: text || '', num, rule: !!P.headerRule }
  })
}

export function bottomNumber(meta, k) {
  const P = meta.layout.page
  if (!P.pageNum || !P.pageNum.startsWith('bottom')) return ''
  if (customHeaders(P) && P.hdrFirst && k === 0) return ''
  return pageNumText(meta, k)
}
