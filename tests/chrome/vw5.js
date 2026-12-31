// רושם – ניסוי Word: כשחלון הכתיבה כמו Word, הטורים בו לא מיושרים – "יישור טורים" רק מסביר ולא משנה את החיבור,
// ואין שאלה לפני הדפסה; ההדפסה (וגם התצוגה המקדימה וה־PDF) מיישרת כל עמוד בעצמה, כמו חלונית העימוד.
// בתצוגה המלאה ('full') – כמו קודם: ההדפסה בלי יישור עד שמיישרים.
const { app } = await import('ky/src/ctx.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { alignColumns, offerAlign } = await import('ky/src/ui/pages/colalign.js')
const { standardPrint } = await import('ky/src/ui/pages/standardprint.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const long = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const p = t => S.nodes.paragraph.create({ id: newId() }, S.text(t)),
  h = t => S.nodes.heading.create({ id: newId(), level: 1 }, S.text(t))
const meta = PL.applyNewDocLayout(M.newDocMeta('טורים'))
meta.layout.body.columns = 2
meta.settings.printLayout = true
delete meta.settings.plPaginate
meta.styles.heading[1] = { ...meta.styles.heading[1], cols: 1 }
const kids = [h('א')]
for (let i = 0; i < 24; i++) kids.push(p(long.repeat(3 + (i % 4)) + 'סוף.'), ...(i % 8 === 7 ? [h('פרק ' + i)] : []))
F.addTab(F.makeTab(S.nodes.doc.create(null, kids), meta))
app.ui.writeLayout('flow')
await w(300)
app.ui.writeLayout('pages')
await w(2500)
// הפרש התחתיות של שני הטורים בכל קטע, בגיליונות שההדפסה בונה
const spreads = box =>
  [...box.querySelectorAll('.pw-print-cols')].flatMap(flow => {
    const fr = flow.getBoundingClientRect(),
      n = 2,
      gap = parseFloat(getComputedStyle(flow).columnGap) || 0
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
const printed = async () => {
  const box = document.createElement('div')
  box.style.cssText = 'position:absolute;left:0;top:0;width:2000px'
  document.body.append(box)
  await standardPrint({ into: box })
  await w(100)
  const sp = spreads(box)
  box.remove()
  return { segments: sp.length, uneven: sp.filter(d => d > 1).length }
}
const o = { pref: app.prefs.writeView }
const before = JSON.stringify(app.view.state.doc.toJSON())
o.buttonDoesNothing = (await alignColumns()) === false && JSON.stringify(app.view.state.doc.toJSON()) === before
o.noAlignInWriting = !app.pageWrite.alignCss.has(app.tab)
o.noQuestion = (await Promise.race([offerAlign(), w(1500).then(() => 'asked')])) === true
o.word = await printed()
app.prefs.writeView = 'full'
app.applyTheme()
app.pageWrite.paginate(true)
await w(2500)
o.full = await printed()
app.prefs.writeView = 'word'
app.applyTheme()
o.alignedInPrint = o.word.segments >= 3 && o.word.uneven <= 2 && o.full.uneven > o.word.uneven
return o
