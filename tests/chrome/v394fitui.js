// הגלריות של העיטורים: פקודת עיצוב הכותרות פותחת את הגלריה, השמות מתורגמים, העיצוב הנוכחי של השער מסומן, המידות לפי
// המקטע, ותבנית עימוד אישית שומרת את העיטור של השער
const { docState } = await import('ky/src/ctx/doc.js')
const { runCommand } = await import('ky/src/commands.js')
const C = await import('ky/src/commands/titlepage.js')
const { layoutToRecord, checkRecord, MINE } = await import('ky/src/doc/mylayout.js')
const { lookOf } = await import('ky/src/doc/looks.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { deleteMyLayout, saveMyLayout } = await import('ky/src/io/layoutstore.js')
const { coverOf, useMyLayout } = await import('ky/src/ui/dialogs/mylayouts.js')
const { setLanguage } = await import('ky/src/ui/i18n/translate.js')
const { newId } = await import('ky/src/util.js')
const { TextSelection } = await import('prosemirror-state')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const v = docState.view
const P = t => S.nodes.paragraph.create({ id: newId() }, S.text(t))
const fill = kids => v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, kids))
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const shut = async () => {
  dlg()?.querySelector('.dlg-x, .dlg-close, .dlg-foot .btn:not(.pri)')?.click()
  await w(200)
}
fill([P('טקסט')])

// ---------- עיצוב כותרות ----------
runCommand('heading_gallery')
await w(600)
o.heading = document.querySelectorAll('.ribbon-panel .gal-card').length > 20
document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))

// ---------- העיצוב הנוכחי ----------
const marked = () => dlg()?.querySelector('.gal-titles [aria-checked="true"] .gal-name')?.textContent || null
C.insertTitle({ look: 'plain', art: { frame: 'frame-grapes', color: '#112233' } })
runCommand('title_gallery')
await w(900)
o.now = [marked(), document.activeElement?.className]
await shut()
C.setTitleArt({ head: 'head-gable' })
runCommand('title_gallery')
await w(900)
o.none = [marked(), document.activeElement?.className]
await shut()

// ---------- מקטע לרוחב ----------
fill([P('א'), S.nodes.section_break.create({ id: newId(), start: 'page', w: 297, h: 210 }), P('לרוחב')])
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, v.state.doc.content.size - 2)))
runCommand('title_gallery')
await w(900)
const shape = card => {
  const { width, height } = dlg().querySelector(`[data-id="${card}"] .tg-mini`).getBoundingClientRect()
  return width > height ? 'wide' : 'tall'
}
const last = [...dlg().querySelectorAll('.gal-titles .gal-group')].find(g => g.dataset.group === 'dedication')
last?.scrollIntoView()
await w(600)
o.section = [shape('classic'), shape(last.querySelector('.gal-card').dataset.id)]
await shut()

// ---------- אנגלית ----------
setLanguage('en')
o.english = {}
for (const id of ['title_gallery', 'divider_caption', 'page_borders']) {
  runCommand(id)
  await w(900)
  const names = [...dlg().querySelectorAll('.gal-name, .gal-group h3')]
  o.english[id] = [names.length > 10, names.filter(n => /[א-ת]/.test(n.textContent)).map(n => n.textContent)]
  await shut()
}
setLanguage('he')

// ---------- תבנית עימוד אישית ----------
const cover = (look, art) => S.nodes.title_page.create({ id: newId(), look, art }, [P('שם')]),
  now = () => {
    const { look, art } = v.state.doc.firstChild.attrs
    return [look, art]
  },
  save = (name, style, change = r => r) =>
    saveMyLayout(
      change(
        checkRecord(
          JSON.parse(
            JSON.stringify(
              layoutToRecord(
                { ...docState.meta, layout: { ...docState.meta.layout, mine: undefined } },
                name,
                '',
                lookOf(docState.meta),
                style
              )
            )
          )
        )
      )
    ),
  use = rec => useMyLayout(docState.meta, MINE + rec.id)
fill([cover('gate', { frame: 'gate-ark', color: '#112233' }), P('טקסט')])
const mine = save('עם עיטור', coverOf()),
  plain = save('בלי עיטור', { look: 'frame', art: null }),
  old = save('ישנה', { look: 'gate' })
o.cover = {}
use(mine)
o.cover.same = now()
use(old)
o.cover.old = now()
use(plain)
o.cover.plain = now()
use(mine)
o.cover.back = now()
for (const r of [mine, plain, old]) deleteMyLayout(r.id)
return o
