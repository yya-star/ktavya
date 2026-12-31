// חלון גבולות העמוד: הסגנון נבחר בגלריה של ציורים. קבוצות, בחירה, מקלדת, תצוגה מקדימה, ביטול, ו־Word
const { app } = await import('ky/src/ctx.js')
const { docState } = await import('ky/src/ctx/doc.js')
const { runCommand } = await import('ky/src/commands.js')
const { exportDOCX } = await import('ky/src/io/export/docx.js')
const { readDocx } = await import('ky/src/io/docx/read.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { decorOf } = await import('ky/src/doc/pagedecor.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const { metaFromDocx } = F
const PL = await import('ky/src/ui/pages/printlayout.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const dlg = () => document.querySelector('.dlg'),
  all = sel => [...dlg().querySelectorAll(sel)],
  tiles = () => all('.gal-card').filter(t => t.offsetParent),
  chosen = () =>
    tiles()
      .filter(t => t.getAttribute('aria-checked') === 'true')
      .map(t => t.dataset.id)
const doc = S.nodes.doc.create(null, [
  S.nodes.paragraph.create({ id: newId() }, S.text('והנה בגמרא מבואר. '.repeat(30)))
])
F.addTab(F.makeTab(doc, PL.applyNewDocLayout(M.newDocMeta('מסגרות'))))
app.ui.writeLayout('pages')
await w(900)

runCommand('page_borders')
await w(500)
o.shelves = all('.gal-filter').map(t => t.dataset.group)
o.first = [chosen(), tiles().length]
const seen = []
for (const tab of all('.gal-filter')) {
  if (!tab.dataset.group) continue // הכול
  tab.click()
  await w(150) // ציור נבנה כשהכרטיס נראה
  for (const t of tiles()) t.scrollIntoView({ block: 'nearest' })
  await w(100)
  for (const t of tiles()) seen.push([t.dataset.id, !!t.querySelector('svg path'), !!t.textContent.trim()])
}
o.tiles = [seen.length > 40, new Set(seen.map(s => s[0])).size === seen.length, seen.every(s => s[1] && s[2])]
o.noList = !all('option').some(x => x.value === 'vine')

// בחירה: התצוגה מתחלפת, צל וצדדים נחסמים, ולמסגרת עשירה מוצע עובי גדול יותר
const shelf = id => dlg().querySelector(`.gal-filter[data-group=${id}]`).click(),
  tile = id => dlg().querySelector(`.gal-card[data-id=${id}]`)
shelf('botanic')
o.tabStop = tiles().filter(t => t.tabIndex === 0).length
tile('frame-scrolls').click()
o.preview = dlg().querySelectorAll('.dcp-page .pgd-border path').length > 3
o.kinds = all('.dcp-kind')
  .filter(b => b.disabled)
  .map(b => b.dataset.kind)
o.width = dlg().querySelector('[aria-label="עובי"]').value

// מקלדת: משמאל לנבחר – הבא אחריו
tile('frame-scrolls').focus()
tile('frame-scrolls').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }))
o.keys = [chosen(), document.activeElement.dataset.id]

// פינות בלבד: אותו חלון, ונשמר בלחיצה אחת
shelf('corner')
tile('corner-binding').click()
dlg().querySelector('.dlg-foot .pri').click()
await w(400)
const border = decorOf(docState.meta).border
o.saved = [border.style, border.sides, border.width]
o.onPage = document.querySelectorAll('.pw-sheet .pgd-border path').length
runCommand('page_borders')
await w(400)
o.again = [chosen(), dlg().querySelector('.gal-filter[aria-pressed=true]').dataset.group]
dlg().querySelector('.dlg-foot button:not(.pri)').click()

// Word: ציור בכותרת העליונה, והקובץ חוזר עם אותה בחירה
const blob = exportDOCX(app.view.state.doc, docState.meta).blob,
  buffer = await blob.arrayBuffer(),
  parts = zipParts(buffer),
  heads = await Promise.all(
    parts
      .names()
      .filter(n => /header\d*\.xml$/.test(n))
      .map(async n => new TextDecoder().decode(await parts(n, true)))
  )
o.word = [
  heads.some(x => x.includes('עיטור רושם') && x.includes('custGeom')),
  heads.every(x => !new DOMParser().parseFromString(x, 'application/xml').querySelector('parsererror'))
]
o.back = decorOf(metaFromDocx('א', await readDocx(buffer))).border?.style
return o
