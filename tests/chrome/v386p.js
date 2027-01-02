// עריכת פסקה במצב Word משנה בקובץ רק את מה שנערך: קישורים, הערות (Comments), שינויים במעקב, סימניות, שדות ונוסחאות
// שבשאר הפסקה נשארים כמו במקור – גם כשפסקה נחלקת לשתיים או מצטרפת לקודמת
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { zipParts, readDocx } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { schema } = await import('ky/src/doc/schema.js')
const { zipSync, strToU8 } = await import('fflate')
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const wait = ms => new Promise(r => setTimeout(r, ms))
const src = Uint8Array.from(atob(window.FIX['pydocx.docx']), c => c.charCodeAt(0))
const text = new TextDecoder()
const run = (t, props = '') =>
  `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}<w:t xml:space="preserve">${t}</w:t></w:r>`
const link = (t, id = 'rIdLink') =>
  `<w:hyperlink r:id="${id}" w:history="1">${run(t, '<w:u w:val="single"/>')}</w:hyperlink>`
const p = (inner, props = '') => `<w:p><w:pPr>${props}<w:bidi/></w:pPr>${inner}</w:p>`
const by = 'w:author="בודק" w:date="2026-01-01T00:00:00Z"'
const comment = (id, t) =>
  `<w:commentRangeStart w:id="${id}"/>${run(t)}<w:commentRangeEnd w:id="${id}"/><w:r><w:commentReference w:id="${id}"/></w:r>`
const fld = t => `<w:r><w:fldChar w:fldCharType="${t}"/></w:r>`
const field = (code, t) =>
  `${fld('begin')}<w:r><w:instrText xml:space="preserve"> ${code} </w:instrText></w:r>${fld('separate')}${run(t)}${fld('end')}`
const math = t =>
  `<m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><m:r><m:t>${t}</m:t></m:r></m:oMath>`
const body = [
  p(run('ראו את ') + link('האתר שלנו') + run(' לפרטים נוספים')),
  p(run('משפט עם ') + comment(0, 'מילים מוערות') + run(' וסוף המשפט')),
  p(
    run('נוסף ') +
      `<w:ins w:id="71" ${by}>${run('במעקב')}</w:ins><w:del w:id="72" ${by}><w:r><w:delText>נמחק</w:delText></w:r></w:del>` +
      run(' והנוסחה ') +
      math('a+b') +
      run(' בסוף')
  ),
  p(
    `<w:bookmarkStart w:id="81" w:name="mark"/>${run('סימנייה')}<w:bookmarkEnd w:id="81"/>` +
      run(' ושדה ') +
      field('REF mark \\h', 'סימנייה') +
      run(' ועוד מילה')
  ),
  p(run('חלק ראשון ') + link('קישור א') + run(' אמצע ') + comment(1, 'הערה ב') + run(' סיום')),
  p(run('פסקה לצירוף ') + link('קישור ב')),
  p(run('מצטרפת עם ') + comment(2, 'הערה ג') + run(' אחריה')),
  p(run('ליישור ') + link('קישור ג')),
  p(run('טקסט פשוט בלי כלום')),
  `<w:p>${fld('begin')}<w:r><w:instrText> TOC </w:instrText></w:r>${fld('separate')}${run('תוכן ראשון')}</w:p>`,
  `<w:p>${run('תוכן שני')}${fld('end')}</w:p>`
].join('')
const file = (() => {
  const make = async () => {
    const read = zipParts(src.buffer.slice(0)),
      files = {}
    for (const name of read.names()) if (!name.endsWith('/')) files[name] = await read(name, true)
    const old = text.decode(files['word/document.xml'])
    const open = /<w:document\b[^>]*>/.exec(old)[0]
    const at = old.indexOf('<w:body>') + 8
    files['word/document.xml'] = strToU8(
      (old.slice(0, at) + body + old.slice(old.lastIndexOf('<w:sectPr'))).replace(
        open,
        /xmlns:r=/.test(open) ? open : open.replace('>', ` xmlns:r="${R}">`)
      )
    )
    files['word/comments.xml'] = strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:comments xmlns:w="${W}">` +
        [0, 1, 2]
          .map(i => `<w:comment w:id="${i}" ${by} w:initials="ב">${p(run('גוף ההערה ' + i))}</w:comment>`)
          .join('') +
        '</w:comments>'
    )
    const rels = 'word/_rels/document.xml.rels'
    files[rels] = strToU8(
      text
        .decode(files[rels])
        .replace(
          '</Relationships>',
          `<Relationship Id="rIdLink" Type="${R}/hyperlink" Target="https://example.com/page" TargetMode="External"/>` +
            `<Relationship Id="rIdCom" Type="${R}/comments" Target="comments.xml"/></Relationships>`
        )
    )
    files['[Content_Types].xml'] = strToU8(
      text
        .decode(files['[Content_Types].xml'])
        .replace(
          '</Types>',
          '<Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/></Types>'
        )
    )
    return zipSync(files)
  }
  return make()
})()
// הפסקאות כשורות קריאות: [קישור], {הערה}, <+נוסף+>, <-נמחק->, $נוסחה$, «שדה», ^סימנייה^, *מודגש*
const lines = xml => {
  const dom = new DOMParser().parseFromString(xml, 'application/xml')
  if (dom.getElementsByTagName('parsererror').length) return ['XML פגום']
  const show = n => {
    const inner = () => [...n.children].map(show).join('')
    const id = n.getAttributeNS(W, 'id')
    switch (n.localName) {
      case 'pPr':
      case 'rPr':
      case 'instrText':
        return ''
      case 'hyperlink':
        return `[${n.getAttributeNS(R, 'id').replace(/^rIdKtLink\d+$/, 'חדש')}:${inner()}]`
      case 'commentRangeStart':
        return `{${id}:`
      case 'commentRangeEnd':
        return '}'
      case 'commentReference':
        return `(${id})`
      case 'ins':
        return `<+${inner()}+>`
      case 'del':
        return `<-${n.textContent}->`
      case 'oMath':
        return `$${n.textContent}$`
      case 'fldChar':
        return { begin: '«', separate: '=', end: '»' }[n.getAttributeNS(W, 'fldCharType')]
      case 'bookmarkStart':
        return '^' + n.getAttributeNS(W, 'name') + ':'
      case 'bookmarkEnd':
        return '^'
      case 'r':
        return n.querySelector(':scope > rPr > b') ? `*${inner()}*` : inner()
      case 't':
        return n.textContent
    }
    return n.children.length ? inner() : ''
  }
  return [...dom.getElementsByTagNameNS(W, 'body')[0].children]
    .filter(n => n.localName === 'p')
    .map(n => (n.querySelector(':scope > pPr > jc') ? '(מיושרת) ' : '') + show(n))
}
const bytes = await file
const xmlOf = async b =>
  text.decode(await zipParts(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))('word/document.xml', true))
const out = { source: lines(await xmlOf(bytes)) }
const tab = await F.openWord(new File([bytes], 'edit.docx'))
await wait(300)
const original = app.view.state.doc
const reset = () =>
  app.view.dispatch(app.view.state.tr.replaceWith(0, app.view.state.doc.content.size, original.content))
const save = async () => (await writeWordDocx(app.view.state.doc, app.meta, tab.wordPkg)).bytes
// רק השורות שהשתנו לעומת המקור
const changed = async () => lines(await xmlOf(await save())).filter(l => !out.source.includes(l))
// מיקום של טקסט בחיבור (גם כשהוא מחולק בין צמתים)
const at = t => {
  let found = null
  app.view.state.doc.descendants((n, pos) => {
    if (found == null && n.isTextblock) {
      const i = n.textBetween(0, n.content.size, '', '\ufffc').indexOf(t)
      if (i >= 0) found = pos + 1 + i
    }
    return found == null
  })
  return found
}
const edit = fn => app.view.dispatch(fn(app.view.state.tr))
const put = (after, t) => edit(tr => tr.insertText(t, at(after) + after.length))
const swap = (a, b) => edit(tr => tr.insertText(b, at(a), at(a) + a.length))
const cut = a => edit(tr => tr.delete(at(a), at(a) + a.length))
const cases = {
  beforeLink: () => put('ראו', ' נא'),
  bothSides: () => (put('ראו', ' נא'), put('לפרטים', ' רבים')),
  insideLink: () => put('האתר', ' החדש'),
  afterLink: () => put('האתר שלנו', ' היום'),
  replaceInLink: () => swap('שלנו', 'שלכם'),
  acrossLink: () => swap('שלנו לפרטים', 'שלנו ובו פרטים'),
  removeLink: () => cut('האתר שלנו'),
  comment: () => (put('משפט', ' ארוך'), put('מילים', ' רבות'), put('וסוף', ' טוב')),
  afterComment: () => put('מילים מוערות', ' מאוד'),
  removeCommented: () => cut('מילים מוערות'),
  tracked: () => (put('נוסף', ' עתה'), put('בסוף', ' הדבר')),
  formula: () => swap('והנוסחה', 'והמשוואה'),
  fieldNear: () => (put('ועוד', ' הרבה'), put('ושדה סימנייה', ' כאן')),
  removeField: () => edit(tr => tr.delete(at('ושדה סימנייה') + 5, at('ושדה סימנייה') + 12)),
  start: () => edit(tr => tr.insertText('פתיחה: ', at('סימנייה ושדה'))),
  bold: () => edit(tr => tr.addMark(at('נוספים'), at('נוספים') + 6, schema.marks.bold.create())),
  boldLink: () => edit(tr => tr.addMark(at('ראו'), at('ראו') + 12, schema.marks.bold.create())),
  newLink: () =>
    edit(tr => tr.addMark(at('פשוט'), at('פשוט') + 4, schema.marks.link.create({ href: 'https://example.org' }))),
  linkInLink: () =>
    edit(tr => tr.addMark(at('שלנו'), at('שלנו') + 4, schema.marks.link.create({ href: 'https://example.org' }))),
  split: () => edit(tr => tr.split(at('אמצע'))),
  splitLink: () => edit(tr => tr.split(at('שלנו'))),
  splitStart: () => edit(tr => tr.split(at('חלק ראשון'))),
  join: () => edit(tr => tr.join(at('מצטרפת') - 1)),
  joinSplit: () => (edit(tr => tr.join(at('מצטרפת') - 1)), edit(tr => tr.split(at('עם הערה')))),
  align: () =>
    edit(tr => {
      const pos = at('ליישור') - 1
      return tr.setNodeMarkup(pos, null, { ...tr.doc.nodeAt(pos).attrs, align: 'center' })
    }),
  removeFieldEnd: () => {
    const pos = at('תוכן שני') - 1
    edit(tr => tr.delete(pos, pos + tr.doc.nodeAt(pos).nodeSize))
  },
  removeParagraph: () => {
    const pos = at('מצטרפת') - 1
    edit(tr => tr.delete(pos, pos + tr.doc.nodeAt(pos).nodeSize))
    put('פסקה', ' אחת')
  },
  newParagraph: () => {
    edit(tr => tr.insert(at('ראו') - 1, schema.nodes.paragraph.create(null, schema.text('פסקה חדשה לגמרי'))))
    put('ראו', ' נא')
  }
}
for (const [name, fn] of Object.entries(cases)) {
  reset()
  fn()
  out[name] = await changed()
}
// ביטול העריכה מחזיר בדיוק את המקור; והקובץ השמור נפתח שוב עם אותו טקסט
reset()
put('ראו', ' נא')
cut(' נא')
out.undone = await changed()
put('ראו', ' נא')
put('מילים', ' רבות')
const again = await readDocx((await save()).buffer.slice(0), { word: true })
out.reopened = []
again.doc.forEach(n => out.reopened.push(n.textContent))
out.sameText =
  JSON.stringify(out.reopened) === JSON.stringify(app.view.state.doc.content.content.map(n => n.textContent))
out.warnings = app.meta.word.warnings
return out
