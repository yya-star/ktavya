// ייבוא קבצים עם קודים: מציאת הקודים וההצעה לכל אחד, ההמרה, קובץ טקסט בקידוד ישן, כמה קבצים, ההתאמה השמורה והחלון.
// פתיחה רגילה של קובץ משאירה את הקודים בטקסט
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { openFile } = await import('ky/src/io/fileops.js')
const { scanCodes, suggestActions, codesIn } = await import('ky/src/io/codes/scan.js')
const { convertCodes } = await import('ky/src/io/codes/convert.js')
const { importCodesDialog, importCodes } = await import('ky/src/ui/dialogs/importcodes.js')
const { decodeText } = await import('ky/src/io/fileops/foreign.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const P = (...c) =>
  S.nodes.paragraph.create(
    { id: 'p' + Math.random().toString(36).slice(2) },
    c.filter(Boolean).map(x => (typeof x === 'string' ? S.text(x) : x))
  )
const D = (...list) =>
  S.nodes.doc.create(
    null,
    list.map(x => (typeof x === 'string' ? P(x) : x))
  )
const styles = got => got.textStyles || got.meta.styles.wchars
// הפסקאות כטקסט קריא: [סגנון:טקסט], {הערה}
const show = got => {
  const out = []
  const inline = n => {
    let s = ''
    n.forEach(c => {
      if (c.type.name === 'note') return (s += '{' + c.attrs.sys + ' ' + inline(c) + '}')
      if (!c.isText) return (s += '/')
      const m = c.marks.map(x => (x.type.name === 'wchar' ? styles(got)[x.attrs.id].name : x.type.name)).join('+')
      s += m ? '[' + m + ':' + c.text + ']' : c.text
    })
    return s
  }
  got.doc.forEach(n => out.push((n.type.name === 'heading' ? 'h' + n.attrs.level + ' ' : '') + inline(n)))
  return out
}
const auto = (doc, opts) => {
  const codes = scanCodes([{ doc }]),
    map = suggestActions(codes),
    pairs = {}
  for (const c of codes) if (c.pair) pairs[c.pair] = c.code
  return { map, ...convertCodes({ doc }, map, { pairs, ...opts }) }
}

// ספר עם קודים בלי סימן לפניהם, כמו קובץ שהוכן לתוכנת עימוד
const book = D(
  '11הלכות הבקר11',
  '!2 א',
  '',
  '!3 א',
  '48דברי הראשון22 03ודברי השני04 <b>ודברי השלישי</b> 48וחוזר22.',
  '!3 ב',
  '48עוד מן הראשון22 03ומן השני, דף 12 בספר04',
  '11הלכות הערב11',
  '!2 ב',
  '!3 א',
  '48בתחילה2203ואחריו צמוד04',
  '!3 ב',
  '<b>רק השלישי</b> 48עם ~נוסח~ {חילוף} בתוכו22',
  '03שורה אחרונה04'
)
const got = auto(book)
o.map = got.map
o.book = show(got)
o.issues = got.issues
o.valid = (() => {
  try {
    got.doc.check()
    return true
  } catch (e) {
    return String(e)
  }
})()

// קודים של ‎@ בלי קוד סיום: כל קוד עד הבא אחריו או עד סוף הפסקה
o.at = show(auto(D('@01פתיחה @02המשך רגיל', '@01שנייה @02ועוד', '@01שלישית @02וסוף')))
// מספרים רגילים בספר אינם קודים
o.plain = scanCodes([
  { doc: D('בשנת 1850 נדפס, דף 12 ועמוד 34', 'בדף 12 וגם בדף 48', 'סך הכל 22 סימנים, ועוד 22 סעיפים', 'מחיר: 48 ש"ח') }
]).map(c => c.code)
// קוד בלי סיום ואות בלי פסקה נרשמים, והטקסט נשאר
const broken = auto(D('48א22', '48ב22', '48ג22', '48בלי סיום', 'פסקה רגילה', 'עוד22 אחת'))
o.broken = { text: show(broken), issues: broken.issues }
// קטע שנמשך לפסקה הבאה, הערה ומחיקה
o.manual = show(
  convertCodes(
    { doc: D('48ראשון', 'שני22 רגיל', 'מילה@1תוכן ההערה@2 והמשך', 'לפני @3נמחק@2 אחרי', '!3 ט') },
    { 48: 'style:מודגש', 22: 'end', '@1': 'note:s2', '@2': 'end', '@3': 'skip', '!3': 'label' },
    { pairs: { 22: '48' } }
  )
)
// <b> הוא הוראת הדגשה: גם כשהקטע מקבל סגנון עם שם הוא נשאר מודגש, אלא אם הסגנון עצמו מודגש; קוד אחר לא מדגיש
const named = bold =>
  show(
    convertCodes(
      { doc: D('<b>דברי השני</b> 48ראשון22 <b>ושוב</b> רגיל'), textStyles: { x: { name: 'שני', size: 12, bold } } },
      { '<b>': 'style:שני', '</b>': 'end', 48: 'style:ראשון', 22: 'end' },
      { pairs: { '</b>': '<b>', 22: '48' } }
    )
  )[0]
o.boldTag = [named(false), named(true)]
o.variantAt = codesIn('א ~ב~ {ג} ד').map(t => [t.code, t.a, t.z])
// העיצוב שבקובץ: נמחק, או נשאר
const font = S.marks.font.create({ family: 'David' }),
  dressed = D(P(S.text('48א22', [font, S.marks.bold.create()]), S.text(' ב', [font])), '48ג22', '48ד22')
o.clean = [show(auto(dressed))[0], show(auto(dressed, { clean: false }))[0]]
// הקידודים של קובץ טקסט
const enc = s => new Uint8Array([...s].map(c => (c >= 'א' ? c.charCodeAt(0) - 0x5d0 + 0xe0 : c.charCodeAt(0))))
o.decode = [
  decodeText(new TextEncoder().encode('שלום 48').buffer),
  decodeText(enc('שלום 48').buffer),
  decodeText(new Uint8Array([0xff, 0xfe, 0xd0, 0x05]).buffer)
]

// החלון: שני קובצי טקסט, אחד בקידוד הישן
const file = (name, lines, old) =>
  new File([old ? enc(lines.join('\r\n')) : lines.join('\n')], name, { type: 'text/plain' })
const A = ['!2 א', '!3 א', '48ראשון22 רגיל', '!3 ב', '48שני22 רגיל'],
  B = ['!2 ב', '!3 א', '48שלישי22 רגיל', '!3 ב', '48רביעי22 רגיל']
const files = [file('חלק ב.txt', B, true), file('חלק א.txt', A)]
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const press = async text => {
  ;[...dlg().querySelectorAll('button')].find(b => b.textContent.trim().startsWith(text)).click()
  await w(150)
}
await importCodesDialog(files)
const row = code => dlg().querySelector('tr[data-code="' + code + '"]')
const pick = async (code, v) => {
  const s = row(code).querySelector('select')
  s.value = v
  s.dispatchEvent(new Event('change'))
  await w(20)
}
o.rows = [...dlg().querySelectorAll('.codes-table tbody tr')].map(
  r => r.dataset.code + ' ' + r.querySelector('select').value
)
o.order = [...dlg().querySelectorAll('.merge-name')].map(e => e.textContent)
await pick('48', 'bold')
await pick('48', 'style')
const name = row('48').querySelector('input')
name.value = 'דברי המחבר'
name.dispatchEvent(new Event('input'))
await press('שמירת ההתאמה')
dlg().querySelector('input').value = 'הספר שלי'
await press('אישור')
o.saved = { ...app.prefs.codeMaps['הספר שלי'] }
const tabs = app.tabs.length
await press('ייבוא')
await w(400)
o.tab = {
  added: app.tabs.length - tabs,
  dirty: app.tab.dirty,
  text: show({ doc: app.view.state.doc, meta: app.meta })
}
// בפעם הבאה ההתאמה השמורה נבחרת מעצמה
await importCodesDialog([file('חלק ג.txt', A)])
o.again = [dlg().querySelector('.codes-choice select').value, row('48').querySelector('input').value]
await press('מחיקת ההתאמה')
await press('מחיקה')
o.dropped = [Object.keys(app.prefs.codeMaps).length, row('48').querySelector('input').value]
await press('ביטול')
// בלי קודים
await importCodesDialog([file('רגיל.txt', ['טקסט רגיל בלי קודים'])])
o.none = !dlg().querySelector('.codes-table') && dlg().querySelector('.codes-choice').hidden
await press('ביטול')
// פתיחה רגילה לא נוגעת בקודים
await openFile(file('פתיחה.txt', ['48ראשון22 רגיל']))
await w(300)
o.opened = app.view.state.doc.textContent
delete app.prefs.codeMaps
return o
