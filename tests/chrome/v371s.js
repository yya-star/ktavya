// חלונית העימוד בפריסת הדפסה: העמודים כמו שיודפסו – גיליון לכל עמוד, הטורים בכל גיליון מסתיימים באותו גובה
// (בלי לשנות את החיבור; עמוד מלא – לפעמים לא, ומסומן); אחרי שינוי נבנים מחדש רק העמודים שהשתנו; "הסבר בלבד" ב"למפתחים" מחזיר את הקודם
const { app } = await import('ky/src/ctx.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { services } = await import('ky/src/ctx/services.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const long = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const p = t => S.nodes.paragraph.create({ id: newId() }, S.text(t)),
  h = t => S.nodes.heading.create({ id: newId(), level: 1 }, S.text(t))
const meta = PL.applyNewDocLayout(M.newDocMeta('טורים'))
meta.layout.body.columns = 2
meta.settings.printLayout = true
meta.styles.heading[1] = { ...meta.styles.heading[1], cols: 1 }
const kids = [h('א')]
for (let i = 0; i < 24; i++) kids.push(p(long.repeat(3 + (i % 4)) + 'סוף.'), ...(i % 8 === 7 ? [h('פרק ' + i)] : []))
F.addTab(F.makeTab(S.nodes.doc.create(null, kids), meta))
app.ui.writeLayout('flow')
await w(300)
app.ui.writeLayout('pages')
await w(2500)
const pane = document.querySelector('.pages-pane')
app.ui.togglePages()
await w(2500)
const pv = services.pv,
  pw = services.pageWrite
const o = {}
const shells = () => [...pane.querySelectorAll('.pl-shell')]
o.sheets = shells().length === pw.pages.length && pw.pages.length >= 3
o.noNote = !pane.querySelector('.pl-pane-note')
// הטורים בכל קטע בכל גיליון: תחתית כל טור (פיקסלים של המסך, בזום של החלונית)
const spreads = () =>
  shells().flatMap(s => {
    const flow = s.querySelector('.pw-pane-cols')
    if (!flow) return []
    const fr = flow.getBoundingClientRect(),
      n = 2,
      gap = (parseFloat(getComputedStyle(flow).columnGap) || 0) * (fr.width / flow.offsetWidth)
    const colW = (fr.width - gap) / n
    const segs = []
    let cur = null
    for (const e of flow.children) {
      if (e.matches('.pw-span')) {
        cur = null
        continue
      }
      if (!cur) segs.push((cur = [-Infinity, -Infinity]))
      const rg = document.createRange()
      rg.selectNodeContents(e)
      for (const r of rg.getClientRects()) {
        if (r.width < 2 || r.height < 2) continue
        const k = Math.min(n - 1, Math.floor((fr.right - (r.left + r.right) / 2) / (colW + gap)))
        cur[k] = Math.max(cur[k], r.bottom)
      }
    }
    return segs.filter(b => b.every(x => x > -Infinity)).map(b => Math.abs(b[0] - b[1]))
  })
// רק גיליונות ליד החלק הנראה נמצאים בדף; למדידה – כולם
o.detached = pv.sheets.sheets.some(s => !s.sheet.isConnected) || pw.pages.length < 4
for (const s of pv.sheets.sheets) if (!s.sheet.isConnected) s.shell.prepend(s.sheet)
const sp = spreads()
o.segments = sp.length >= 3
// קטע שלא יושר – רק בעמוד מלא (מסומן): הגבול שלו נקבע בדפי הכתיבה
const marked = shells().filter(s => s.querySelector('[data-uneven]')).length
o.aligned = sp.filter(d => d > 1).length <= 2 && sp.filter(d => d > 1).length / 2 <= marked && marked <= 1
// היישור נעשה בעותק: ריווח לפני פסקה או ריווח אותיות בגיליון
o.alignedCopy = shells().some(s =>
  [...s.querySelectorAll('.pw-pane-cols > *')].some(
    e => e.style.paddingTop || e.style.letterSpacing || e.style.marginTop
  )
)
o.docUntouched = !/"track":-?\d/.test(JSON.stringify(app.view.state.doc.toJSON()))
// עמוד באמצע: נבנה מחדש רק הוא (ואולי שכנו)
const total = pw.pages.length
const mid = pw.pages[Math.floor(total / 2)].brk.pos
const before = shells()
app.view.dispatch(app.view.state.tr.insertText('א', mid - 5))
await w(2500)
const rebuilt = shells().filter((s, i) => s !== before[i]).length
o.partial = rebuilt >= 1 && rebuilt < total && shells().length === pw.pages.length
o.firstKept = shells()[0] === before[0]
// הסבר בלבד (הקודם)
app.prefs.plPane = 'note'
pv.run()
await w(800)
o.noteBack = !!pane.querySelector('.pl-pane-note') && !shells().length
app.prefs.plPane = 'sheets'
pv.run()
await w(1500)
o.sheetsBack = shells().length === pw.pages.length
app.ui.setView('write')
return o
