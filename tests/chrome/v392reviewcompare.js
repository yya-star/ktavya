// השוואה למסמך Word ולקובץ בלי מזהים משותפים: קטעים מותאמים לפי הטקסט, ורק מה שהשתנה מופיע; מעבר מהדוח לקטע
const { docState } = await import('ky/src/ctx/doc.js')
const { runCommand } = await import('ky/src/commands.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const ST = await import('ky/src/io/storage.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { matchBlocks } = await import('ky/src/doc/matchblocks.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const u = s => ({ text: s, note: s[0] === '#' })
const match = (a, b) =>
  matchBlocks(a.map(u), b.map(u))
    .map(x => x.join('-'))
    .join(' ')
o.match = [
  match(['א ב ג', 'ד ה ו', 'ז ח ט'], ['א ב ג', 'חדש לגמרי', 'ד ה ו י', 'ז ח ט']),
  match(['אחד שניים שלושה', 'ארבע חמש שש'], ['ארבע חמש שש שבע']),
  match(['א ב ג', '#א ב ג'], ['#א ב ג', 'א ב ג']),
  match([], ['א']),
  match(['חוזר', 'חוזר', 'אחר לגמרי'], ['חוזר', 'אחר לגמרי'])
]
{
  // מסמך גדול: אלפי פסקאות, ואחת מהן נמחקה
  const many = Array.from({ length: 3000 }, (_, i) => 'פסקה מספר ' + i + ' ועוד מילים ' + (i % 7))
  const pairs = matchBlocks(many.map(u), many.filter((_, i) => i !== 1500).map(u))
  o.big = [pairs.length, pairs.at(-1)]
}
const NOTE = s => S.nodes.note.create({ id: newId(), sys: 's4' }, S.text(s))
const P = (s, ...kids) => S.nodes.paragraph.create({ id: newId() }, [S.text(s), ...kids])
const make = texts => S.nodes.doc.create(null, texts)
const before = make([
  P('פסקה ראשונה שלא השתנתה כלל'),
  P('פסקה שנייה שיש בה מילה אחת ישנה ועוד המשך', NOTE('הערה שלא השתנתה בכלל')),
  P('פסקה שתימחק מן החיבור לגמרי'),
  P('הסיום של הדברים נשאר')
])
const after = make([
  P('פסקה ראשונה שלא השתנתה כלל'),
  P('פסקה שנייה שיש בה מילה אחת חדשה ועוד המשך', NOTE('הערה שלא השתנתה בכלל')),
  P('הסיום של הדברים נשאר'),
  P('תוספת אחרונה בסוף')
])
const meta = PL.applyNewDocLayout(M.newDocMeta('השוואה'))
F.addTab(F.makeTab(after, meta))
await w(400)
const report = async file => {
  runCommand('compare')
  for (let i = 0; i < 60 && !document.querySelector('.rev-report'); i++) await w(50)
  const make = document.createElement.bind(document)
  document.createElement = (tag, ...rest) => {
    const e = make(tag, ...rest)
    if (tag === 'input')
      e.click = () => {
        const data = new DataTransfer()
        data.items.add(file)
        e.files = data.files
        e.dispatchEvent(new Event('change'))
      }
    return e
  }
  ;[...document.querySelectorAll('.dlg .btn')].find(b => b.textContent === 'השוואה לקובץ…').click()
  document.createElement = make
  for (let i = 0; i < 60 && !/נוספו/.test(document.querySelector('.dlg [role=status]').textContent); i++) await w(50)
  return [
    document.querySelector('.dlg [role=status]').textContent,
    ...[...document.querySelectorAll('.rev-report section')].map(s => [...s.children].map(x => x.innerHTML).join(' / '))
  ]
}
const close = async () => {
  ;[...document.querySelectorAll('.dlg-foot .btn')].at(-1).click()
  await w(80)
}
const docx = exportDOCX(before, meta, { modes: { s4: 'footnote' } }).blob
o.docx = await report(new File([docx], 'קודם.docx'))
await close()
// אותו חיבור: המזהים משותפים, וההשוואה כמו קודם – גם שינוי של עיצוב
const same = F.makeTab(after, M.newDocMeta('השוואה'))
docState.view.dispatch(docState.view.state.tr.addMark(1, 6, S.marks.bold.create()))
o.ids = (await report(new File([JSON.stringify(ST.serializeTab(same, same.state))], 'קודם.ktav'))).slice(1, 2)
await close()
await report(new File([docx], 'קודם.docx'))
document.querySelector('.rev-go').click()
await w(100)
o.jump = [!document.querySelector('.rev-report'), docState.view.state.selection.$from.parent.textContent.slice(0, 10)]
return o
