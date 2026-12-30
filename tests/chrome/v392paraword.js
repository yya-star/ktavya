// עיצוב פסקה בקובץ Word שנפתח לעריכה: ריווח 1.5 הוא 1.5 גם כאן וגם ב־Word, וגבולות לכל צד, תחנות ו"שורות יחד" נכתבים
// חזרה. מה שלא נגעו בו נשאר בדיוק כמו בקובץ, גם בטיוטה שנשמרה לפני שהיו גבולות לכל צד. ההמרה לחיבור שומרת על המראה
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { convertWord } = await import('ky/src/io/fileops/open.js')
const { runCommand, commands } = await import('ky/src/commands.js')
const { wordCommandLimit } = await import('ky/src/commands/availability.js')
const { docState } = await import('ky/src/ctx/doc.js')
const { zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx, WORD_OFF } = await import('ky/src/word/wordmode.js')
const { zipSync, strToU8 } = await import('fflate')
const { TextSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))

// מסמך קטן: הגוף של קובץ הבדיקה מוחלף בפסקאות שלנו
const part = zipParts(Uint8Array.from(atob(window.FIXW['wordstyles.docx']), c => c.charCodeAt(0)).buffer),
  files = {}
for (const name of part.names()) files[name] = await part(name, true)
const BORDERS =
  '<w:pBdr><w:top w:val="wave" w:sz="12" w:space="3" w:color="C00000"/><w:right w:val="dotDash" w:sz="8" w:space="4" w:color="auto"/></w:pBdr>'
const TABS = '<w:tabs><w:tab w:val="center" w:pos="2835"/><w:tab w:val="decimal" w:leader="dot" w:pos="5103"/></w:tabs>'
const LINES = {
  half: '<w:spacing w:line="360" w:lineRule="auto"/>',
  exact: '<w:spacing w:line="400" w:lineRule="exact"/>',
  least: '<w:spacing w:line="500" w:lineRule="atLeast"/>',
  plain: '',
  borders: BORDERS,
  tabs: TABS,
  keep: '<w:keepNext/><w:keepLines/><w:pageBreakBefore/>',
  last: ''
}
const names = Object.keys(LINES)
const paras = names.map(
  k =>
    `<w:p><w:pPr><w:pStyle w:val="a"/>${LINES[k]}</w:pPr><w:r><w:rPr><w:rtl/></w:rPr>${k === 'tabs' ? '<w:t>א</w:t><w:tab/><w:t>אמצע</w:t><w:tab/><w:t>12.5</w:t>' : `<w:t>פסקה ${k}</w:t>`}</w:r></w:p>`
)
const documentXml = new TextDecoder().decode(files['word/document.xml'])
files['word/document.xml'] = strToU8(
  documentXml.replace(/<w:body>.*?(<w:sectPr>)/s, (_, sect) => '<w:body>' + paras.join('') + sect)
)
const open = async (bytes, name) => {
  await F.openFile(new File([bytes], name))
  await wait(1500)
}
await open(zipSync(files), 'para.docx')
const v = () => app.view,
  o = { word: !!app.meta.word }
const block = k => v().state.doc.child(names.indexOf(k))
const start = k => {
  let at = 0
  for (let i = 0; i < names.indexOf(k); i++) at += v().state.doc.child(i).nodeSize
  return at
}
const select = k => v().dispatch(v().state.tr.setSelection(TextSelection.create(v().state.doc, start(k) + 2)))
const lines = k => {
  const c = getComputedStyle(v().nodeDOM(start(k)))
  return Math.round((parseFloat(c.lineHeight) / parseFloat(c.fontSize)) * 100) / 100
}
const read = k => {
  const { lineHeight, lineExact, lineMin, edges, tabs, keepNext, keepTogether, breakBefore } = block(k).attrs
  return Object.fromEntries(
    Object.entries({ lineHeight, lineExact, lineMin, edges, tabs, keepNext, keepTogether, breakBefore }).filter(
      ([, x]) => x != null
    )
  )
}
const save = async () => {
  const { bytes, report } = await writeWordDocx(v().state.doc, app.meta, app.tab.wordPkg)
  const data = new Uint8Array(bytes),
    xml = new TextDecoder().decode(await zipParts(data.slice().buffer)('word/document.xml', true)),
    props = Object.fromEntries(names.map((k, i) => [k, xml.match(/<w:p[ >].*?<\/w:p>/gs)[i]]))
  return { data, xml, report, props }
}

// ---- קריאה ומראה ----
o.read = Object.fromEntries(names.map(k => [k, read(k)]))
o.shown = [lines('half'), lines('plain')]
select('half')
o.active = ['ls_1', 'ls_1_5', 'ls_2'].filter(id => commands.get(id).active(v().state))
o.gap = app.meta.settings.tabStop
o.off = ['pl_keep', 'pl_break', 'borders_dialog', 'tabs_dialog', 'ls_1_5'].filter(id => WORD_OFF.has(id))
o.limits = ['pl_keep', 'para_border_right', 'move_down'].map(id => wordCommandLimit(id, docState) || null)

// ---- שמירה בלי שינוי ----
const same = await save()
o.same = names.every((k, i) => same.props[k] === paras[i])

// ---- שינוי: רק הפסקאות שהשתנו נכתבות מחדש ----
select('plain')
runCommand('ls_1_5')
o.chosen = [read('plain'), lines('plain')]
select('exact')
runCommand('ls_2')
select('borders')
runCommand('para_border_bottom')
select('last')
runCommand('para_border_left')
await runCommand('pl_keep')
await wait(200)
await runCommand('pl_break')
await wait(200)
select('least')
runCommand('tabs_dialog')
await wait(400)
const dlg = document.querySelector('.dlg.para-tabs')
o.gapLocked = [...dlg.querySelectorAll('input[type=number]')].at(-1).disabled
dlg.querySelector('input[type=number]').value = '5'
dlg.querySelector('input[value=decimal]').click()
dlg.querySelector('.dlg-foot .pri').click()
await wait(100)
const changed = await save()
const line = k => /<w:spacing[^>]*>/.exec(changed.props[k])?.[0]
o.lines = { plain: line('plain'), exact: line('exact'), least: line('least') }
o.borders = [
  /<w:pBdr>.*<\/w:pBdr>/.exec(changed.props.borders)?.[0],
  /<w:pBdr>.*<\/w:pBdr>/.exec(changed.props.last)?.[0]
]
o.tabs = /<w:tabs>.*<\/w:tabs>/.exec(changed.props.least)?.[0]
o.keep = ['keepLines', 'pageBreakBefore'].map(k => changed.props.last.includes(`<w:${k}/>`))
o.kept = names.filter((k, i) => changed.props[k] === paras[i])

// ---- פתיחה מחדש ----
const now = names.map(k => JSON.stringify(read(k)))
await open(changed.data, 'again.docx')
o.again = names.filter((k, i) => JSON.stringify(read(k)) !== now[i])
o.againShown = [lines('half'), lines('plain')]

// ---- תמונת מצב של פסקה מטיוטה ישנה, בלי המאפיין החדש ----
const { paragraphSnapshot, patchParagraph } = await import('ky/src/word/wordmode/paragraphPatch.js')
const snapshot = paragraphSnapshot(block('half'))
o.snapshot = snapshot.direct.length
snapshot.direct.pop()
o.oldDraft = patchParagraph(block('half'), [0, '', 0, snapshot], '', '', null)

// ---- המרה לחיבור: אותו גובה שורה ----
await convertWord(app.tab)
await wait(1200)
o.converted = [!!app.meta.word, read('half').lineHeight, lines('half')]
select('half')
o.convertedActive = commands.get('ls_1_5').active(v().state)
return o
