// תווים כלליים: אותה תוצאה כמו ב־Word 16. כל שורה: טקסט, חיפוש, החלפה, ומה ש־Word החזיר ("|" – מעבר פסקה)
const { schema } = await import('ky/src/doc/schema.js')
const { EditorState } = await import('prosemirror-state')
const { search } = await import('ky/src/ui/shell/findMatches.js')
const { replaceHit } = await import('ky/src/ui/shell/findreplace.js')
const { patternProblem } = await import('ky/src/ui/shell/findwords.js')
const WORD = [
  ['12345 7', '[0-9]@', 'X', 'XXXXX X'],
  ['12345 7', '<[0-9]@>', 'X', 'X X'],
  ['12345 7', '[0-9]{2,}', 'X', 'X 7'],
  ['12345 7', '[0-9]{2,3}', 'X', 'XX 7'],
  ['אבג דהו', 'ב*ה', 'X', 'אXו'],
  ['אב|גד', 'ב*ג', 'X', 'אXד'],
  ['אב|גד', 'ב?ג', 'X', 'אXד'],
  ['אב אב', 'א*', 'X', 'Xב Xב'],
  ['שלום רש"י אמר', '<[א-ת]@>', 'X', 'X X"X X'],
  ['בית-כנסת גדול', '<[א-ת]@>', 'X', 'X-X X'],
  ['abc ABC', '[a-c]{1,}', 'X', 'X ABC'],
  ['a-b', '[a\\-]', 'X', 'XXb'],
  ['a]b', '[\\]]', 'X', 'aXb'],
  ['a?b', 'a\\?b', 'X', 'X'],
  ['א\tב', '^t', 'X', 'אXב'],
  ['א\tב', '^9', 'X', 'אXב'],
  ['אאא', 'א{2}', 'X', 'Xא'],
  ['foo bar', '<b', 'X', 'foo Xar'],
  ['foo bar', 'o>', 'X', 'foX bar'],
  ['אב גד', '[!^13 ]@>', 'X', 'X X'],
  ['a^b', '^^', 'X', 'aXb'],
  ['שלום', 'ל{1}ו', 'X', 'שXם'],
  ['aXbXc', 'X(*)X', '\\1', 'abc'],
  ['abab', '(ab)@', 'X', 'X'],
  ['abab', '(ab){2}', 'X', 'X'],
  ['ab12', '([a-z]{1,})([0-9]{1,})', '\\2^t\\1', '12\tab'],
  ['_a_ b', '<a>', 'X', '_X_ b'],
  ['א   ב  ג', ' {2,}', ' ', 'א ב ג'],
  ['א|||ב', '^13{2,}', '^p', 'א|ב'],
  ['שלום  , עולם .', ' @([.,:;])', '\\1', 'שלום, עולם.'],
  ['אמר אמר לו', '(<[א-ת]@) \\1>', '\\1', 'אמר לו'],
  ['לו לומר', '(<[א-ת]@) \\1>', '\\1', 'לו לומר'],
  ['טקסט (הערה) סוף', '\\(([!\\)]@)\\)', '[\\1]', 'טקסט [הערה] סוף'],
  ['עמוד 25 כאן', '(<[א-ת]@) ([0-9]@)>', '\\2 \\1', '25 עמוד כאן'],
  ['2026-12-30', '([0-9]{4})-([0-9]{1,2})-([0-9]{1,2})', '\\3/\\2/\\1', '30/12/2026'],
  ['10-20', '([0-9])-([0-9])', '\\1^=\\2', '10–20'],
  ['1. אב|12. גד', '^13[0-9]{1,}. ', '^p', '1. אב|גד'],
  ['א (ב ג) ד', ' \\([!\\)]@\\)', '', 'א ד'],
  ['סעיף 12', '[0-9]{1,}', '<^&>', 'סעיף <12>'],
  ['א  |ב', ' {1,}^13', '^p', 'א|ב'],
  // כל הקודים יחד. ל־Word יש תווים פנימיים משלו למקף הקשיח ולאופציונלי; כאן – תווי היוניקוד שלהם
  ['aXb', 'X', '^%^v^+^=^s^~^-^t^^', 'a§¶—–\u00a0\u2011\u00ad\t^b']
]
const o = { full: true, wild: true, nikud: true, notes: true }
const N = schema.nodes
const doc = t =>
  N.doc.create(
    null,
    t.split('|').map(x => N.paragraph.create(null, x ? schema.text(x) : null))
  )
const read = d => {
  const out = []
  d.forEach(n => out.push(n.textContent))
  return out.join('|')
}
const wrong = []
for (const [text, q, rv, want] of WORD) {
  const tr = EditorState.create({ doc: doc(text) }).tr
  for (const h of search(tr.doc, q, o).reverse()) replaceHit(tr, h, rv, { wild: true })
  tr.doc.check()
  const got = read(tr.doc)
  if (got !== want) wrong.push({ text, q, rv, want, got })
}
const problem = q => patternProblem(q, o)
return {
  cases: WORD.length,
  wrong,
  problems: ['[א', '(א', 'א)', '{2}', 'א{3,2}', '[ת-א]', '\\1', '@', 'א\\', '^q'].map(q => q + ' · ' + problem(q)),
  fine: ['א{2;}', '[-א]', '[א-]', '(א)\\1'].map(problem)
}
