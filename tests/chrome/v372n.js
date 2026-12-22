// עימוד הספר, משנה ברורה: ביאורים ברצף באותה שורה; מדור יחיד בעמוד – כותרת באמצע ושני טורים; והגרסה הקודמת ב"למפתחים"
const { app } = await import('ky/src/ctx.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const N = schema.nodes
const meta = newDocMeta('בדיקה')
const sys = r => meta.systems.find(s => s.role === r).id
const body = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
let k = 0
const note = (s, t) => N.note.create({ id: 'n' + ++k, sys: s }, schema.text(t))
const kids = []
for (let i = 0; i < 4; i++)
  kids.push(
    N.paragraph.create({ id: 'b' + i }, [
      schema.text(body),
      note(sys('main'), 'קצר ' + i),
      schema.text(body),
      note(sys('main'), 'עוד קצר ' + i)
    ])
  )
const D = N.doc.create(null, kids)
const m = document.createElement('div')
m.style.cssText = 'position:absolute;left:-30000px;top:0'
const out = document.createElement('div')
out.style.cssText = 'position:absolute;left:0;top:0;z-index:99999;background:#888'
document.body.append(m, out)
const look = async () => {
  out.replaceChildren()
  const r = await layoutDocument(D, meta, m, out)
  const pg = r.pages[0]
  const tops = [...pg.querySelectorAll('.flow-notesbox .flow-note')].map(n => Math.round(n.getClientRects()[0].top))
  const titles = pg.querySelector('.flow-titles')
  return {
    pages: r.pages.length,
    notes: tops.length,
    lines: new Set(tops).size,
    titleHosts: titles?.children.length,
    title: [...(titles?.children || [])].map(h => h.textContent).join('|'),
    noteCols: pg.querySelector('.flow-ncols')?.children.length || 1
  }
}
const o = {}
const P = userPrefs.prefs
Object.assign(P, { notesRunIn: 'on', soloNotes: 'cols' })
o.now = await look()
Object.assign(P, { notesRunIn: 'off', soloNotes: 'wide' })
o.before = await look()
for (const x of ['notesRunIn', 'soloNotes']) delete P[x]
m.remove()
out.remove()
return o
