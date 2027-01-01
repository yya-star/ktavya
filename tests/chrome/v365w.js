// יוצר תבניות העימוד: בסיס, עמוד, מקום הביאורים, שמירה והחלה; עריכה חוזרת
const { app } = await import('ky/src/ctx.js')
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { runCommand } = await import('ky/src/commands.js')
const { fitKind, layoutWizard } = await import('ky/src/ui/dialogs/layoutwizard.js')
const S = await import('ky/src/io/layoutstore.js')
const wait = ms => settle(ms)
const o = {}
addTab(makeTab(example('mb-right').doc, example('mb-right').meta))
await wait(800)
const q = s => document.querySelector('.lw ' + s)
const btn = (root, text) => [...root.querySelectorAll('button')].find(b => b.textContent.includes(text))
const next = () => document.querySelector('.lw-next').click()
runCommand('layout_wizard')
await wait(300)
o.steps = [...document.querySelectorAll('.lw-steps li')].map(x => x.textContent)
btn(q('.lw-cards'), 'משנה ברורה').click()
next()
await wait(100)
btn(q('.lw-step'), 'A5').click()
btn(q('.lw-step'), 'רחבים').click()
next()
await wait(100)
const secs = () => [...document.querySelectorAll('.lw-sec')]
const main = app.meta.systems.find(s => s.role === 'main')
const mainCard = () => secs().find(c => c.textContent.includes(main.name))
btn(mainCard(), 'בצד הפנימי').click()
await wait(50)
btn(mainCard(), 'הזחת שורה שנייה').click()
await wait(50)
o.sketchSides = document.querySelectorAll('.ls-side').length
// תצוגה אמיתית: עימוד במנוע של כתביא
btn(document.querySelector('.lw-modes'), 'אמיתית').click()
await wait(3000)
for (let i = 0; i < 100 && !document.querySelector('.lw-real-row .page'); i++) await wait(100)
o.realPages = document.querySelectorAll('.lw-real-row .page').length
o.realStatus = /^עמודים 1–2 מתוך \d+$/.test(document.querySelector('.lw-real-status').textContent)
btn(document.querySelector('.lw-modes'), 'ציור').click()
await wait(50)
o.measureGone = !document.querySelector('body > .trial-measure')
o.slider = !!q('input[type=range]')
next()
await wait(100)
const name = q('.lw-step input[type=text]')
name.value = 'פירוש בצד'
name.dispatchEvent(new Event('input'))
next()
await wait(400)
const L = app.meta.layout
const sec = L.sections.find(s => s.systems.includes(main.id))
o.applied = {
  name: L.mine?.name,
  kind: L.template,
  size: L.page.size,
  top: L.page.top,
  pos: sec.position,
  indent2: !!sec.indent2
}
o.closed = !document.querySelector('.lw')
o.stored = S.myLayouts().map(r => r.name)
// תבנית חדשה מתוך שמורה: מתחילה ממנה, ושמירה מוסיפה לידה ולא משנה אותה
const id = L.mine.id
layoutWizard(id)
await wait(300)
o.editBase = document.querySelector('.lw-card.on')?.textContent
document.querySelectorAll('.lw-steps li')[3].click()
await wait(100)
o.editName = q('.lw-step input[type=text]').value
next()
await wait(400)
o.afterEdit = S.myLayouts().length
o.fit = [
  fitKind({ template: 'mb', sections: [{ position: 'inner', systems: ['a'] }] }),
  fitKind({ template: 'gemara', sections: [{ position: 'outer', systems: ['a'] }] }),
  fitKind({ template: 'sa', sections: [{ position: 'bottom', systems: ['a'] }] }),
  fitKind({ template: 'regular', sections: [{ position: 'bottom', systems: ['a'] }] })
]
S.deleteMyLayout(id)
return o
