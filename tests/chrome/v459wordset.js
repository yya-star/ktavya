// ערכות סגנונות ו"קביעה כברירת מחדל" במסמך Word פתוח: נכתב רק styles.xml, עיצוב ישיר וסגנונות שאינם של הערכה נשארים,
// התצוגה הולכת אחרי הקובץ, ביטול ואיפוס מחזירים אותו כמו שהיה
const { zipSync, strToU8 } = await import('fflate')
const { undo } = await import('prosemirror-history')
const { zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { runCommand } = await import('ky/src/commands.js')
const { nowSet, mySets, useFonts } = await import('ky/src/commands/design.js')
const { wordCommandLimit } = await import('ky/src/commands/availability.js')
const { newDocDesign } = await import('ky/src/doc/newdocdesign.js')
const { STYLE_SETS } = await import('ky/src/doc/stylesets.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  A = 'http://schemas.openxmlformats.org/drawingml/2006/main',
  OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  PACKAGE = 'http://schemas.openxmlformats.org/package/2006/',
  TYPE = 'application/vnd.openxmlformats-officedocument.'
const p = (style, text, props = '') =>
  `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}<w:bidi/></w:pPr><w:r><w:rPr>${props}<w:rtl/></w:rPr><w:t>${text}</w:t></w:r></w:p>`
const style = (id, name, inner, attrs = '') =>
  `<w:style w:type="paragraph"${attrs} w:styleId="${id}"><w:name w:val="${name}"/>${inner}</w:style>`
const arial = '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="SimSun" w:cs="Arial"/>',
  size = n => `<w:sz w:val="${n}"/><w:szCs w:val="${n}"/>`
const STYLES =
  `<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr>${arial}${size(20)}<w:lang w:bidi="he-IL"/></w:rPr></w:rPrDefault></w:docDefaults>` +
  style(
    'a',
    'Normal',
    `<w:pPr><w:widowControl w:val="0"/><w:bidi/><w:spacing w:after="200"/><w:jc w:val="both"/></w:pPr><w:rPr>${arial}${size(24)}</w:rPr>`,
    ' w:default="1"'
  ) +
  style(
    'h1',
    'heading 1',
    `<w:basedOn w:val="a"/><w:next w:val="a"/><w:link w:val="h1c"/><w:pPr><w:keepNext/><w:numPr><w:numId w:val="0"/></w:numPr><w:pBdr><w:top w:val="single" w:sz="4" w:space="1" w:color="FF0000"/></w:pBdr><w:spacing w:before="480"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:smallCaps/><w:color w:val="FF0000"/><w:kern w:val="32"/>${size(40)}</w:rPr>`
  ) +
  `<w:style w:type="character" w:customStyle="1" w:styleId="h1c"><w:name w:val="כותרת 1 תו"/><w:link w:val="h1"/><w:rPr><w:color w:val="FF0000"/></w:rPr></w:style>` +
  style('h6', 'heading 6', '<w:basedOn w:val="a"/><w:pPr><w:outlineLvl w:val="5"/></w:pPr>') +
  style(
    'q',
    'Quote',
    '<w:basedOn w:val="a"/><w:pPr><w:ind w:left="864" w:right="864"/><w:jc w:val="center"/></w:pPr>'
  ) +
  style('fn', 'footnote text', `<w:basedOn w:val="a"/><w:rPr>${size(20)}</w:rPr>`) +
  style('own', 'שלי', `<w:basedOn w:val="a"/><w:pPr><w:ind w:left="720"/></w:pPr><w:rPr>${size(50)}</w:rPr>`) +
  '</w:styles>'
const BODY = [
  p('h1', 'כותרת ענן'),
  p('', 'שלג ברד רוח'),
  p('', 'גשם', '<w:rFonts w:ascii="David" w:hAnsi="David" w:cs="David"/>'),
  // כתוב ישירות, ובקובץ הוא כמו הסגנון
  p('', 'סופה ברק', `${arial}${size(24)}`),
  p('q', 'ערפל'),
  p('own', 'טל'),
  p('h6', 'כפור')
].join('')
const fonts = kind =>
  `<a:${kind}Font><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface="Arial"/></a:${kind}Font>`
const THEME = `<a:theme xmlns:a="${A}" name="Office"><a:themeElements><a:clrScheme name="Office"><a:accent1><a:srgbClr val="5B9BD5"/></a:accent1></a:clrScheme><a:fontScheme name="Office">${fonts('major')}${fonts('minor')}</a:fontScheme></a:themeElements></a:theme>`
const part = (name, type) => `<Override PartName="/word/${name}.xml" ContentType="${TYPE}${type}+xml"/>`
const build = styles =>
  zipSync({
    '[Content_Types].xml': strToU8(
      `<Types xmlns="${PACKAGE}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>${part('document', 'wordprocessingml.document.main')}${part('styles', 'wordprocessingml.styles')}${part('theme/theme1', 'theme')}</Types>`
    ),
    '_rels/.rels': strToU8(
      `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`
    ),
    'word/_rels/document.xml.rels': strToU8(
      `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${OFFICE}/theme" Target="theme/theme1.xml"/></Relationships>`
    ),
    'word/styles.xml': strToU8(styles),
    'word/theme/theme1.xml': strToU8(THEME),
    'word/document.xml': strToU8(
      `<w:document xmlns:w="${W}"><w:body>${BODY}<w:sectPr><w:pgSz w:w="9638" w:h="13606"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`
    )
  })
const open = async bytes => {
  await F.openFile(new File([bytes], 'ערכה.docx'))
  await wait(300)
}
const save = async () => (await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg)).bytes
const partsOf = async bytes => {
  const read = zipParts(bytes.slice().buffer),
    out = {}
  for (const name of read.names()) out[name] = new TextDecoder().decode(await read(name, true))
  return out
}
const run = async id => {
  runCommand(id)
  await wait(400)
}
const toast = () => [...document.querySelectorAll('.toast')].at(-1)?.textContent || ''
const seen = () =>
  Object.fromEntries(
    Object.values(app.meta.styles.para)
      .filter(st => st.word)
      .map(st => [
        st.word,
        [st.font, st.size, !!st.bold, st.color || '', st.align, st.lh, st.spaceBefore, st.spaceAfter, st.bg || ''].join(
          ' '
        )
      ])
  )
const styleOf = (xml, id) => new RegExp(`<w:style\\b[^>]*w:styleId="${id}"[\\s\\S]*?</w:style>`).exec(xml)[0]
const out = {}

/** הגופן והגודל שמוצגים לטקסט */
const shownAs = text => {
  const walk = document.createTreeWalker(document.querySelector('.ProseMirror'), NodeFilter.SHOW_TEXT)
  while (walk.nextNode())
    if (walk.currentNode.data.includes(text)) {
      const css = getComputedStyle(walk.currentNode.parentElement)
      return css.fontFamily.split(',')[0] + ' ' + Math.round(parseFloat(css.fontSize) * 0.75 * 10) / 10
    }
}
const texts = () => ['שלג', 'גשם', 'סופה'].map(shownAs)

document.querySelector('.rtab[data-tab=design]').click()
await open(build(STYLES))
const first = await partsOf(await save()),
  changed = async () => {
    const now = await partsOf(await save())
    return Object.keys({ ...first, ...now }).filter(name => now[name] !== first[name])
  }
out.limits = ['style_set_office', 'style_set_save', 'style_set_reset', 'design_default'].map(id =>
  wordCommandLimit(id, app)
)
out.before = seen()
out.textBefore = texts()

// ---- החלה ----
await run('style_set_shaded')
out.toast = toast()
out.parts = await changed()
const shaded = (await partsOf(await save()))['word/styles.xml']
out.defaults = /<w:docDefaults>[\s\S]*<\/w:docDefaults>/.exec(shaded)[0]
out.styles = Object.fromEntries(['a', 'h1', 'h1c', 'h6', 'q', 'fn'].map(id => [id, styleOf(shaded, id)]))
out.ownKept = styleOf(shaded, 'own') === styleOf(STYLES, 'own')
out.valid = !new DOMParser().parseFromString(shaded, 'application/xml').querySelector('parsererror')
out.after = seen()
out.textAfter = texts()
out.now = nowSet()
out.pressed = ['classic', 'shaded'].map(id =>
  document.querySelector(`.ribbon .dset-card[data-set=${id}]`)?.getAttribute('aria-pressed')
)

// ---- צבעים, גופנים וריווח אחרי הערכה ----
await run('theme_color_wine')
useFonts('David Libre', 'Noto Rashi Hebrew')
await wait(400)
await run('doc_spacing_double')
const mixed = (await partsOf(await save()))['word/styles.xml']
out.mixed = [/<w:docDefaults>[\s\S]*<\/w:docDefaults>/.exec(mixed)[0], styleOf(mixed, 'h1')]
out.mixedSeen = seen()
out.mixedText = texts()
const mixedFile = await save()
// ערכה אחרת מחליפה את הריווח שנבחר
await run('style_set_compact')
out.again = [nowSet(), !!app.meta.word.look.spacing, seen().a]

// ---- עריכה בטקסט שהעיצוב שלו כתוב בו: נשאר העיצוב שבקובץ ----
const atText = text => {
  let at = -1
  app.view.state.doc.descendants((n, pos) => {
    if (n.isText && n.text.includes(text)) at = pos + n.text.indexOf(text)
  })
  return at
}
app.view.dispatch(app.view.state.tr.insertText('ים ', atText('ברק')))
out.typed = (await partsOf(await save()))['word/document.xml'].match(/<w:p>(?:(?!<\/w:p>).)*סופה.*?<\/w:p>/)[0]
undo(app.view.state, app.view.dispatch)

// ---- ביטול ואיפוס ----
for (let i = 0; i < 5; i++) undo(app.view.state, app.view.dispatch)
out.undoneText = texts()
out.undone = [await changed(), JSON.stringify(seen()) === JSON.stringify(out.before), nowSet()]
await run('style_set_torani')
await run('theme_color_wine')
await run('style_set_reset')
out.reset = [toast(), await changed(), JSON.stringify(seen()) === JSON.stringify(out.before), nowSet()]

// ---- סגנון שנערך ברושם נשאר שלו ----
const head = Object.values(app.meta.styles.para).find(st => st.word === 'h1')
Object.assign(head, { size: 31, wordDirty: true })
await run('style_set_office')
const edited = styleOf((await partsOf(await save()))['word/styles.xml'], 'h1')
out.edited = [head.size, head.font, /w:szCs w:val="(\d+)"/.exec(edited)[1], /w:cs="([^"]*)"/.exec(edited)[1]]

// ---- הקובץ שנשמר נפתח באותו מראה ----
await open(mixedFile)
out.reopened = [JSON.stringify(seen()) === JSON.stringify(out.mixedSeen), texts().join() === out.mixedText.join()]

// ---- שמירת ערכה מהמסמך, והחלתה ----
await open(build(STYLES))
const answer = async (pick, value) => {
  const dlg = [...document.querySelectorAll('.dlg')].at(-1)
  if (value) dlg.querySelector('input').value = value
  ;[...dlg.querySelectorAll('button')].find(b => b.textContent === pick).click()
  await wait(300)
}
await run('style_set_save')
await answer('אישור', 'הערכה שלי')
const mine = mySets().at(-1)
out.saved = Object.fromEntries(
  Object.entries(mine.look).filter(
    ([path, v]) => v !== null && /^(para\.(body|source|note)|heading\.[12])\./.test(path)
  )
)

// ---- ברירת מחדל למסמך חדש ----
await run('design_default')
out.dialog = [...document.querySelectorAll('.dlg .nd-choice small, .dlg .nd-body .hint')].map(x => x.textContent)
await answer('קביעה')
const { styles, page, headers } = newDocDesign()
out.design = [
  ...[styles.para.body.font, styles.para.body.size, styles.heading[1].size, styles.heading[1].color],
  ...[Object.values(styles.para).some(st => st.word), page.w, page.h, page.top, headers === undefined]
]
userPrefs.prefs.newDocDesign = null
userPrefs.prefs.styleSets = []

// ---- בלי סגנונות רגילים וברירות מחדל ----
await open(build(`<w:styles xmlns:w="${W}">${style('x', 'X', '')}</w:styles>`))
await run('style_set_' + STYLE_SETS[0].id)
out.bare = (await partsOf(await save()))['word/styles.xml']
return out
