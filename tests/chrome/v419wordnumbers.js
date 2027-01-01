// המספור של Word: רשימה שמתחילה מחדש, מופעים שונים של אותה הגדרה, רמות, ורשימה שעוברת דרך טבלה. התוויות לפי מה שנמדד ב־Word,
// בפתיחה כמסמך Word וגם בהמרה לחיבור של רושם
const { zipSync, strToU8 } = await import('fflate')
const { wordCounter } = await import('ky/src/doc/wordcount.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { wordMeta, labelDoc } = await import('ky/src/word/wordmode.js')
const { listLabels } = await import('ky/src/doc/listlabels.js')

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
const lvl = (l, text, { start = 1, fmt = 'decimal', after } = {}) =>
  `<w:lvl w:ilvl="${l}"><w:start w:val="${start}"/><w:numFmt w:val="${fmt}"/>${after == null ? '' : `<w:lvlRestart w:val="${after}"/>`}<w:lvlText w:val="${text}"/><w:pPr><w:ind w:left="${720 * (l + 1)}" w:hanging="360"/></w:pPr></w:lvl>`
const LEGAL = [lvl(0, '%1.'), lvl(1, '%1.%2.'), lvl(2, '%1.%2.%3.')]
const abstract = (...levels) =>
  `<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="multilevel"/>${levels.join('')}</w:abstractNum>`
const starts = o =>
  Object.entries(o)
    .map(([l, n]) => `<w:lvlOverride w:ilvl="${l}"><w:startOverride w:val="${n}"/></w:lvlOverride>`)
    .join('')
const num = (id, inside = '') => `<w:num w:numId="${id}"><w:abstractNumId w:val="1"/>${inside}</w:num>`
const item = ([id, l]) =>
  `<w:p><w:pPr><w:numPr><w:ilvl w:val="${l}"/><w:numId w:val="${id}"/></w:numPr></w:pPr><w:r><w:t>ענן</w:t></w:r></w:p>`
const table = (...items) =>
  `<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/></w:tblGrid><w:tr>${items
    .map(i => `<w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr>${item(i)}</w:tc>`)
    .join('')}</w:tr></w:tbl>`
const rel = (id, type, target) =>
  `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`
const RELS = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
  MAIN = 'application/vnd.openxmlformats-officedocument.wordprocessingml.'
const file = (numbering, body) =>
  zipSync({
    '[Content_Types].xml': strToU8(
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${MAIN}document.main+xml"/><Override PartName="/word/numbering.xml" ContentType="${MAIN}numbering+xml"/><Override PartName="/word/styles.xml" ContentType="${MAIN}styles+xml"/></Types>`
    ),
    '_rels/.rels': strToU8(`${RELS}${rel('rId1', 'officeDocument', 'word/document.xml')}</Relationships>`),
    'word/_rels/document.xml.rels': strToU8(
      `${RELS}${rel('rId1', 'numbering', 'numbering.xml')}${rel('rId2', 'styles', 'styles.xml')}</Relationships>`
    ),
    'word/styles.xml': strToU8(
      `<w:styles ${NS}><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`
    ),
    'word/numbering.xml': strToU8(`<w:numbering ${NS}>${numbering}</w:numbering>`),
    'word/document.xml': strToU8(
      `<w:document ${NS}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`
    )
  }).slice().buffer

const LETTERS = (start = 3) =>
  `<w:lvlOverride w:ilvl="0">${lvl(0, '%1.', { fmt: 'upperLetter', start })}</w:lvlOverride>`
const inner = l => `<w:lvlOverride w:ilvl="1">${lvl(1, '%2)', l)}</w:lvlOverride>`
const TWO = [lvl(0, '%1.'), lvl(1, '%2)', { fmt: 'upperLetter', start: 5 })]
const text = (...items) => items.map(item).join('')
const WORD = {
  'רשימה שמתחילה מחדש': [
    [abstract(...LEGAL) + num(1) + num(2, starts({ 0: 1 })), text([1, 0], [1, 0], [1, 0], [2, 0], [2, 0])],
    '1. 2. 3. 1. 2.'
  ],
  'התחלה מ־5, וחזרה למופע הראשון': [
    [abstract(...LEGAL) + num(1) + num(2, starts({ 0: 5 })), text([1, 0], [1, 0], [2, 0], [2, 0], [1, 0], [2, 0])],
    '1. 2. 5. 6. 7. 8.'
  ],
  'התחלה לכל הרמות חלה רק על הרמה של הפסקה': [
    [
      abstract(...LEGAL) + num(1) + num(2, starts({ 0: 1, 1: 1, 2: 1 })),
      text([1, 0], [1, 0], [1, 1], [2, 2], [2, 2], [1, 0], [1, 1])
    ],
    '1. 2. 2.1. 2.1.1. 2.1.2. 3. 3.1.'
  ],
  'רמה פנימית עם התחלה משלה מתאפסת פעמיים': [
    [abstract(...TWO) + num(1) + num(2, starts({ 1: 7 })), text([2, 0], [2, 1], [2, 1], [2, 0], [2, 1])],
    '1. G) H) 2. G)'
  ],
  'רמה שהמופע מגדיר בעצמו': [
    [abstract(lvl(0, '%1.', { start: 5 })) + num(1) + num(2, LETTERS()), text([1, 0], [2, 0], [2, 0], [1, 0], [2, 0])],
    '5. F. G. 8. I.'
  ],
  'רמה פנימית שהמופע מגדיר בעצמו': [
    [
      abstract(...TWO) + num(1) + num(2, inner({ fmt: 'upperLetter', start: 3 })),
      text([1, 0], [2, 1], [2, 1], [1, 0], [2, 1], [2, 0], [2, 1])
    ],
    '1. E) F) 2. E) 3. C)'
  ],
  'פריט פנימי לפני החיצוני': [[abstract(...LEGAL) + num(1), text([1, 1], [1, 1], [1, 0], [1, 1])], '1.1. 1.2. 2. 2.1.'],
  'רמה שמתאפסת רק אחרי הראשונה': [
    [
      abstract(lvl(0, '%1.'), lvl(1, '%1.%2.', { after: 0 }), lvl(2, '(%3)', { after: 1 })) + num(1),
      text([1, 0], [1, 1], [1, 2], [1, 1], [1, 2], [1, 0], [1, 1], [1, 2])
    ],
    '1. 1.1. (1) 1.2. (2) 2. 2.3. (1)'
  ],
  'טבלה בין שני חלקי רשימה': [
    [
      abstract(...LEGAL) + num(1) + num(2, starts({ 0: 1 })),
      text([1, 0], [1, 0]) + table([1, 0], [1, 1]) + text([1, 0]) + table([2, 0], [2, 0]) + text([2, 0], [2, 1])
    ],
    '1. 2. 3. 3.1. 4. 1. 2. 3. 3.1.'
  ]
}

const asWord = async buffer => {
  const read = await readDocx(buffer, { word: true }),
    out = []
  labelDoc(read.doc, wordMeta('בדיקה', read)).descendants(n => {
    if (n.isTextblock && n.attrs.wl) out.push(n.attrs.wl.split('|')[1])
  })
  return out.join(' ')
}
const converted = async buffer => {
  const { doc } = await readDocx(buffer),
    labels = new Map(listLabels(doc).map(i => [i.pos + 1, i.label])),
    out = []
  doc.descendants((n, pos) => {
    if (n.isTextblock && n.textContent) out.push(n.attrs.li?.label || labels.get(pos) || '?')
  })
  return out.join(' ')
}
const out = {}
for (const [name, [[numbering, body], want]] of Object.entries(WORD)) {
  const got = { word: await asWord(file(numbering, body)), converted: await converted(file(numbering, body)) }
  out[name] = Object.fromEntries(Object.entries(got).map(([k, v]) => [k, v === want ? 'כמו ב־Word' : v + ' ≠ ' + want]))
}
const count = wordCounter(),
  plain = { list: 'a', level: () => ({ start: 0 }), start: () => undefined }
out.zero = [0, 0, 1, 0].map(l => count('1', l, plain).slice(0, l + 1))
return out
