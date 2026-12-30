// פתיחת חיבור בתצוגת דפים: הגופנים שהחיבור מזכיר נטענים לפני העימוד המלא הראשון,
// כך שהעימוד לא חוזר על עצמו כשגופן שעוד לא הוצג (למשל של הביאורים) נטען אחריו.
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { events } = await import('ky/src/ctx/events.js')
// גופן שלא נטען עדיין: עותק של כתב רש"י בשם חדש
const src = [...document.styleSheets]
  .flatMap(s => {
    try {
      return [...s.cssRules]
    } catch {
      return []
    }
  })
  .find(r => r instanceof CSSFontFaceRule && /Rashi/.test(r.style.getPropertyValue('font-family')))
  ?.style.getPropertyValue('src')
document.fonts.add(new FontFace('KyLateFont', src))
const N = schema.nodes
const note = (s, t) => N.note.create({ id: newId('n'), sys: s }, schema.text(t))
const long = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const paras = [N.heading.create({ id: newId(), level: 1 }, schema.text('פרק ראשון'))]
for (let i = 0; i < 120; i++)
  paras.push(
    N.paragraph.create({ id: newId() }, [schema.text(long.repeat(1 + (i % 3))), note('s1', 'ביאור ' + i + '. ' + long)])
  )
const meta = newDocMeta('פתיחה')
meta.styles.para.note = { ...(meta.styles.para.note || meta.styles.para.body || {}), font: 'KyLateFont' }
app.ui.setView('split')
await w(300)
app.ui.writeLayout('pages')
await w(300)
const runs = []
const off = events.on('pagewrite', r => runs.push(r.pages))
addTab(makeTab(N.doc.create(null, paras), meta))
await w(4000)
off?.()
return {
  fontFound: !!src,
  paginatedOnce: runs.length === 1,
  lateFontLoaded: [...document.fonts].some(f => f.family === 'KyLateFont' && f.status === 'loaded')
}
