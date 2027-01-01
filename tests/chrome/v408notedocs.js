// מסמכי הבדיקה המשותפים (tests/shared) במסמך Word פתוח, מול note-docs.json: הטקסט והמערכות נקראים, שמירה בלי עריכה לא משנה
// אף חלק, ואחרי עריכה בגוף ובהערה נשארים סגנון ההערה, סגנון הציון והצבע שלו, ההערה הפנימית ורשומת העימוד
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { wordFacts } = await import('ky/src/word/wordlayout/notestyles.js')
const { docs } = window.NOTEDOCS.expected
const wait = ms => new Promise(r => setTimeout(r, ms))
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const kids = (el, name) => [...(el?.children || [])].filter(c => c.localName === name)
const val = (el, ...way) => way.reduce((e, name) => kids(e, name)[0], el)?.getAttributeNS(W, 'val') || null
const partsOf = async bytes => {
  const read = zipParts(bytes.slice().buffer),
    all = {}
  for (const name of read.names()) all[name] = new TextDecoder().decode(await read(name, true))
  return all
}
const parse = xml => new DOMParser().parseFromString(xml, 'application/xml').documentElement

/** מה שכתוב בקובץ, באותו מבנה של הרשימה הצפויה */
function readFile(parts) {
  const styles = new Map(kids(parse(parts['word/styles.xml']), 'style').map(s => [s.getAttributeNS(W, 'styleId'), s])),
    nameOf = id => val(styles.get(id), 'name'),
    sources = { footnote: parse(parts['word/footnotes.xml']), endnote: parse(parts['word/endnotes.xml']) }
  const notes = [...parse(parts['word/document.xml']).getElementsByTagNameNS(W, 'r')].flatMap(r => {
    const ref = kids(r, 'footnoteReference')[0] || kids(r, 'endnoteReference')[0]
    if (!ref) return []
    const kind = ref.localName.replace('Reference', ''),
      id = ref.getAttributeNS(W, 'id'),
      paras = kids(
        kids(sources[kind], kind).find(n => n.getAttributeNS(W, 'id') === id),
        'p'
      ),
      style = val(r, 'rPr', 'rStyle'),
      runs = paras.map(p => kids(p, 'r')),
      textOf = list =>
        list
          .map(x => kids(x, 't').map(t => t.textContent))
          .flat()
          .join('')
    const inner = runs.flat().filter(x => nameOf(val(x, 'rPr', 'rStyle'))?.startsWith('רושם בתוך הערה – '))
    return [
      {
        kind,
        id: +id,
        style: nameOf(val(paras[0], 'pPr', 'pStyle')),
        refStyle: nameOf(style),
        refColor: val(r, 'rPr', 'color') || val(styles.get(style), 'rPr', 'color'),
        paragraphs: runs.map(list => textOf(list).trim()),
        inner: inner.map(x => ({ style: nameOf(val(x, 'rPr', 'rStyle')), text: textOf([x]) }))
      }
    ]
  })
  const item = Object.keys(parts).find(n => /^customXml\/item\d+\.xml$/.test(n))
  return { notes, layoutRecord: item ? parse(parts[item]).textContent : null }
}
/** מה שהקובץ צריך להכיל. המערכת היא פירוש של הסגנון, ונבדקת לחוד */
const wanted = d => ({
  notes: d.notes.map(({ system, ...n }) => ({ ...n, inner: n.inner.map(({ style, text }) => ({ style, text })) })),
  layoutRecord: d.layoutRecord
})
const same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b))
const sorted = x =>
  Array.isArray(x)
    ? x.map(sorted)
    : x && typeof x === 'object'
      ? Object.fromEntries(
          Object.keys(x)
            .sort()
            .map(k => [k, sorted(x[k])])
        )
      : x

const out = {}
for (const [name, want] of Object.entries(docs)) {
  const bytes = Uint8Array.from(atob(window.NOTEDOCS.files[name]), c => c.charCodeAt(0)),
    before = await partsOf(bytes),
    o = (out[name] = { file: same(readFile(before), wanted(want)) })
  await F.openFile(new File([bytes], name))
  await wait(800)
  const v = app.view,
    save = async () => partsOf((await writeWordDocx(v.state.doc, app.meta, app.tab.wordPkg)).bytes)
  o.word = !!app.meta.word
  const body = [],
    notes = []
  v.state.doc.descendants((n, pos) => {
    if (n.type.name === 'note') notes.push({ n, pos })
    if (!n.isTextblock) return true
    let text = ''
    n.forEach((c, at) => {
      if (c.isText) text += c.text
      if (c.type.name === 'note') notes.push({ n: c, pos: pos + 1 + at })
    })
    if (n.type.name !== 'note') body.push(text)
    return false
  })
  o.body = same(body, want.body)
  // מעבר פסקה בהערה הוא צומת, ולכן משווים בלי רווחים
  const bare = s => s.replace(/\s/g, '')
  o.notes = same(
    notes.map(x => bare(x.n.textContent)),
    want.notes.map(n => bare(n.paragraphs.join('')))
  )
  const facts = await wordFacts(app.tab.wordPkg)
  o.systems = notes.map((x, i) =>
    want.notes[i].system ? (facts.styles.get(x.n.attrs.id) || 'הערות שוליים') === want.notes[i].system : 'הערת סיום'
  )
  const plain = await save()
  o.changedParts = [...new Set([...Object.keys(before), ...Object.keys(plain)])].filter(k => before[k] !== plain[k])

  // עריכה: מילה בראש הגוף, ומילה בסוף ההערה הראשונה
  const first = notes[0]
  v.dispatch(v.state.tr.insertText(' קשת', first.pos + first.n.nodeSize - 1))
  v.dispatch(v.state.tr.insertText('ענן ', 1))
  const expected = wanted(want),
    edited = await save()
  expected.notes[0].paragraphs[expected.notes[0].paragraphs.length - 1] += ' קשת'
  const got = readFile(edited)
  o.edited = same(got, expected)
  if (!o.edited) o.diff = got.notes.filter((n, i) => !same(n, expected.notes[i]))
  o.stylesKept = edited['word/styles.xml'] === before['word/styles.xml']
}
return out
